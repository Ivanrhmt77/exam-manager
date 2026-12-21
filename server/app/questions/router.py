from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import delete, func, or_, select
from sqlalchemy.orm import Session, aliased, selectinload

from app.academic.models import Course, UserCourse
from app.database import get_db
from app.deps import assigned_to, require_course_access, require_lecturer
from app.materials.models import Material, MaterialSegment
from app.materials.schemas import BulkDeleteResult
from app.questions.models import (
    Difficulty,
    Question,
    QuestionOption,
    QuestionSource,
    QuestionType,
)
from app.questions.schemas import (
    OptionOut,
    QuestionBulkDelete,
    QuestionInput,
    QuestionMaterial,
    QuestionOut,
    QuestionPage,
    QuestionTopic,
)
from app.topics.models import Topic
from app.users.models import User

router = APIRouter(tags=["questions"])
Parent = aliased(Topic)

QUESTION_NOT_FOUND = "Question not found"
TOPIC_OUTSIDE_COURSE = "topic_id must reference one of your topics in this course"
MATERIAL_OUTSIDE_COURSE = "material_id must reference one of your materials in this course"


def _effective_topic():
    return func.coalesce(Topic.merged_into_topic_id, Topic.id)


def _like_pattern(text: str) -> str:
    escaped = text.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
    return f"%{escaped}%"


def _get_question(db: Session, user: User, question_id: UUID) -> Question:
    question = db.scalar(
        select(Question)
        .join(UserCourse, assigned_to(Question.course_id, user))
        .where(Question.id == question_id, Question.created_by_user_id == user.id)
        .options(selectinload(Question.options))
    )
    if question is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, QUESTION_NOT_FOUND)
    return question


def _check_refs(db: Session, user: User, course_id: UUID, payload: QuestionInput) -> None:
    if payload.topic_id is not None and not db.scalar(
        select(Topic.id).where(
            Topic.id == payload.topic_id,
            Topic.course_id == course_id,
            Topic.created_by_user_id == user.id,
            Topic.merged_into_topic_id.is_(None),
        )
    ):
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, TOPIC_OUTSIDE_COURSE)
    if payload.material_id is not None and not db.scalar(
        select(Material.id).where(
            Material.id == payload.material_id,
            Material.course_id == course_id,
            Material.uploaded_by_user_id == user.id,
        )
    ):
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, MATERIAL_OUTSIDE_COURSE)


def effective_topics(db: Session, topic_ids: set[UUID]) -> dict[UUID, tuple[UUID, str]]:
    if not topic_ids:
        return {}
    rows = db.execute(
        select(Topic.id, func.coalesce(Parent.id, Topic.id), func.coalesce(Parent.name, Topic.name))
        .outerjoin(Parent, Parent.id == Topic.merged_into_topic_id)
        .where(Topic.id.in_(topic_ids))
    ).all()
    return {topic_id: (effective_id, name) for topic_id, effective_id, name in rows}


def _serialize(db: Session, questions: list[Question]) -> list[QuestionOut]:
    topics = effective_topics(db, {q.topic_id for q in questions if q.topic_id})
    effective_ids = {effective_id for effective_id, _ in topics.values()}
    in_materials = set()
    if effective_ids:
        effective = _effective_topic()
        in_materials = set(
            db.scalars(
                select(effective)
                .select_from(MaterialSegment)
                .join(Topic, Topic.id == MaterialSegment.topic_id)
                .where(effective.in_(effective_ids))
                .distinct()
            ).all()
        )
    material_ids = {q.material_id for q in questions if q.material_id}
    titles = dict(
        db.execute(select(Material.id, Material.title).where(Material.id.in_(material_ids))).all()
        if material_ids
        else []
    )
    result = []
    for question in questions:
        topic = None
        if question.topic_id in topics:
            effective_id, name = topics[question.topic_id]
            topic = QuestionTopic(id=effective_id, name=name, in_materials=effective_id in in_materials)
        material = None
        if question.material_id in titles:
            material = QuestionMaterial(id=question.material_id, title=titles[question.material_id])
        result.append(
            QuestionOut(
                id=question.id,
                course_id=question.course_id,
                question_type=question.question_type,
                difficulty=question.difficulty,
                bloom_level=question.bloom_level,
                question_text=question.question_text,
                answer_key=question.answer_key,
                explanation=question.explanation,
                rubric=question.rubric,
                accepted_answers=question.accepted_answers or [],
                keywords=question.keywords or [],
                source=question.source,
                topic=topic,
                topic_name_snapshot=question.topic_name_snapshot,
                material=material,
                material_title_snapshot=question.material_title_snapshot,
                options=[OptionOut.model_validate(option) for option in question.options],
                created_at=question.created_at,
                updated_at=question.updated_at,
            )
        )
    return result


def _apply(db: Session, question: Question, payload: QuestionInput) -> None:
    question.question_type = payload.question_type
    question.difficulty = payload.difficulty
    question.bloom_level = payload.bloom_level
    question.question_text = payload.question_text
    question.answer_key = payload.answer_key
    question.explanation = payload.explanation
    question.rubric = payload.rubric
    question.accepted_answers = payload.accepted_answers or None
    question.keywords = [item.model_dump() for item in payload.keywords] or None
    current = effective_topics(db, {question.topic_id} if question.topic_id else set())
    same_topic = question.topic_id in current and current[question.topic_id][0] == payload.topic_id
    if not same_topic and payload.topic_id != question.topic_id:
        question.topic_id = payload.topic_id
        question.topic_name_snapshot = None
    if payload.material_id != question.material_id:
        question.material_id = payload.material_id
        question.material_title_snapshot = None
    if question.options:
        question.options.clear()
        db.flush()
    question.options = [
        QuestionOption(position=position, content=option.content, is_correct=option.is_correct)
        for position, option in enumerate(payload.options, 1)
    ]


@router.get("/courses/{course_id}/questions", response_model=QuestionPage)
def list_questions(
    topic_id: UUID | None = None,
    material_id: UUID | None = None,
    question_type: QuestionType | None = None,
    difficulty: Difficulty | None = None,
    source: QuestionSource | None = None,
    q: str | None = Query(default=None, max_length=200),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    course: Course = Depends(require_course_access),
    user: User = Depends(require_lecturer),
    db: Session = Depends(get_db),
):
    filters = [Question.course_id == course.id, Question.created_by_user_id == user.id]
    if topic_id is not None:
        filters.append(
            Question.topic_id.in_(
                select(Topic.id).where(or_(Topic.id == topic_id, Topic.merged_into_topic_id == topic_id))
            )
        )
    if material_id is not None:
        filters.append(Question.material_id == material_id)
    if question_type is not None:
        filters.append(Question.question_type == question_type)
    if difficulty is not None:
        filters.append(Question.difficulty == difficulty)
    if source is not None:
        filters.append(Question.source == source)
    if q and q.strip():
        filters.append(Question.question_text.ilike(_like_pattern(q.strip()), escape="\\"))
    total = db.scalar(select(func.count()).select_from(Question).where(*filters))
    questions = db.scalars(
        select(Question)
        .where(*filters)
        .options(selectinload(Question.options))
        .order_by(Question.created_at.desc(), Question.id.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
    ).all()
    return QuestionPage(items=_serialize(db, questions), total=total, page=page, page_size=page_size)


@router.post(
    "/courses/{course_id}/questions",
    response_model=QuestionOut,
    status_code=status.HTTP_201_CREATED,
)
def create_question(
    payload: QuestionInput,
    course: Course = Depends(require_course_access),
    user: User = Depends(require_lecturer),
    db: Session = Depends(get_db),
):
    _check_refs(db, user, course.id, payload)
    question = Question(course_id=course.id, created_by_user_id=user.id, source=QuestionSource.MANUAL)
    _apply(db, question, payload)
    db.add(question)
    db.commit()
    return _serialize(db, [_get_question(db, user, question.id)])[0]


@router.get("/questions/{question_id}", response_model=QuestionOut)
def get_question(
    question_id: UUID,
    user: User = Depends(require_lecturer),
    db: Session = Depends(get_db),
):
    return _serialize(db, [_get_question(db, user, question_id)])[0]


@router.put("/questions/{question_id}", response_model=QuestionOut)
def update_question(
    question_id: UUID,
    payload: QuestionInput,
    user: User = Depends(require_lecturer),
    db: Session = Depends(get_db),
):
    question = _get_question(db, user, question_id)
    _check_refs(db, user, question.course_id, payload)
    _apply(db, question, payload)
    db.commit()
    return _serialize(db, [_get_question(db, user, question_id)])[0]


@router.delete("/questions/{question_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_question(
    question_id: UUID,
    user: User = Depends(require_lecturer),
    db: Session = Depends(get_db),
):
    db.delete(_get_question(db, user, question_id))
    db.commit()


@router.post("/courses/{course_id}/questions/bulk-delete", response_model=BulkDeleteResult)
def bulk_delete_questions(
    payload: QuestionBulkDelete,
    course: Course = Depends(require_course_access),
    user: User = Depends(require_lecturer),
    db: Session = Depends(get_db),
):
    ids = set(payload.question_ids)
    owned = set(
        db.scalars(
            select(Question.id).where(
                Question.id.in_(ids),
                Question.course_id == course.id,
                Question.created_by_user_id == user.id,
            )
        ).all()
    )
    if owned != ids:
        raise HTTPException(status.HTTP_404_NOT_FOUND, QUESTION_NOT_FOUND)
    db.execute(delete(Question).where(Question.id.in_(ids)))
    db.commit()
    return BulkDeleteResult(deleted=len(ids))
