from datetime import datetime, timezone
from uuid import UUID

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, status
from fastapi.exceptions import RequestValidationError
from pydantic import ValidationError
from sqlalchemy import func, select, update
from sqlalchemy.orm import Session, aliased

from app.academic.models import Course, UserCourse
from app.database import get_db
from app.deps import assigned_to, require_course_access, require_lecturer
from app.generation import retrieval, rules
from app.generation.models import GeneratedQuestion, QuestionGeneration, ReviewStatus
from app.generation.run import RUNNING, run_generation
from app.generation.schemas import (
    AcceptAllResult,
    CandidateInput,
    CandidateOption,
    CandidateOut,
    GenerationCreate,
    GenerationDetail,
    GenerationOut,
    Ref,
    RejectAllResult,
    SourceChunk,
)
from app.materials.models import Material, MaterialChunk, MaterialSegment
from app.questions.models import Question, QuestionOption, QuestionSource
from app.questions.schemas import QuestionInput
from app.topics.models import Topic
from app.users.models import User

router = APIRouter(tags=["generation"])
Parent = aliased(Topic)

GENERATION_NOT_FOUND = "Generation not found"
CANDIDATE_NOT_FOUND = "Generated question not found"
ALREADY_REVIEWED = "Generated question has already been reviewed"
MATERIAL_OUTSIDE_COURSE = "material_id must reference one of your materials in this course"
TOPIC_OUTSIDE_MATERIAL = "topic_ids must reference topics of the selected material"
NO_CHUNKS = "Selected material has no chunks for the selected topics"
GENERATION_RUNNING = "Generation is still running"


def _get_generation(db: Session, user: User, generation_id: UUID) -> QuestionGeneration:
    generation = db.scalar(
        select(QuestionGeneration)
        .join(UserCourse, assigned_to(QuestionGeneration.course_id, user))
        .where(
            QuestionGeneration.id == generation_id,
            QuestionGeneration.requested_by_user_id == user.id,
        )
    )
    if generation is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, GENERATION_NOT_FOUND)
    return generation


def _get_candidate(db: Session, user: User, candidate_id: UUID) -> tuple[GeneratedQuestion, QuestionGeneration]:
    row = db.execute(
        select(GeneratedQuestion, QuestionGeneration)
        .join(QuestionGeneration, QuestionGeneration.id == GeneratedQuestion.question_generation_id)
        .join(UserCourse, assigned_to(QuestionGeneration.course_id, user))
        .where(GeneratedQuestion.id == candidate_id, QuestionGeneration.requested_by_user_id == user.id)
    ).first()
    if row is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, CANDIDATE_NOT_FOUND)
    return row[0], row[1]


def _ensure_pending(candidate: GeneratedQuestion) -> None:
    if candidate.review_status != ReviewStatus.PENDING:
        raise HTTPException(status.HTTP_409_CONFLICT, ALREADY_REVIEWED)


def _topic_refs(db: Session, topic_ids: set[UUID]) -> dict[UUID, Ref]:
    if not topic_ids:
        return {}
    rows = db.execute(
        select(Topic.id, func.coalesce(Parent.id, Topic.id), func.coalesce(Parent.name, Topic.name))
        .outerjoin(Parent, Parent.id == Topic.merged_into_topic_id)
        .where(Topic.id.in_(topic_ids))
    ).all()
    return {topic_id: Ref(id=effective_id, name=name) for topic_id, effective_id, name in rows}


def _question_input(generation: QuestionGeneration, payload) -> QuestionInput:
    try:
        return QuestionInput(
            question_type=generation.question_type,
            difficulty=generation.difficulty,
            bloom_level=generation.bloom_level,
            question_text=payload.question_text,
            answer_key=payload.answer_key,
            explanation=payload.explanation,
            rubric=payload.rubric,
            accepted_answers=payload.accepted_answers or [],
            keywords=payload.keywords or [],
            options=[
                {"content": option["content"], "is_correct": option["is_correct"]}
                if isinstance(option, dict)
                else option.model_dump()
                for option in payload.options or []
            ],
        )
    except ValidationError as exc:
        raise RequestValidationError(exc.errors(include_url=False, include_context=False)) from exc


def _topic_ids(generation: QuestionGeneration) -> list[UUID]:
    return [UUID(topic_id) for topic_id in generation.params.get("topic_ids", [])]


def _material_refs(db: Session, generations: list[QuestionGeneration]) -> dict[str, Ref]:
    ids = {generation.params.get("material_id") for generation in generations} - {None}
    if not ids:
        return {}
    rows = db.execute(select(Material.id, Material.title).where(Material.id.in_([UUID(i) for i in ids]))).all()
    return {str(material_id): Ref(id=material_id, name=title) for material_id, title in rows}


def _serialize(db: Session, generations: list[QuestionGeneration], with_candidates: bool = False):
    ids = [g.id for g in generations]
    counts = {}
    if ids:
        for generation_id, review_status, count in db.execute(
            select(
                GeneratedQuestion.question_generation_id,
                GeneratedQuestion.review_status,
                func.count(),
            )
            .where(GeneratedQuestion.question_generation_id.in_(ids))
            .group_by(GeneratedQuestion.question_generation_id, GeneratedQuestion.review_status)
        ).all():
            counts.setdefault(generation_id, {})[review_status] = count
    topics = _topic_refs(db, {topic_id for g in generations for topic_id in _topic_ids(g)})
    materials = _material_refs(db, generations)
    result = []
    for generation in generations:
        found = counts.get(generation.id, {})
        data = dict(
            id=generation.id,
            course_id=generation.course_id,
            question_type=generation.question_type,
            difficulty=generation.difficulty,
            bloom_level=generation.bloom_level,
            question_count=generation.question_count,
            material=materials.get(generation.params.get("material_id")),
            topics=[topics[topic_id] for topic_id in _topic_ids(generation) if topic_id in topics],
            status=generation.status,
            error_message=generation.error_message,
            created_at=generation.created_at,
            started_at=generation.started_at,
            completed_at=generation.completed_at,
            candidate_count=sum(found.values()),
            accepted_count=found.get(ReviewStatus.ACCEPTED, 0),
            rejected_count=found.get(ReviewStatus.REJECTED, 0),
        )
        if with_candidates:
            data["candidates"] = _serialize_candidates(db, generation, generation.candidates)
            result.append(GenerationDetail(**data))
        else:
            result.append(GenerationOut(**data))
    return result


def _serialize_candidates(
    db: Session, generation: QuestionGeneration, candidates: list[GeneratedQuestion]
) -> list[CandidateOut]:
    context_ids = {UUID(item["chunk_id"]) for item in generation.context or []}
    chunk_ids = context_ids | {c.source_chunk_id for c in candidates if c.source_chunk_id}
    chunks = {}
    if chunk_ids:
        for chunk, material_id, title in db.execute(
            select(MaterialChunk, Material.id, Material.title)
            .join(MaterialSegment, MaterialSegment.id == MaterialChunk.material_segment_id)
            .join(Material, Material.id == MaterialSegment.material_id)
            .where(MaterialChunk.id.in_(chunk_ids))
        ).all():
            chunks[chunk.id] = (chunk, Ref(id=material_id, name=title))
    texts = [chunks[i][0].content for i in context_ids if i in chunks]
    topics = _topic_refs(db, {c.topic_id for c in candidates if c.topic_id})
    siblings = [
        c for c in sorted(generation.candidates, key=lambda c: c.position) if c.review_status != ReviewStatus.REJECTED
    ]
    keys = {c.id: rules.duplicate_key(c) for c in siblings}
    result = []
    for candidate in candidates:
        found = rules.warnings(candidate, generation.question_type)
        if candidate.id in keys:
            for other in siblings:
                if other.position >= candidate.position:
                    break
                if rules.similar(keys[other.id], keys[candidate.id]):
                    found.append(f"Mirip dengan soal nomor {other.position}")
                    break
        if texts and candidate.source_quote and not rules.quote_found(candidate.source_quote, texts):
            found.append("Kutipan sumber tidak ditemukan di materi")
        source = None
        if candidate.source_chunk_id in chunks:
            chunk, material = chunks[candidate.source_chunk_id]
            source = SourceChunk(id=chunk.id, content=chunk.content, page_number=chunk.page_number, material=material)
        result.append(
            CandidateOut(
                id=candidate.id,
                position=candidate.position,
                question_text=candidate.question_text,
                options=[CandidateOption(**option) for option in candidate.options or []],
                answer_key=candidate.answer_key,
                explanation=candidate.explanation,
                rubric=candidate.rubric,
                accepted_answers=candidate.accepted_answers or [],
                keywords=candidate.keywords or [],
                source_quote=candidate.source_quote,
                source_chunk=source,
                topic=topics.get(candidate.topic_id),
                review_status=candidate.review_status,
                is_edited=candidate.is_edited,
                reviewed_at=candidate.reviewed_at,
                question_id=candidate.question_id,
                warnings=found,
            )
        )
    return result


def _accept(db: Session, user: User, generation: QuestionGeneration, candidate: GeneratedQuestion) -> None:
    data = _question_input(generation, candidate)
    material_id = None
    if candidate.source_chunk_id:
        material_id = db.scalar(
            select(MaterialSegment.material_id)
            .join(MaterialChunk, MaterialChunk.material_segment_id == MaterialSegment.id)
            .where(MaterialChunk.id == candidate.source_chunk_id)
        )
    question = Question(
        course_id=generation.course_id,
        created_by_user_id=generation.requested_by_user_id,
        topic_id=candidate.topic_id,
        material_id=material_id,
        question_type=data.question_type,
        difficulty=data.difficulty,
        bloom_level=data.bloom_level,
        question_text=data.question_text,
        answer_key=data.answer_key,
        explanation=data.explanation,
        rubric=data.rubric,
        accepted_answers=data.accepted_answers or None,
        keywords=[item.model_dump() for item in data.keywords] or None,
        source=QuestionSource.AI,
        options=[
            QuestionOption(position=position, content=option.content, is_correct=option.is_correct)
            for position, option in enumerate(data.options, 1)
        ],
    )
    db.add(question)
    db.flush()
    now = datetime.now(timezone.utc)
    candidate.question_id = question.id
    candidate.review_status = ReviewStatus.ACCEPTED
    candidate.reviewed_at = now
    candidate.reviewed_by_user_id = user.id
    if candidate.source_chunk_id:
        db.execute(
            update(MaterialChunk)
            .where(MaterialChunk.id == candidate.source_chunk_id)
            .values(used_count=MaterialChunk.used_count + 1, last_used_at=now)
        )


def _reject(user: User, candidate: GeneratedQuestion) -> None:
    candidate.review_status = ReviewStatus.REJECTED
    candidate.reviewed_at = datetime.now(timezone.utc)
    candidate.reviewed_by_user_id = user.id


def _candidate_out(db: Session, user: User, candidate_id: UUID) -> CandidateOut:
    candidate, generation = _get_candidate(db, user, candidate_id)
    return _serialize_candidates(db, generation, [candidate])[0]


@router.post(
    "/courses/{course_id}/generations",
    response_model=GenerationOut,
    status_code=status.HTTP_202_ACCEPTED,
)
def create_generation(
    payload: GenerationCreate,
    background_tasks: BackgroundTasks,
    course: Course = Depends(require_course_access),
    user: User = Depends(require_lecturer),
    db: Session = Depends(get_db),
):
    owned = db.scalar(
        select(Material.id).where(
            Material.id == payload.material_id,
            Material.course_id == course.id,
            Material.uploaded_by_user_id == user.id,
        )
    )
    if owned is None:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, MATERIAL_OUTSIDE_COURSE)
    topic_ids = list(dict.fromkeys(payload.topic_ids))
    if not set(topic_ids) <= retrieval.material_topics(db, payload.material_id):
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, TOPIC_OUTSIDE_MATERIAL)
    if not retrieval.has_chunks(db, payload.material_id, topic_ids):
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, NO_CHUNKS)
    generation = QuestionGeneration(
        course_id=course.id,
        requested_by_user_id=user.id,
        question_type=payload.question_type,
        difficulty=payload.difficulty,
        bloom_level=payload.bloom_level,
        question_count=payload.question_count,
        params={"material_id": str(payload.material_id), "topic_ids": [str(topic_id) for topic_id in topic_ids]},
    )
    db.add(generation)
    db.commit()
    background_tasks.add_task(run_generation, generation.id)
    return _serialize(db, [generation])[0]


@router.get("/courses/{course_id}/generations", response_model=list[GenerationOut])
def list_generations(
    course: Course = Depends(require_course_access),
    user: User = Depends(require_lecturer),
    db: Session = Depends(get_db),
):
    generations = db.scalars(
        select(QuestionGeneration)
        .where(QuestionGeneration.course_id == course.id, QuestionGeneration.requested_by_user_id == user.id)
        .order_by(QuestionGeneration.created_at.desc(), QuestionGeneration.id.desc())
    ).all()
    return _serialize(db, list(generations))


@router.get("/generations/{generation_id}", response_model=GenerationDetail)
def get_generation(
    generation_id: UUID,
    user: User = Depends(require_lecturer),
    db: Session = Depends(get_db),
):
    return _serialize(db, [_get_generation(db, user, generation_id)], with_candidates=True)[0]


@router.delete("/generations/{generation_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_generation(
    generation_id: UUID,
    user: User = Depends(require_lecturer),
    db: Session = Depends(get_db),
):
    generation = _get_generation(db, user, generation_id)
    if generation.status in RUNNING:
        raise HTTPException(status.HTTP_409_CONFLICT, GENERATION_RUNNING)
    db.delete(generation)
    db.commit()


@router.post("/generations/{generation_id}/accept-all", response_model=AcceptAllResult)
def accept_all(
    generation_id: UUID,
    user: User = Depends(require_lecturer),
    db: Session = Depends(get_db),
):
    generation = _get_generation(db, user, generation_id)
    pending = [c for c in generation.candidates if c.review_status == ReviewStatus.PENDING]
    for candidate in pending:
        _accept(db, user, generation, candidate)
    db.commit()
    return AcceptAllResult(accepted=len(pending))


@router.post("/generations/{generation_id}/reject-all", response_model=RejectAllResult)
def reject_all(
    generation_id: UUID,
    user: User = Depends(require_lecturer),
    db: Session = Depends(get_db),
):
    generation = _get_generation(db, user, generation_id)
    pending = [c for c in generation.candidates if c.review_status == ReviewStatus.PENDING]
    for candidate in pending:
        _reject(user, candidate)
    db.commit()
    return RejectAllResult(rejected=len(pending))


@router.put("/generated-questions/{candidate_id}", response_model=CandidateOut)
def update_candidate(
    candidate_id: UUID,
    payload: CandidateInput,
    user: User = Depends(require_lecturer),
    db: Session = Depends(get_db),
):
    candidate, generation = _get_candidate(db, user, candidate_id)
    _ensure_pending(candidate)
    data = _question_input(generation, payload)
    options = [
        {"position": position, "content": option.content, "is_correct": option.is_correct}
        for position, option in enumerate(data.options, 1)
    ] or None
    changes = {
        "question_text": data.question_text,
        "answer_key": data.answer_key,
        "explanation": data.explanation,
        "rubric": data.rubric,
        "accepted_answers": data.accepted_answers or None,
        "keywords": [item.model_dump() for item in data.keywords] or None,
        "options": options,
    }
    if any(getattr(candidate, field) != value for field, value in changes.items()):
        for field, value in changes.items():
            setattr(candidate, field, value)
        candidate.is_edited = True
    db.commit()
    return _candidate_out(db, user, candidate_id)


@router.post("/generated-questions/{candidate_id}/accept", response_model=CandidateOut)
def accept_candidate(
    candidate_id: UUID,
    user: User = Depends(require_lecturer),
    db: Session = Depends(get_db),
):
    candidate, generation = _get_candidate(db, user, candidate_id)
    _ensure_pending(candidate)
    _accept(db, user, generation, candidate)
    db.commit()
    return _candidate_out(db, user, candidate_id)


@router.post("/generated-questions/{candidate_id}/reject", response_model=CandidateOut)
def reject_candidate(
    candidate_id: UUID,
    user: User = Depends(require_lecturer),
    db: Session = Depends(get_db),
):
    candidate, _ = _get_candidate(db, user, candidate_id)
    _ensure_pending(candidate)
    _reject(user, candidate)
    db.commit()
    return _candidate_out(db, user, candidate_id)
