import re
import unicodedata
from datetime import datetime, timezone
from decimal import Decimal

from fastapi import BackgroundTasks
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.database import SessionLocal
from app.exams import essay
from app.exams.typos import typo_count
from app.exams.models import AnswerStatus, ExamAnswer, ExamAttempt, GradingMethod
from app.questions.models import QuestionType

PUNCTUATION = ".,;:!?\"'()[]"
TYPO_PENALTY = Decimal("0.25")
WAITING = (AnswerStatus.UNGRADED, AnswerStatus.NEEDS_REVIEW, AnswerStatus.FAILED)


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


def normalize(text: str | None) -> str:
    folded = unicodedata.normalize("NFKC", text or "").casefold()
    return " ".join(folded.split()).strip(PUNCTUATION).strip()


def _auto(answer: ExamAnswer, method: GradingMethod, correct: bool, typos: int = 0) -> None:
    answer.status = AnswerStatus.AUTO_GRADED
    answer.method = method
    credit = 1 - TYPO_PENALTY * typos if correct else Decimal(0)
    answer.score = (Decimal(answer.question.points) * credit).quantize(Decimal("0.01"))


def short_answer_form(text: str | None) -> str:
    text = re.sub(r"(?<=\d),(?=\d)", ".", normalize(text))
    return re.sub(r"(?<=\d)\s+(?=[^\W\d_])", "", text)


def _short_answer(answer: ExamAnswer) -> None:
    question = answer.question
    given = short_answer_form(answer.answer_text)
    key = short_answer_form(question.answer_key)
    alternatives = [short_answer_form(item) for item in question.accepted_answers or []]
    if not given:
        _auto(answer, GradingMethod.EXACT, False)
    elif given == key:
        _auto(answer, GradingMethod.EXACT, True)
    elif given in alternatives:
        _auto(answer, GradingMethod.ALTERNATIVE, True)
    elif (typos := typo_count(given, [key, *alternatives])) is not None:
        _auto(answer, GradingMethod.APPROXIMATE, True, typos)
    else:
        _auto(answer, GradingMethod.EXACT, False)


def grade(answer: ExamAnswer) -> None:
    question = answer.question
    kind = QuestionType(question.question_type)
    if kind == QuestionType.MULTIPLE_CHOICE:
        correct = next(i for i, option in enumerate(question.options or [], 1) if option["is_correct"])
        _auto(answer, GradingMethod.KEY, answer.selected_position == correct)
    elif kind == QuestionType.TRUE_FALSE:
        _auto(answer, GradingMethod.KEY, answer.answer_text == question.answer_key)
    elif kind == QuestionType.SHORT_ANSWER:
        _short_answer(answer)
    else:
        essay.reset(answer)


def submit(attempt: ExamAttempt, when: datetime) -> None:
    attempt.submitted_at = when
    for answer in attempt.answers:
        grade(answer)


def close_overdue(attempts: list[ExamAttempt], now: datetime) -> list[ExamAttempt]:
    closed = [attempt for attempt in attempts if attempt.submitted_at is None and attempt.deadline_at <= now]
    for attempt in closed:
        submit(attempt, attempt.deadline_at)
    return closed


def settle(db: Session, attempts: list[ExamAttempt], background: BackgroundTasks) -> None:
    closed = close_overdue(attempts, utcnow())
    if closed:
        db.commit()
        essay.schedule(background, closed)


def attempt_answers():
    return selectinload(ExamAttempt.answers).selectinload(ExamAnswer.question)


def close_overdue_on_startup() -> None:
    db: Session = SessionLocal()
    try:
        now = utcnow()
        attempts = db.scalars(
            select(ExamAttempt)
            .where(ExamAttempt.submitted_at.is_(None), ExamAttempt.deadline_at <= now)
            .options(attempt_answers())
        ).all()
        if close_overdue(list(attempts), now):
            db.commit()
    finally:
        db.close()


def total_score(attempt: ExamAttempt) -> Decimal | None:
    if attempt.submitted_at is None:
        return None
    return sum((Decimal(answer.score) for answer in attempt.answers if answer.score is not None), Decimal(0))


def pending_review(attempt: ExamAttempt) -> int:
    return sum(1 for answer in attempt.answers if answer.status in WAITING)
