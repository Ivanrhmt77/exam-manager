import unicodedata
from datetime import datetime, timezone
from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.database import SessionLocal
from app.exams.models import AnswerStatus, ExamAnswer, ExamAttempt, GradingMethod
from app.questions.models import QuestionType

PUNCTUATION = ".,;:!?\"'()[]"


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


def normalize(text: str | None) -> str:
    folded = unicodedata.normalize("NFKC", text or "").casefold()
    return " ".join(folded.split()).strip(PUNCTUATION).strip()


def _auto(answer: ExamAnswer, method: GradingMethod, correct: bool) -> None:
    answer.status = AnswerStatus.AUTO_GRADED
    answer.method = method
    answer.score = Decimal(answer.question.points) if correct else Decimal(0)


def grade(answer: ExamAnswer) -> None:
    question = answer.question
    kind = QuestionType(question.question_type)
    if kind == QuestionType.MULTIPLE_CHOICE:
        correct = next(i for i, option in enumerate(question.options or [], 1) if option["is_correct"])
        _auto(answer, GradingMethod.KEY, answer.selected_position == correct)
    elif kind == QuestionType.TRUE_FALSE:
        _auto(answer, GradingMethod.KEY, answer.answer_text == question.answer_key)
    elif kind == QuestionType.SHORT_ANSWER:
        given = normalize(answer.answer_text)
        if given and given == normalize(question.answer_key):
            _auto(answer, GradingMethod.EXACT, True)
        elif given and given in {normalize(item) for item in question.accepted_answers or []}:
            _auto(answer, GradingMethod.ALTERNATIVE, True)
        else:
            _auto(answer, GradingMethod.EXACT, False)
    else:
        answer.status = AnswerStatus.NEEDS_REVIEW
        answer.method = None
        answer.score = None


def submit(attempt: ExamAttempt, when: datetime) -> None:
    attempt.submitted_at = when
    for answer in attempt.answers:
        grade(answer)


def close_overdue(attempts: list[ExamAttempt], now: datetime) -> bool:
    closed = False
    for attempt in attempts:
        if attempt.submitted_at is None and attempt.deadline_at <= now:
            submit(attempt, attempt.deadline_at)
            closed = True
    return closed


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
    waiting = (AnswerStatus.UNGRADED, AnswerStatus.NEEDS_REVIEW)
    return sum(1 for answer in attempt.answers if answer.status in waiting)
