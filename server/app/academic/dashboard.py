from datetime import datetime
from uuid import UUID

from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy import and_, case, func, select
from sqlalchemy.orm import Session

from app.academic.models import Class, ClassStudent, Course, UserCourse
from app.academic.period import current_period
from app.database import get_db
from app.deps import require_course_access, require_lecturer
from app.exams.models import AnswerStatus, Exam, ExamAnswer, ExamAttempt, ExamStatus, QuestionSet
from app.generation.models import GeneratedQuestion, GenerationStatus, QuestionGeneration, ReviewStatus
from app.materials.models import Material, MaterialStatus
from app.questions.models import Difficulty, Question, QuestionSource, QuestionType
from app.topics.models import Topic
from app.users.models import User

router = APIRouter(prefix="/me", tags=["me"])

REVIEW_LIMIT = 5
PROCESSING = [MaterialStatus.PENDING, MaterialStatus.EXTRACTING, MaterialStatus.SEGMENTING, MaterialStatus.CHUNKING]
WAITING = [AnswerStatus.NEEDS_REVIEW, AnswerStatus.FAILED]


class MaterialCounts(BaseModel):
    total: int
    ready: int
    processing: int
    failed: int


class QuestionCounts(BaseModel):
    total: int
    ai: int
    by_type: dict[QuestionType, int]
    by_difficulty: dict[Difficulty, int]


class GenerationCounts(BaseModel):
    running: int
    to_review: int
    pending_candidates: int


class ExamCounts(BaseModel):
    draft: int
    scheduled: int
    ongoing: int
    finished: int


class ReviewCourse(BaseModel):
    id: UUID
    code: str
    name: str


class GenerationToReview(BaseModel):
    id: UUID
    course: ReviewCourse
    material_title: str | None
    created_at: datetime
    pending: int


class ExamToReview(BaseModel):
    id: UUID
    course: ReviewCourse
    title: str
    pending: int


class LecturerSummary(BaseModel):
    courses: int
    active_classes: int
    active_students: int
    materials: MaterialCounts
    topics: int
    questions: QuestionCounts
    generations: GenerationCounts
    question_sets: int
    exams: ExamCounts
    answers_to_review: int
    review_generations: list[GenerationToReview]
    review_exams: list[ExamToReview]


def _course_ids(db: Session, user: User, course_id: UUID | None) -> list[UUID]:
    if course_id is not None:
        return [course_id]
    return list(db.scalars(select(UserCourse.course_id).where(UserCourse.user_id == user.id)))


def _summary(db: Session, user: User, course_id: UUID | None) -> dict:
    ids = _course_ids(db, user, course_id)
    academic_year, term = current_period(db)

    def count(query) -> int:
        return db.scalar(query) or 0

    active_class = and_(
        UserCourse.user_id == user.id,
        UserCourse.course_id.in_(ids),
        Class.academic_year == academic_year,
        Class.term == term,
    )
    active_classes = count(
        select(func.count(Class.id)).join(UserCourse, Class.user_course_id == UserCourse.id).where(active_class)
    )
    active_students = count(
        select(func.count(func.distinct(ClassStudent.user_id)))
        .join(Class, ClassStudent.class_id == Class.id)
        .join(UserCourse, Class.user_course_id == UserCourse.id)
        .where(active_class)
    )

    material_rows = dict(
        db.execute(
            select(Material.status, func.count(Material.id))
            .where(Material.uploaded_by_user_id == user.id, Material.course_id.in_(ids))
            .group_by(Material.status)
        ).all()
    )

    topics = count(
        select(func.count(Topic.id)).where(
            Topic.created_by_user_id == user.id, Topic.course_id.in_(ids), Topic.merged_into_topic_id.is_(None)
        )
    )

    own_questions = and_(Question.created_by_user_id == user.id, Question.course_id.in_(ids))
    by_type = dict(
        db.execute(
            select(Question.question_type, func.count(Question.id)).where(own_questions).group_by(Question.question_type)
        ).all()
    )
    by_difficulty = dict(
        db.execute(
            select(Question.difficulty, func.count(Question.id)).where(own_questions).group_by(Question.difficulty)
        ).all()
    )
    ai_questions = count(
        select(func.count(Question.id)).where(own_questions, Question.source == QuestionSource.AI)
    )

    own_generations = and_(
        QuestionGeneration.requested_by_user_id == user.id, QuestionGeneration.course_id.in_(ids)
    )
    running = count(
        select(func.count(QuestionGeneration.id)).where(
            own_generations,
            QuestionGeneration.status.in_([GenerationStatus.PENDING, GenerationStatus.PROCESSING]),
        )
    )
    pending_rows = db.execute(
        select(QuestionGeneration, func.count(GeneratedQuestion.id))
        .join(GeneratedQuestion, GeneratedQuestion.question_generation_id == QuestionGeneration.id)
        .where(
            own_generations,
            QuestionGeneration.status == GenerationStatus.COMPLETED,
            GeneratedQuestion.review_status == ReviewStatus.PENDING,
        )
        .group_by(QuestionGeneration.id)
        .order_by(QuestionGeneration.created_at.desc())
    ).all()

    question_sets = count(
        select(func.count(QuestionSet.id)).where(
            QuestionSet.created_by_user_id == user.id, QuestionSet.course_id.in_(ids)
        )
    )

    own_exams = and_(Exam.created_by_user_id == user.id, Exam.course_id.in_(ids))
    now = func.now()
    phase = case(
        (
            (Exam.status != ExamStatus.PUBLISHED) | Exam.starts_at.is_(None) | Exam.ends_at.is_(None),
            "draft",
        ),
        (Exam.starts_at > now, "scheduled"),
        (Exam.ends_at > now, "ongoing"),
        else_="finished",
    )
    exam_rows = dict(db.execute(select(phase, func.count(Exam.id)).where(own_exams).group_by(phase)).all())

    waiting_rows = db.execute(
        select(Exam, func.count(ExamAnswer.id))
        .join(ExamAttempt, ExamAttempt.exam_id == Exam.id)
        .join(ExamAnswer, ExamAnswer.attempt_id == ExamAttempt.id)
        .where(own_exams, ExamAttempt.submitted_at.is_not(None), ExamAnswer.status.in_(WAITING))
        .group_by(Exam.id)
        .order_by(func.count(ExamAnswer.id).desc())
    ).all()

    courses = {
        course.id: course
        for course in db.scalars(
            select(Course).where(
                Course.id.in_(
                    {generation.course_id for generation, _ in pending_rows[:REVIEW_LIMIT]}
                    | {exam.course_id for exam, _ in waiting_rows[:REVIEW_LIMIT]}
                )
            )
        )
    }
    material_ids = {generation.params.get("material_id") for generation, _ in pending_rows[:REVIEW_LIMIT]} - {None}
    titles = {
        str(material_id): title
        for material_id, title in db.execute(
            select(Material.id, Material.title).where(Material.id.in_([UUID(value) for value in material_ids]))
        ).all()
    }

    def course_of(course_id: UUID) -> dict:
        course = courses[course_id]
        return {"id": course.id, "code": course.code, "name": course.name}

    return {
        "courses": len(ids),
        "active_classes": active_classes,
        "active_students": active_students,
        "materials": {
            "total": sum(material_rows.values()),
            "ready": material_rows.get(MaterialStatus.READY, 0),
            "processing": sum(material_rows.get(status, 0) for status in PROCESSING),
            "failed": material_rows.get(MaterialStatus.FAILED, 0),
        },
        "topics": topics,
        "questions": {
            "total": sum(by_type.values()),
            "ai": ai_questions,
            "by_type": {kind: by_type.get(kind, 0) for kind in QuestionType},
            "by_difficulty": {level: by_difficulty.get(level, 0) for level in Difficulty},
        },
        "generations": {
            "running": running,
            "to_review": len(pending_rows),
            "pending_candidates": sum(pending for _, pending in pending_rows),
        },
        "question_sets": question_sets,
        "exams": {key: exam_rows.get(key, 0) for key in ("draft", "scheduled", "ongoing", "finished")},
        "answers_to_review": sum(pending for _, pending in waiting_rows),
        "review_generations": [
            {
                "id": generation.id,
                "course": course_of(generation.course_id),
                "material_title": titles.get(generation.params.get("material_id")),
                "created_at": generation.created_at,
                "pending": pending,
            }
            for generation, pending in pending_rows[:REVIEW_LIMIT]
        ],
        "review_exams": [
            {"id": exam.id, "course": course_of(exam.course_id), "title": exam.title, "pending": pending}
            for exam, pending in waiting_rows[:REVIEW_LIMIT]
        ],
    }


@router.get("/summary", response_model=LecturerSummary)
def lecturer_summary(user: User = Depends(require_lecturer), db: Session = Depends(get_db)):
    return _summary(db, user, None)


@router.get("/courses/{course_id}/summary", response_model=LecturerSummary)
def course_summary(
    course: Course = Depends(require_course_access),
    user: User = Depends(require_lecturer),
    db: Session = Depends(get_db),
):
    return _summary(db, user, course.id)
