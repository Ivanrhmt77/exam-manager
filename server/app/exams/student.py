from datetime import timedelta
from decimal import Decimal
from uuid import UUID

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Response, status
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.academic.models import ClassStudent
from app.database import commit_or_409, get_db
from app.deps import require_student
from app.exams import essay, grading
from app.exams.attempts import answered, attempt_state, sorted_answers
from app.exams.models import Exam, ExamAnswer, ExamAttempt, ExamClass, ExamStatus
from app.exams.router import course_out
from app.exams.schemas import (
    AnswerInput,
    AttemptOut,
    AttemptQuestion,
    ExamResult,
    ResultAnswer,
    StudentAttempt,
    StudentExamOut,
    StudentExamSummary,
    ViolationCount,
)
from app.questions.models import QuestionType
from app.users.models import User

router = APIRouter(prefix="/student", tags=["student-exams"])

EXAM_NOT_FOUND = "Exam not found"
ATTEMPT_NOT_FOUND = "Attempt not found"
QUESTION_NOT_FOUND = "Question not found"
EXAM_NOT_OPEN = "Exam is not open"
ALREADY_STARTED = "Exam already started"
ATTEMPT_CLOSED = "Attempt is already closed"
INVALID_ANSWER = "Answer does not match the question type"
RESULTS_NOT_PUBLISHED = "Results are not published"
MAX_SHORT_ANSWER = 500
EXAM_OPTIONS = (
    selectinload(Exam.questions),
    selectinload(Exam.classes),
    selectinload(Exam.course),
    selectinload(Exam.creator),
)


def _class_ids(db: Session, user: User) -> set[UUID]:
    return set(db.scalars(select(ClassStudent.class_id).where(ClassStudent.user_id == user.id)).all())


def _visible_exams(class_ids: set[UUID]):
    assigned = select(ExamClass.exam_id).where(ExamClass.class_id.in_(class_ids))
    return select(Exam).where(Exam.id.in_(assigned), Exam.status == ExamStatus.PUBLISHED).options(*EXAM_OPTIONS)


def _attempts(
    db: Session, user: User, exam_ids: list[UUID], background: BackgroundTasks
) -> dict[UUID, ExamAttempt]:
    attempts = list(
        db.scalars(
            select(ExamAttempt)
            .where(ExamAttempt.student_user_id == user.id, ExamAttempt.exam_id.in_(exam_ids))
            .options(grading.attempt_answers())
        ).all()
    )
    grading.settle(db, attempts, background)
    return {attempt.exam_id: attempt for attempt in attempts}


def _total_points(exam: Exam) -> Decimal:
    return sum((Decimal(q.points) for q in exam.questions), Decimal(0))


def _results_visible(attempt: ExamAttempt | None) -> bool:
    return attempt is not None and attempt.submitted_at is not None and grading.pending_review(attempt) == 0


def _answer_key_available(exam: Exam, attempt: ExamAttempt | None) -> bool:
    return exam.show_answer_key and exam.ends_at <= grading.utcnow() and _results_visible(attempt)


def _summary_fields(exam: Exam, attempt: ExamAttempt | None, class_ids: set[UUID]) -> dict:
    published = _results_visible(attempt)
    return {
        "id": exam.id,
        "title": exam.title,
        "exam_type": exam.exam_type,
        "nature": exam.nature,
        "course": course_out(exam.course),
        "lecturer_name": exam.creator.name,
        "class_names": [cls.name for cls in exam.classes if cls.id in class_ids],
        "starts_at": exam.starts_at,
        "ends_at": exam.ends_at,
        "duration_minutes": exam.duration_minutes,
        "question_count": len(exam.questions),
        "total_points": _total_points(exam),
        "results_published": published,
        "show_answer_key": exam.show_answer_key,
        "answer_key_available": _answer_key_available(exam, attempt),
        "attempt": StudentAttempt(
            state=attempt_state(attempt),
            started_at=attempt.started_at if attempt else None,
            deadline_at=attempt.deadline_at if attempt else None,
            submitted_at=attempt.submitted_at if attempt else None,
            score=grading.total_score(attempt) if attempt and published else None,
        ),
    }


@router.get("/exams", response_model=list[StudentExamSummary])
def list_exams(
    background: BackgroundTasks,
    class_id: UUID | None = None,
    user: User = Depends(require_student),
    db: Session = Depends(get_db),
):
    class_ids = _class_ids(db, user)
    query = _visible_exams(class_ids).order_by(Exam.starts_at.desc(), Exam.id)
    if class_id is not None:
        query = query.where(Exam.id.in_(select(ExamClass.exam_id).where(ExamClass.class_id == class_id)))
    exams = db.scalars(query).all()
    attempts = _attempts(db, user, [exam.id for exam in exams], background)
    return [StudentExamSummary(**_summary_fields(exam, attempts.get(exam.id), class_ids)) for exam in exams]


def _exam(db: Session, user: User, exam_id: UUID) -> tuple[Exam, set[UUID]]:
    class_ids = _class_ids(db, user)
    exam = db.scalar(_visible_exams(class_ids).where(Exam.id == exam_id))
    if exam is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, EXAM_NOT_FOUND)
    return exam, class_ids


@router.get("/exams/{exam_id}", response_model=StudentExamOut)
def get_exam(
    exam_id: UUID, background: BackgroundTasks, user: User = Depends(require_student), db: Session = Depends(get_db)
):
    exam, class_ids = _exam(db, user, exam_id)
    attempt = _attempts(db, user, [exam.id], background).get(exam.id)
    return StudentExamOut(**_summary_fields(exam, attempt, class_ids), instructions=exam.instructions)


def _attempt_out(exam: Exam, attempt: ExamAttempt) -> AttemptOut:
    return AttemptOut(
        id=attempt.id,
        exam_id=exam.id,
        exam_title=exam.title,
        course_name=exam.course.name,
        nature=exam.nature,
        deadline_at=attempt.deadline_at,
        server_time=grading.utcnow(),
        violation_count=attempt.violation_count,
        questions=[
            AttemptQuestion(
                id=answer.question.id,
                position=answer.question.position,
                points=answer.question.points,
                question_type=answer.question.question_type,
                question_text=answer.question.question_text,
                options=[option["content"] for option in answer.question.options or []],
                selected_position=answer.selected_position,
                answer_text=answer.answer_text,
            )
            for answer in sorted_answers(attempt)
        ],
    )


@router.post("/exams/{exam_id}/start", response_model=AttemptOut, status_code=status.HTTP_201_CREATED)
def start_exam(
    exam_id: UUID, background: BackgroundTasks, user: User = Depends(require_student), db: Session = Depends(get_db)
):
    exam, _ = _exam(db, user, exam_id)
    now = grading.utcnow()
    if not exam.starts_at <= now < exam.ends_at:
        raise HTTPException(status.HTTP_409_CONFLICT, EXAM_NOT_OPEN)
    if _attempts(db, user, [exam.id], background):
        raise HTTPException(status.HTTP_409_CONFLICT, ALREADY_STARTED)
    attempt = ExamAttempt(
        exam_id=exam.id,
        student_user_id=user.id,
        started_at=now,
        deadline_at=min(now + timedelta(minutes=exam.duration_minutes), exam.ends_at),
        answers=[ExamAnswer(exam_question_id=question.id, question=question) for question in exam.questions],
    )
    db.add(attempt)
    commit_or_409(db, ALREADY_STARTED)
    return _attempt_out(exam, attempt)


def _open_attempt(attempt: ExamAttempt | None) -> ExamAttempt:
    if attempt is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, ATTEMPT_NOT_FOUND)
    if attempt.submitted_at is not None:
        raise HTTPException(status.HTTP_409_CONFLICT, ATTEMPT_CLOSED)
    return attempt


@router.get("/exams/{exam_id}/attempt", response_model=AttemptOut)
def get_attempt(
    exam_id: UUID, background: BackgroundTasks, user: User = Depends(require_student), db: Session = Depends(get_db)
):
    exam, _ = _exam(db, user, exam_id)
    attempt = _open_attempt(_attempts(db, user, [exam.id], background).get(exam.id))
    return _attempt_out(exam, attempt)


def _own_attempt(db: Session, user: User, attempt_id: UUID, background: BackgroundTasks) -> ExamAttempt:
    attempt = db.scalar(
        select(ExamAttempt)
        .where(ExamAttempt.id == attempt_id, ExamAttempt.student_user_id == user.id)
        .options(grading.attempt_answers())
    )
    if attempt is not None:
        grading.settle(db, [attempt], background)
    return _open_attempt(attempt)


def _check_answer(kind: QuestionType, option_count: int, payload: AnswerInput) -> bool:
    if kind == QuestionType.MULTIPLE_CHOICE:
        return payload.answer_text is None and (payload.selected_position or 0) <= option_count
    if payload.selected_position is not None:
        return False
    if kind == QuestionType.TRUE_FALSE:
        return payload.answer_text in (None, "true", "false")
    if kind == QuestionType.SHORT_ANSWER:
        return len(payload.answer_text or "") <= MAX_SHORT_ANSWER
    return True


@router.put("/attempts/{attempt_id}/answers/{question_id}", status_code=status.HTTP_204_NO_CONTENT)
def save_answer(
    attempt_id: UUID,
    question_id: UUID,
    payload: AnswerInput,
    background: BackgroundTasks,
    user: User = Depends(require_student),
    db: Session = Depends(get_db),
):
    attempt = _own_attempt(db, user, attempt_id, background)
    answer = next((item for item in attempt.answers if item.exam_question_id == question_id), None)
    if answer is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, QUESTION_NOT_FOUND)
    question = answer.question
    if not _check_answer(QuestionType(question.question_type), len(question.options or []), payload):
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, INVALID_ANSWER)
    answer.selected_position = payload.selected_position
    answer.answer_text = payload.answer_text
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/attempts/{attempt_id}/submit", status_code=status.HTTP_204_NO_CONTENT)
def submit_attempt(
    attempt_id: UUID, background: BackgroundTasks, user: User = Depends(require_student), db: Session = Depends(get_db)
):
    attempt = _own_attempt(db, user, attempt_id, background)
    grading.submit(attempt, grading.utcnow())
    db.commit()
    essay.schedule(background, [attempt])
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/attempts/{attempt_id}/violations", response_model=ViolationCount)
def record_violation(
    attempt_id: UUID, background: BackgroundTasks, user: User = Depends(require_student), db: Session = Depends(get_db)
):
    attempt = _own_attempt(db, user, attempt_id, background)
    attempt.violation_count = min(attempt.violation_count + 1, 32767)
    db.commit()
    return ViolationCount(violation_count=attempt.violation_count)


def _submitted_attempt(db: Session, user: User, exam: Exam, background: BackgroundTasks) -> ExamAttempt:
    attempt = _attempts(db, user, [exam.id], background).get(exam.id)
    if attempt is None or attempt.submitted_at is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, ATTEMPT_NOT_FOUND)
    if not _results_visible(attempt):
        raise HTTPException(status.HTTP_409_CONFLICT, RESULTS_NOT_PUBLISHED)
    return attempt


@router.get("/exams/{exam_id}/result", response_model=ExamResult)
def get_result(
    exam_id: UUID, background: BackgroundTasks, user: User = Depends(require_student), db: Session = Depends(get_db)
):
    exam, _ = _exam(db, user, exam_id)
    attempt = _submitted_attempt(db, user, exam, background)
    key_available = _answer_key_available(exam, attempt)
    answer_key = [answered(answer) for answer in sorted_answers(attempt)] if key_available else []
    for item in answer_key:
        item.question.rubric = None
        item.question.keywords = []
        item.ai = None
    return ExamResult(
        exam_id=exam.id,
        title=exam.title,
        course=course_out(exam.course),
        starts_at=exam.starts_at,
        ends_at=exam.ends_at,
        submitted_at=attempt.submitted_at,
        score=grading.total_score(attempt),
        total_points=_total_points(exam),
        show_answer_key=exam.show_answer_key,
        answer_key_available=key_available,
        answer_key=answer_key,
        answers=[
            ResultAnswer(
                id=answer.id,
                position=answer.question.position,
                points=answer.question.points,
                question_type=answer.question.question_type,
                question_text=answer.question.question_text,
                options=[option["content"] for option in answer.question.options or []],
                selected_position=answer.selected_position,
                answer_text=answer.answer_text,
            )
            for answer in sorted_answers(attempt)
        ],
    )
