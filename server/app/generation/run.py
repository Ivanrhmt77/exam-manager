import json
import logging
import random
import time
from collections import Counter
from datetime import datetime, timezone
from uuid import UUID

from sqlalchemy import select, update

from app import llm
from app.academic.models import Course
from app.database import SessionLocal
from app.generation import retrieval
from app.generation.models import GeneratedQuestion, GenerationStatus, QuestionGeneration
from app.generation.prompts import PROMPT_VERSION, TEMPERATURE, GenerationOutput, build_prompt
from app.generation.rules import answer_identity, apply_unit, copied_numbers, norm, on_keyboard, rejections, similar
from app.materials.models import Material
from app.questions.models import Question, QuestionType
from app.questions.schemas import KEYWORD_MAX, MAX_ACCEPTED_ANSWERS, MAX_KEYWORDS, MAX_SYNONYMS, SHORT_ANSWER_MAX
from app.topics.models import Topic

logger = logging.getLogger(__name__)

BATCH_SIZE = 5
MODEL_MAX = 100
EXTRA_ROUNDS = 3
CALCULATION = "hitungan"
CONCEPT = "konsep"
EXISTING_LIMIT = 40
EXISTING_TEXT_MAX = 200
DUPLICATE = "mirip soal yang sudah ada"
SAME_ANSWER = "kunci jawaban sama dengan soal lain"
COPIED = "angka disalin dari contoh di materi"
LLM_PROVIDER = "gemini"
RUNNING = (GenerationStatus.PENDING, GenerationStatus.PROCESSING)
LLM_FAILED = "Layanan AI tidak merespons atau hasilnya tidak valid. Buat generasi baru untuk mencoba lagi."
NO_CHUNKS = "Materi atau topik terpilih tidak lagi memiliki chunk."
UNEXPECTED = "Terjadi kesalahan saat membuat soal. Buat generasi baru untuk mencoba lagi."
INTERRUPTED = "Terhenti karena server restart. Buat generasi baru untuk mencoba lagi."
NONE_VALID = "Tidak ada soal yang lolos validasi."
PARTIAL = "{made} dari {requested} soal dibuat."
DISCARDED = "{count} kandidat dibuang: {reasons}."
STOPPED = "Generasi terhenti sebelum selesai: layanan AI tidak merespons."
MODEL_NOTE = "Catatan AI: {notes}"


def batches(count: int) -> list[int]:
    return [min(BATCH_SIZE, count - start) for start in range(0, count, BATCH_SIZE)]


def _options(item, question_type: QuestionType):
    if question_type != QuestionType.MULTIPLE_CHOICE:
        return None
    return [
        {"position": position, "content": option.content.strip(), "is_correct": option.is_correct}
        for position, option in enumerate(item.options or [], 1)
    ]


def _answer_key(item, question_type: QuestionType):
    key = (item.answer_key or "").strip() or None
    if question_type == QuestionType.MULTIPLE_CHOICE:
        return None
    if question_type == QuestionType.TRUE_FALSE and key:
        return key.lower()
    return key


def _distinct(values: list[str], seen: set[str], limit: int) -> list[str]:
    result = []
    for value in values:
        value = " ".join(value.split())
        if value and len(value) <= limit and norm(value) not in seen:
            seen.add(norm(value))
            result.append(value)
    return result


def _accepted_answers(item, question_type: QuestionType, key: str | None):
    if question_type != QuestionType.SHORT_ANSWER or not key:
        return None
    typed = [answer for answer in item.accepted_answers or [] if on_keyboard(answer)]
    return _distinct(typed, {norm(key)}, SHORT_ANSWER_MAX)[:MAX_ACCEPTED_ANSWERS] or None


def _keywords(item, question_type: QuestionType):
    if question_type != QuestionType.ESSAY:
        return None
    result, seen = [], set()
    for entry in item.keywords or []:
        keyword = _distinct([entry.keyword], seen, KEYWORD_MAX)
        if keyword:
            synonyms = _distinct(entry.synonyms, {norm(keyword[0])}, KEYWORD_MAX)[:MAX_SYNONYMS]
            result.append({"keyword": keyword[0], "synonyms": synonyms})
    return result[:MAX_KEYWORDS] or None


def _existing_line(text: str, answer_key: str | None, question_type: QuestionType) -> str:
    text = " ".join(text.split())
    if len(text) > EXISTING_TEXT_MAX:
        text = text[:EXISTING_TEXT_MAX].rstrip() + "…"
    if question_type == QuestionType.SHORT_ANSWER and answer_key:
        return f"{text} (jawaban: {answer_key})"
    return text


def _existing(db, generation: QuestionGeneration, topic_ids: set[UUID]) -> list[tuple[str, str]]:
    topics = select(Topic.id).where(retrieval.effective_topic().in_(topic_ids))
    bank = db.execute(
        select(Question.question_text, Question.answer_key, Question.question_type)
        .where(
            Question.course_id == generation.course_id,
            Question.created_by_user_id == generation.requested_by_user_id,
            Question.topic_id.in_(topics),
        )
        .order_by(Question.created_at.desc())
        .limit(EXISTING_LIMIT)
    ).all()
    candidates = db.execute(
        select(GeneratedQuestion.question_text, GeneratedQuestion.answer_key, QuestionGeneration.question_type)
        .join(QuestionGeneration, QuestionGeneration.id == GeneratedQuestion.question_generation_id)
        .where(
            QuestionGeneration.course_id == generation.course_id,
            QuestionGeneration.requested_by_user_id == generation.requested_by_user_id,
            QuestionGeneration.id != generation.id,
            GeneratedQuestion.question_id.is_(None),
            GeneratedQuestion.topic_id.in_(topics),
        )
        .order_by(GeneratedQuestion.created_at.desc())
        .limit(EXISTING_LIMIT)
    ).all()
    return [
        (_existing_line(text, key, QuestionType(kind)), norm(text))
        for text, key, kind in [*bank, *candidates]
    ]


def _focus(size: int, count: int, question_type: QuestionType) -> list[tuple[int, str]]:
    order = random.sample(range(1, size + 1), size)
    calculations = 0 if question_type == QuestionType.ESSAY else count // 2 + (count % 2 and random.random() < 0.5)
    kinds = random.sample([CALCULATION] * calculations + [CONCEPT] * (count - calculations), count)
    return [(order[i % size], kinds[i]) for i in range(count)]


def _summary(made: int, requested: int, discarded: Counter, stopped: bool, notes: list[str]) -> str | None:
    if made >= requested:
        return None
    parts = [PARTIAL.format(made=made, requested=requested) if made else NONE_VALID]
    if discarded:
        reasons = ", ".join(f"{reason} ({count})" for reason, count in discarded.most_common())
        parts.append(DISCARDED.format(count=sum(discarded.values()), reasons=reasons))
    if stopped:
        parts.append(STOPPED)
    if notes:
        parts.append(MODEL_NOTE.format(notes=" ".join(dict.fromkeys(notes))))
    return " ".join(parts) or None


def run_generation(generation_id: UUID) -> None:
    db = SessionLocal()
    started = time.monotonic()
    try:
        generation = db.get(QuestionGeneration, generation_id)
        if generation is None or generation.status != GenerationStatus.PENDING:
            return
        generation.status = GenerationStatus.PROCESSING
        generation.started_at = datetime.now(timezone.utc)
        generation.llm_provider = LLM_PROVIDER
        generation.prompt_version = PROMPT_VERSION
        db.commit()

        material = db.get(Material, UUID(generation.params["material_id"]))
        topic_ids = [UUID(topic_id) for topic_id in generation.params["topic_ids"]]
        scope = set(topic_ids) or (retrieval.material_topics(db, material.id) if material else set())
        topic_names = db.scalars(select(Topic.name).where(Topic.id.in_(scope)).order_by(Topic.name)).all()
        course = db.get(Course, generation.course_id)
        question_type = QuestionType(generation.question_type)
        context, raw, notes = [], [], []
        used: set[UUID] = set()
        earlier = _existing(db, generation, scope)
        made_now: list[tuple[str, str]] = []
        answers: set[str | None] = set()
        models_used: list[str | None] = []
        discarded = Counter()
        made = 0
        stopped = False
        requested = generation.question_count
        rounds = len(batches(requested)) + EXTRA_ROUNDS
        for batch in range(rounds):
            count = min(BATCH_SIZE, requested - made)
            if count <= 0:
                break
            chunks = retrieval.select_chunks(db, material.id, topic_ids, used) if material else []
            if not chunks:
                break
            used |= {chunk["chunk_id"] for chunk in chunks}
            retrieval.mark_sampled(db, [chunk["chunk_id"] for chunk in chunks], datetime.now(timezone.utc))
            prompt = build_prompt(
                course=course.name,
                material=material.title,
                topics=list(topic_names),
                question_type=question_type,
                difficulty=generation.difficulty,
                bloom_level=generation.bloom_level,
                count=count,
                chunks=chunks,
                existing=[line for line, _ in [*reversed(made_now), *earlier]][:EXISTING_LIMIT],
                focus=_focus(len(chunks), count, question_type),
            )
            try:
                output = llm.generate_json(prompt, GenerationOutput, temperature=TEMPERATURE)
                models_used = [*dict.fromkeys([*models_used, llm.last_model()])]
                generation.llm_model = ", ".join(filter(None, models_used))[:MODEL_MAX] or None
            except llm.LLMError as exc:
                logger.warning("generation %s batch %d failed: %s", generation_id, batch + 1, exc)
                stopped = True
                break
            context += [
                {"chunk_id": str(chunk["chunk_id"]), "position": position, "batch": batch + 1}
                for position, chunk in enumerate(chunks, 1)
            ]
            raw.append(output.model_dump())
            if output.notes:
                notes.append(output.notes.strip())
            for item in output.questions[:count]:
                if question_type == QuestionType.SHORT_ANSWER:
                    item = apply_unit(item)
                errors = rejections(item, question_type, len(chunks))
                text = norm(item.question_text)
                identity = answer_identity(item, question_type)
                if not errors and copied_numbers(item.question_text, chunks[item.source_chunk - 1]["content"]):
                    errors = [COPIED]
                if not errors and any(similar(text, other) for _, other in [*made_now, *earlier]):
                    errors = [DUPLICATE]
                if not errors and identity and identity in answers:
                    errors = [SAME_ANSWER]
                if errors:
                    discarded.update(errors)
                    continue
                made_now.append((_existing_line(item.question_text, item.answer_key, question_type), text))
                answers.add(identity)
                made += 1
                source = chunks[item.source_chunk - 1]
                key = _answer_key(item, question_type)
                db.add(
                    GeneratedQuestion(
                        question_generation_id=generation.id,
                        topic_id=source["topic_id"],
                        position=made,
                        question_text=item.question_text.strip(),
                        options=_options(item, question_type),
                        answer_key=key,
                        accepted_answers=_accepted_answers(item, question_type, key),
                        explanation=item.explanation.strip() or None,
                        rubric=(item.rubric or "").strip() or None if question_type == QuestionType.ESSAY else None,
                        keywords=_keywords(item, question_type),
                        source_quote=item.source_quote.strip() or None,
                        source_chunk_id=source["chunk_id"],
                    )
                )
            generation.context = context
            generation.raw_output = json.dumps(raw, ensure_ascii=False)
            db.commit()

        if made == 0:
            generation.status = GenerationStatus.FAILED
            if stopped:
                generation.error_message = LLM_FAILED
            elif not context:
                generation.error_message = NO_CHUNKS
            else:
                generation.error_message = _summary(made, generation.question_count, discarded, False, notes)
        else:
            generation.status = GenerationStatus.COMPLETED
            generation.error_message = _summary(made, generation.question_count, discarded, stopped, notes)
        generation.completed_at = datetime.now(timezone.utc)
        db.commit()
        logger.info(
            "generation %s %s in %.1fs (%d/%d questions)",
            generation_id,
            generation.status.value,
            time.monotonic() - started,
            made,
            generation.question_count,
        )
    except Exception:
        db.rollback()
        logger.exception("generation %s failed", generation_id)
        generation = db.get(QuestionGeneration, generation_id)
        if generation is not None:
            generation.status = GenerationStatus.FAILED
            generation.error_message = UNEXPECTED
            generation.completed_at = datetime.now(timezone.utc)
            db.commit()
    finally:
        db.close()


def fail_interrupted() -> None:
    db = SessionLocal()
    try:
        db.execute(
            update(QuestionGeneration)
            .where(QuestionGeneration.status.in_(RUNNING))
            .values(
                status=GenerationStatus.FAILED,
                error_message=INTERRUPTED,
                completed_at=datetime.now(timezone.utc),
            )
        )
        db.commit()
    finally:
        db.close()
