from decimal import Decimal
from uuid import UUID

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.academic.models import Class, ClassStudent
from app.database import get_db
from app.deps import require_lecturer
from app.exams import essay, grading
from app.exams.models import AnswerStatus, Exam, ExamAnswer, ExamAttempt, ExamClass, GradingMethod
from app.exams.router import owned_exam, question_out
from app.exams.schemas import (
    AiGrading,
    AnswerGrade,
    AnsweredQuestion,
    AttemptReview,
    AttemptState,
    ExamParticipant,
    ParticipantRef,
)
from app.questions.models import QuestionType
from app.users.models import User

router = APIRouter(tags=["exam-attempts"])

ATTEMPT_NOT_FOUND = "Attempt not found"
ANSWER_NOT_FOUND = "Answer not found"
ATTEMPT_NOT_SUBMITTED = "Attempt has not been submitted"
SCORE_ABOVE_POINTS = "score must not exceed the question points"


def attempt_state(attempt: ExamAttempt | None) -> AttemptState:
    if attempt is None:
        return AttemptState.NOT_STARTED
    return AttemptState.SUBMITTED if attempt.submitted_at else AttemptState.IN_PROGRESS


def exam_attempts(db: Session, exam: Exam, background: BackgroundTasks) -> list[ExamAttempt]:
    attempts = list(
        db.scalars(
            select(ExamAttempt).where(ExamAttempt.exam_id == exam.id).options(grading.attempt_answers())
        ).all()
    )
    grading.settle(db, attempts, background)
    return attempts


def _ai(answer: ExamAnswer) -> AiGrading | None:
    if answer.question.question_type != QuestionType.ESSAY:
        return None
    return AiGrading(
        suggested_score=essay.suggested_score(answer),
        llm_score=answer.ai_score,
        keyword_score=answer.keyword_score,
        matched_keywords=essay.matched_keywords(answer.answer_text, answer.question.keywords),
        reason=answer.ai_reason,
        error_message=answer.error_message,
    )


def answered(answer: ExamAnswer) -> AnsweredQuestion:
    return AnsweredQuestion(
        id=answer.id,
        question=question_out(answer.question),
        selected_position=answer.selected_position,
        answer_text=answer.answer_text,
        status=answer.status,
        method=answer.method,
        score=answer.score,
        feedback=answer.feedback,
        ai=_ai(answer),
    )


def sorted_answers(attempt: ExamAttempt) -> list[ExamAnswer]:
    return sorted(attempt.answers, key=lambda answer: answer.question.position)


@router.get("/exams/{exam_id}/participants", response_model=list[ExamParticipant])
def list_participants(
    exam_id: UUID,
    background: BackgroundTasks,
    user: User = Depends(require_lecturer),
    db: Session = Depends(get_db),
):
    exam = owned_exam(db, user, exam_id)
    attempts = {attempt.student_user_id: attempt for attempt in exam_attempts(db, exam, background)}
    rows = db.execute(
        select(User, Class)
        .join(ClassStudent, ClassStudent.user_id == User.id)
        .join(Class, Class.id == ClassStudent.class_id)
        .join(ExamClass, ExamClass.class_id == Class.id)
        .where(ExamClass.exam_id == exam.id)
        .order_by(Class.name, User.nrp, User.name)
    ).all()
    result = []
    for student, cls in rows:
        attempt = attempts.get(student.id)
        result.append(
            ExamParticipant(
                id=student.id,
                name=student.name,
                nrp=student.nrp,
                class_id=cls.id,
                class_name=cls.name,
                attempt_id=attempt.id if attempt else None,
                state=attempt_state(attempt),
                started_at=attempt.started_at if attempt else None,
                submitted_at=attempt.submitted_at if attempt else None,
                violation_count=attempt.violation_count if attempt else 0,
                score=grading.total_score(attempt) if attempt else None,
                pending_review=grading.pending_review(attempt) if attempt and attempt.submitted_at else 0,
            )
        )
    return result


def _attempt(
    db: Session, user: User, exam_id: UUID, attempt_id: UUID, background: BackgroundTasks
) -> tuple[Exam, ExamAttempt]:
    exam = owned_exam(db, user, exam_id)
    attempt = db.scalar(
        select(ExamAttempt)
        .where(ExamAttempt.id == attempt_id, ExamAttempt.exam_id == exam.id)
        .options(grading.attempt_answers(), selectinload(ExamAttempt.student))
    )
    if attempt is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, ATTEMPT_NOT_FOUND)
    grading.settle(db, [attempt], background)
    return exam, attempt


def _review(exam: Exam, attempt: ExamAttempt) -> AttemptReview:
    return AttemptReview(
        id=attempt.id,
        exam_id=exam.id,
        student=ParticipantRef(id=attempt.student.id, name=attempt.student.name, nrp=attempt.student.nrp),
        started_at=attempt.started_at,
        deadline_at=attempt.deadline_at,
        submitted_at=attempt.submitted_at,
        violation_count=attempt.violation_count,
        score=grading.total_score(attempt),
        total_points=sum((Decimal(q.points) for q in exam.questions), Decimal(0)),
        answers=[answered(answer) for answer in sorted_answers(attempt)],
    )


@router.get("/exams/{exam_id}/attempts/{attempt_id}", response_model=AttemptReview)
def get_attempt(
    exam_id: UUID,
    attempt_id: UUID,
    background: BackgroundTasks,
    user: User = Depends(require_lecturer),
    db: Session = Depends(get_db),
):
    return _review(*_attempt(db, user, exam_id, attempt_id, background))


def _submitted(db: Session, user: User, exam_id: UUID, attempt_id: UUID, background: BackgroundTasks):
    exam, attempt = _attempt(db, user, exam_id, attempt_id, background)
    if attempt.submitted_at is None:
        raise HTTPException(status.HTTP_409_CONFLICT, ATTEMPT_NOT_SUBMITTED)
    return exam, attempt


def _reviewed(db: Session, user: User, exam_id: UUID, attempt_id: UUID, background: BackgroundTasks):
    db.commit()
    db.expire_all()
    return _review(*_attempt(db, user, exam_id, attempt_id, background))


@router.put("/exams/{exam_id}/attempts/{attempt_id}/answers/{answer_id}", response_model=AttemptReview)
def grade_answer(
    exam_id: UUID,
    attempt_id: UUID,
    answer_id: UUID,
    payload: AnswerGrade,
    background: BackgroundTasks,
    user: User = Depends(require_lecturer),
    db: Session = Depends(get_db),
):
    _, attempt = _attempt(db, user, exam_id, attempt_id, background)
    answer = next((item for item in attempt.answers if item.id == answer_id), None)
    if answer is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, ANSWER_NOT_FOUND)
    if attempt.submitted_at is None:
        raise HTTPException(status.HTTP_409_CONFLICT, ATTEMPT_NOT_SUBMITTED)
    if payload.score > Decimal(answer.question.points):
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, SCORE_ABOVE_POINTS)
    answer.score = payload.score
    answer.feedback = payload.feedback if answer.question.question_type == QuestionType.ESSAY else None
    answer.status = AnswerStatus.REVIEWED
    answer.method = GradingMethod.MANUAL
    answer.graded_by_user_id = user.id
    return _reviewed(db, user, exam_id, attempt_id, background)


@router.post("/exams/{exam_id}/attempts/{attempt_id}/accept-ai", response_model=AttemptReview)
def accept_ai_scores(
    exam_id: UUID,
    attempt_id: UUID,
    background: BackgroundTasks,
    user: User = Depends(require_lecturer),
    db: Session = Depends(get_db),
):
    _, attempt = _submitted(db, user, exam_id, attempt_id, background)
    for answer in attempt.answers:
        suggestion = essay.suggested_score(answer)
        if answer.status == AnswerStatus.NEEDS_REVIEW and suggestion is not None:
            answer.score = suggestion
            answer.status = AnswerStatus.REVIEWED
            answer.method = GradingMethod.AI
            answer.graded_by_user_id = user.id
    return _reviewed(db, user, exam_id, attempt_id, background)


@router.post("/exams/{exam_id}/attempts/{attempt_id}/ai-grading", response_model=AttemptReview)
def retry_ai_grading(
    exam_id: UUID,
    attempt_id: UUID,
    background: BackgroundTasks,
    user: User = Depends(require_lecturer),
    db: Session = Depends(get_db),
):
    _, attempt = _submitted(db, user, exam_id, attempt_id, background)
    for answer in attempt.answers:
        if answer.status == AnswerStatus.FAILED:
            essay.reset(answer)
    essay.schedule(background, [attempt])
    return _reviewed(db, user, exam_id, attempt_id, background)
