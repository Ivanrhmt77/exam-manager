import subprocess
import tempfile
from decimal import Decimal
from pathlib import Path
from urllib.parse import quote
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session, selectinload

from app.academic.models import Class, ClassStatus, Course, UserCourse
from app.academic.period import class_status, current_period
from app.database import get_db
from app.deps import assigned_to, require_course_access, require_lecturer
from app.exams import document
from app.exams import grading
from app.exams.models import Exam, ExamAttempt, ExamClass, ExamQuestion, ExamStatus, QuestionSet
from app.exams.schemas import (
    DocumentFormat,
    DocumentVersion,
    ExamClassOut,
    ExamCourse,
    ExamCreate,
    ExamInput,
    ExamOption,
    ExamOut,
    ExamPublish,
    ExamQuestionOut,
    ExamSummary,
    QuestionSetRef,
    UpcomingExam,
)
from app.exams.sets import SET_OPTIONS, topic_names
from app.materials import pipeline
from app.questions.models import Question
from app.users.models import User

router = APIRouter(tags=["exams"])

EXAM_NOT_FOUND = "Exam not found"
CLASS_NOT_FOUND = "Class not found"
SET_OUTSIDE_COURSE = "question_set_id must reference one of your question sets in this course"
EMPTY_QUESTION_SET = "Question set has no questions"
NO_QUESTION_SET = "Exam has no source question set"
CLASS_OUTSIDE_PERIOD = "class_ids must reference your classes of this course in the exam period"
CLASS_NOT_ACTIVE = "class_ids must reference active classes"
CONVERSION_FAILED = "PDF conversion failed"
EXAM_LOCKED = "Exam already has attempts"
PUBLISH_UNSCHEDULED = "Exam must be scheduled before publishing"
PUBLISH_ENDED = "Exam schedule has already ended"
NOT_PUBLISHED = "Exam is not published"
EXAM_NOT_ENDED = "Exam has not ended"
ANSWERS_PENDING = "Some answers still need review"
MEDIA_TYPES = {
    DocumentFormat.PDF: "application/pdf",
    DocumentFormat.DOCX: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
}
LIST_OPTIONS = (selectinload(Exam.questions), selectinload(Exam.classes), selectinload(Exam.question_set))
EXAM_OPTIONS = (
    selectinload(Exam.questions),
    selectinload(Exam.classes),
    selectinload(Exam.course),
    selectinload(Exam.creator),
    selectinload(Exam.question_set),
)


def owned_exam(db: Session, user: User, exam_id: UUID) -> Exam:
    exam = db.scalar(
        select(Exam)
        .join(UserCourse, assigned_to(Exam.course_id, user))
        .where(Exam.id == exam_id, Exam.created_by_user_id == user.id)
        .options(*EXAM_OPTIONS)
    )
    if exam is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, EXAM_NOT_FOUND)
    return exam


def _reload(db: Session, user: User, exam_id: UUID) -> Exam:
    db.expire_all()
    return owned_exam(db, user, exam_id)


def _summary_fields(exam: Exam) -> dict:
    source = exam.question_set
    return {
        "id": exam.id,
        "question_set": QuestionSetRef(id=source.id, title=source.title) if source else None,
        "title": exam.title,
        "exam_type": exam.exam_type,
        "academic_year": exam.academic_year,
        "term": exam.term,
        "nature": exam.nature,
        "starts_at": exam.starts_at,
        "ends_at": exam.ends_at,
        "duration_minutes": exam.duration_minutes,
        "question_count": len(exam.questions),
        "total_points": sum((Decimal(q.points) for q in exam.questions), Decimal(0)),
        "classes": [ExamClassOut(id=cls.id, name=cls.name) for cls in exam.classes],
        "status": exam.status,
        "results_published_at": exam.results_published_at,
        "show_answer_key": exam.show_answer_key,
        "attempt_count": exam.attempt_count,
        "created_at": exam.created_at,
        "updated_at": exam.updated_at,
    }


def _summary(exam: Exam) -> ExamSummary:
    return ExamSummary(**_summary_fields(exam))


def course_out(course: Course) -> ExamCourse:
    return ExamCourse(
        id=course.id,
        code=course.code,
        name=course.name,
        study_program=course.study_program,
        department=course.department,
    )


def _out(exam: Exam) -> ExamOut:
    return ExamOut(
        **_summary_fields(exam),
        course=course_out(exam.course),
        lecturer_name=exam.creator.name,
        instructions=exam.instructions,
        questions=[question_out(q) for q in exam.questions],
    )


def question_out(q: ExamQuestion) -> ExamQuestionOut:
    return ExamQuestionOut(
        id=q.id,
        question_id=q.question_id,
        position=q.position,
        points=q.points,
        question_type=q.question_type,
        difficulty=q.difficulty,
        topic_name=q.topic_name,
        question_text=q.question_text,
        options=[ExamOption(**option) for option in q.options or []],
        answer_key=q.answer_key,
        accepted_answers=q.accepted_answers or [],
        rubric=q.rubric,
        explanation=q.explanation,
    )


def _ensure_unlocked(exam: Exam) -> None:
    if exam.attempt_count:
        raise HTTPException(status.HTTP_409_CONFLICT, EXAM_LOCKED)


def _apply(exam: Exam, payload: ExamInput) -> None:
    for field, value in payload.model_dump(exclude={"class_ids"}).items():
        setattr(exam, field, value)


def _check_classes(db: Session, user: User, course_id: UUID, payload: ExamInput, assigned: set[UUID]) -> set[UUID]:
    ids = set(payload.class_ids)
    found = set(
        db.scalars(
            select(Class.id)
            .join(UserCourse, Class.user_course_id == UserCourse.id)
            .where(
                Class.id.in_(ids),
                UserCourse.user_id == user.id,
                UserCourse.course_id == course_id,
                Class.academic_year == payload.academic_year,
                Class.term == payload.term,
            )
        ).all()
    )
    if found != ids:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, CLASS_OUTSIDE_PERIOD)
    active = class_status(payload.academic_year, payload.term, current_period(db)) == ClassStatus.ACTIVE
    if not active and ids - assigned:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, CLASS_NOT_ACTIVE)
    return ids


@router.get("/courses/{course_id}/exams", response_model=list[ExamSummary])
def list_exams(
    course: Course = Depends(require_course_access),
    user: User = Depends(require_lecturer),
    db: Session = Depends(get_db),
):
    exams = db.scalars(
        select(Exam)
        .where(Exam.course_id == course.id, Exam.created_by_user_id == user.id)
        .options(*LIST_OPTIONS)
        .order_by(Exam.created_at.desc(), Exam.id.desc())
    ).all()
    return [_summary(exam) for exam in exams]


@router.get("/me/upcoming-exams", response_model=list[UpcomingExam])
def list_upcoming_exams(user: User = Depends(require_lecturer), db: Session = Depends(get_db)):
    exams = db.scalars(
        select(Exam)
        .join(UserCourse, assigned_to(Exam.course_id, user))
        .where(Exam.created_by_user_id == user.id, Exam.ends_at > func.now())
        .options(*LIST_OPTIONS, selectinload(Exam.course))
        .order_by(Exam.starts_at, Exam.id)
    ).all()
    return [UpcomingExam(**_summary_fields(exam), course=course_out(exam.course)) for exam in exams]


@router.get("/me/classes/{class_id}/exams", response_model=list[ExamSummary])
def list_class_exams(class_id: UUID, user: User = Depends(require_lecturer), db: Session = Depends(get_db)):
    owned = db.scalar(
        select(Class.id)
        .join(UserCourse, Class.user_course_id == UserCourse.id)
        .where(Class.id == class_id, UserCourse.user_id == user.id)
    )
    if owned is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, CLASS_NOT_FOUND)
    exams = db.scalars(
        select(Exam)
        .join(ExamClass, ExamClass.exam_id == Exam.id)
        .where(ExamClass.class_id == class_id, Exam.created_by_user_id == user.id)
        .options(*LIST_OPTIONS)
        .order_by(Exam.starts_at.desc().nulls_first(), Exam.created_at.desc())
    ).all()
    return [_summary(exam) for exam in exams]


@router.post("/courses/{course_id}/exams", response_model=ExamOut, status_code=status.HTTP_201_CREATED)
def create_exam(
    payload: ExamCreate,
    course: Course = Depends(require_course_access),
    user: User = Depends(require_lecturer),
    db: Session = Depends(get_db),
):
    question_set = db.scalar(
        select(QuestionSet)
        .where(
            QuestionSet.id == payload.question_set_id,
            QuestionSet.course_id == course.id,
            QuestionSet.created_by_user_id == user.id,
        )
        .options(*SET_OPTIONS)
    )
    if question_set is None:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, SET_OUTSIDE_COURSE)
    if not question_set.items:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, EMPTY_QUESTION_SET)
    class_ids = _check_classes(db, user, course.id, payload, set())
    exam = Exam(course_id=course.id, created_by_user_id=user.id, question_set_id=question_set.id)
    _apply(exam, payload)
    exam.questions = _copy_questions(db, question_set)
    db.add(exam)
    db.flush()
    db.add_all(ExamClass(exam_id=exam.id, class_id=class_id) for class_id in class_ids)
    db.commit()
    return _out(_reload(db, user, exam.id))


@router.get("/exams/{exam_id}", response_model=ExamOut)
def get_exam(exam_id: UUID, user: User = Depends(require_lecturer), db: Session = Depends(get_db)):
    return _out(owned_exam(db, user, exam_id))


@router.put("/exams/{exam_id}", response_model=ExamOut)
def update_exam(
    exam_id: UUID,
    payload: ExamInput,
    user: User = Depends(require_lecturer),
    db: Session = Depends(get_db),
):
    exam = owned_exam(db, user, exam_id)
    _ensure_unlocked(exam)
    assigned = {cls.id for cls in exam.classes}
    class_ids = _check_classes(db, user, exam.course_id, payload, assigned)
    _apply(exam, payload)
    if class_ids != assigned:
        db.execute(delete(ExamClass).where(ExamClass.exam_id == exam.id))
        db.add_all(ExamClass(exam_id=exam.id, class_id=class_id) for class_id in class_ids)
    db.commit()
    return _out(_reload(db, user, exam_id))


@router.delete("/exams/{exam_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_exam(exam_id: UUID, user: User = Depends(require_lecturer), db: Session = Depends(get_db)):
    exam = owned_exam(db, user, exam_id)
    _ensure_unlocked(exam)
    db.delete(exam)
    db.commit()


@router.post("/exams/{exam_id}/publish", response_model=ExamOut)
def publish_exam(
    exam_id: UUID, payload: ExamPublish, user: User = Depends(require_lecturer), db: Session = Depends(get_db)
):
    exam = owned_exam(db, user, exam_id)
    if exam.starts_at is None or exam.ends_at is None:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, PUBLISH_UNSCHEDULED)
    if exam.ends_at <= grading.utcnow():
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, PUBLISH_ENDED)
    exam.status = ExamStatus.PUBLISHED
    exam.show_answer_key = payload.show_answer_key
    db.commit()
    return _out(_reload(db, user, exam_id))


@router.post("/exams/{exam_id}/unpublish", response_model=ExamOut)
def unpublish_exam(exam_id: UUID, user: User = Depends(require_lecturer), db: Session = Depends(get_db)):
    exam = owned_exam(db, user, exam_id)
    _ensure_unlocked(exam)
    exam.status = ExamStatus.DRAFT
    db.commit()
    return _out(_reload(db, user, exam_id))


@router.post("/exams/{exam_id}/publish-results", response_model=ExamOut)
def publish_results(exam_id: UUID, user: User = Depends(require_lecturer), db: Session = Depends(get_db)):
    exam = owned_exam(db, user, exam_id)
    if exam.status != ExamStatus.PUBLISHED:
        raise HTTPException(status.HTTP_409_CONFLICT, NOT_PUBLISHED)
    now = grading.utcnow()
    if exam.ends_at > now:
        raise HTTPException(status.HTTP_409_CONFLICT, EXAM_NOT_ENDED)
    attempts = db.scalars(
        select(ExamAttempt).where(ExamAttempt.exam_id == exam.id).options(grading.attempt_answers())
    ).all()
    grading.close_overdue(list(attempts), now)
    if any(grading.pending_review(attempt) for attempt in attempts):
        db.commit()
        raise HTTPException(status.HTTP_409_CONFLICT, ANSWERS_PENDING)
    exam.results_published_at = now
    db.commit()
    return _out(_reload(db, user, exam_id))


def _snapshot(question: Question, topic_name: str | None) -> ExamQuestion:
    return ExamQuestion(
        question_id=question.id,
        question_type=question.question_type,
        difficulty=question.difficulty,
        topic_name=topic_name,
        question_text=question.question_text,
        options=[{"content": o.content, "is_correct": o.is_correct} for o in question.options] or None,
        answer_key=question.answer_key,
        accepted_answers=question.accepted_answers,
        rubric=question.rubric,
        explanation=question.explanation,
    )


def _copy_questions(db: Session, question_set: QuestionSet) -> list[ExamQuestion]:
    names = topic_names(db, [item.question for item in question_set.items])
    rows = []
    for position, item in enumerate(question_set.items, 1):
        row = _snapshot(item.question, names[item.question_id])
        row.position = position
        row.points = item.points
        rows.append(row)
    return rows


@router.post("/exams/{exam_id}/sync-questions", response_model=ExamOut)
def sync_exam_questions(exam_id: UUID, user: User = Depends(require_lecturer), db: Session = Depends(get_db)):
    exam = owned_exam(db, user, exam_id)
    _ensure_unlocked(exam)
    if exam.question_set_id is None:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, NO_QUESTION_SET)
    question_set = db.scalar(
        select(QuestionSet).where(QuestionSet.id == exam.question_set_id).options(*SET_OPTIONS)
    )
    if not question_set.items:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, EMPTY_QUESTION_SET)
    exam.questions = []
    db.flush()
    exam.questions = _copy_questions(db, question_set)
    exam.updated_at = func.now()
    db.commit()
    return _out(_reload(db, user, exam_id))


@router.get("/exams/{exam_id}/document")
def download_document(
    exam_id: UUID,
    version: DocumentVersion = DocumentVersion.QUESTIONS,
    format: DocumentFormat = DocumentFormat.PDF,
    user: User = Depends(require_lecturer),
    db: Session = Depends(get_db),
):
    exam = owned_exam(db, user, exam_id)
    key = version == DocumentVersion.KEY
    content = document.build_docx(exam, key)
    if format == DocumentFormat.PDF:
        with tempfile.TemporaryDirectory() as tmp:
            source, target = Path(tmp) / "exam.docx", Path(tmp) / "exam.pdf"
            source.write_bytes(content)
            try:
                pipeline.convert_to_pdf(source, target)
            except (OSError, subprocess.SubprocessError):
                raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, CONVERSION_FAILED)
            content = target.read_bytes()
    filename = document.document_filename(exam, key, format.value)
    return Response(
        content,
        media_type=MEDIA_TYPES[format],
        headers={"Content-Disposition": f"attachment; filename*=UTF-8''{quote(filename)}"},
    )
