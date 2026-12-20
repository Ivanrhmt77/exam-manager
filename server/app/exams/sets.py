from decimal import Decimal
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from app.academic.models import Course, UserCourse
from app.database import get_db
from app.deps import assigned_to, require_course_access, require_lecturer
from app.exams import assembly
from app.exams.models import Exam, QuestionSet, QuestionSetItem
from app.exams.schemas import (
    AssembleRequest,
    AssembleResult,
    QuestionSetInput,
    QuestionSetItemOut,
    QuestionSetItemsUpdate,
    QuestionSetOut,
    QuestionSetSummary,
)
from app.questions.models import Question
from app.questions.router import effective_topics
from app.users.models import User

router = APIRouter(tags=["question-sets"])

QUESTION_SET_NOT_FOUND = "Question set not found"
QUESTION_OUTSIDE_COURSE = "question_id must reference one of your questions in this course"
DUPLICATE_QUESTION = "Each question can appear only once in a question set"
NOT_ENOUGH_QUESTIONS = "Not enough questions in the bank for the distribution"
SET_OPTIONS = (
    selectinload(QuestionSet.items).selectinload(QuestionSetItem.question).selectinload(Question.options),
)


def get_question_set(db: Session, user: User, set_id: UUID) -> QuestionSet:
    question_set = db.scalar(
        select(QuestionSet)
        .join(UserCourse, assigned_to(QuestionSet.course_id, user))
        .where(QuestionSet.id == set_id, QuestionSet.created_by_user_id == user.id)
        .options(*SET_OPTIONS)
    )
    if question_set is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, QUESTION_SET_NOT_FOUND)
    return question_set


def topic_names(db: Session, questions: list[Question]) -> dict[UUID, str | None]:
    topics = effective_topics(db, {q.topic_id for q in questions if q.topic_id})
    return {
        q.id: topics[q.topic_id][1] if q.topic_id in topics else q.topic_name_snapshot for q in questions
    }


def _exam_counts(db: Session, set_ids: list[UUID]) -> dict[UUID, int]:
    rows = db.execute(
        select(Exam.question_set_id, func.count())
        .where(Exam.question_set_id.in_(set_ids))
        .group_by(Exam.question_set_id)
    ).all()
    return dict(rows)


def _summary_fields(question_set: QuestionSet, exam_count: int) -> dict:
    return {
        "id": question_set.id,
        "title": question_set.title,
        "description": question_set.description,
        "question_count": len(question_set.items),
        "total_points": sum((Decimal(item.points) for item in question_set.items), Decimal(0)),
        "exam_count": exam_count,
        "created_at": question_set.created_at,
        "updated_at": question_set.updated_at,
    }


def _out(db: Session, question_set: QuestionSet) -> QuestionSetOut:
    names = topic_names(db, [item.question for item in question_set.items])
    return QuestionSetOut(
        **_summary_fields(question_set, _exam_counts(db, [question_set.id]).get(question_set.id, 0)),
        assembly_rules=question_set.assembly_rules,
        items=[
            QuestionSetItemOut(
                question_id=item.question_id,
                position=item.position,
                points=item.points,
                question_type=item.question.question_type,
                difficulty=item.question.difficulty,
                topic_name=names[item.question_id],
                question_text=item.question.question_text,
            )
            for item in question_set.items
        ],
    )


def _reload(db: Session, user: User, set_id: UUID) -> QuestionSetOut:
    db.expire_all()
    return _out(db, get_question_set(db, user, set_id))


@router.get("/courses/{course_id}/question-sets", response_model=list[QuestionSetSummary])
def list_question_sets(
    course: Course = Depends(require_course_access),
    user: User = Depends(require_lecturer),
    db: Session = Depends(get_db),
):
    sets = db.scalars(
        select(QuestionSet)
        .where(QuestionSet.course_id == course.id, QuestionSet.created_by_user_id == user.id)
        .options(selectinload(QuestionSet.items))
        .order_by(QuestionSet.updated_at.desc(), QuestionSet.id.desc())
    ).all()
    counts = _exam_counts(db, [s.id for s in sets])
    return [QuestionSetSummary(**_summary_fields(s, counts.get(s.id, 0))) for s in sets]


@router.post(
    "/courses/{course_id}/question-sets", response_model=QuestionSetOut, status_code=status.HTTP_201_CREATED
)
def create_question_set(
    payload: QuestionSetInput,
    course: Course = Depends(require_course_access),
    user: User = Depends(require_lecturer),
    db: Session = Depends(get_db),
):
    question_set = QuestionSet(course_id=course.id, created_by_user_id=user.id, **payload.model_dump())
    db.add(question_set)
    db.commit()
    return _reload(db, user, question_set.id)


@router.get("/question-sets/{set_id}", response_model=QuestionSetOut)
def get_question_set_detail(set_id: UUID, user: User = Depends(require_lecturer), db: Session = Depends(get_db)):
    return _out(db, get_question_set(db, user, set_id))


@router.put("/question-sets/{set_id}", response_model=QuestionSetOut)
def update_question_set(
    set_id: UUID,
    payload: QuestionSetInput,
    user: User = Depends(require_lecturer),
    db: Session = Depends(get_db),
):
    question_set = get_question_set(db, user, set_id)
    for field, value in payload.model_dump().items():
        setattr(question_set, field, value)
    db.commit()
    return _reload(db, user, set_id)


@router.delete("/question-sets/{set_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_question_set(set_id: UUID, user: User = Depends(require_lecturer), db: Session = Depends(get_db)):
    db.delete(get_question_set(db, user, set_id))
    db.commit()


@router.put("/question-sets/{set_id}/items", response_model=QuestionSetOut)
def update_question_set_items(
    set_id: UUID,
    payload: QuestionSetItemsUpdate,
    user: User = Depends(require_lecturer),
    db: Session = Depends(get_db),
):
    question_set = get_question_set(db, user, set_id)
    ids = [item.question_id for item in payload.items]
    if len(set(ids)) != len(ids):
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, DUPLICATE_QUESTION)
    found = set(
        db.scalars(
            select(Question.id).where(
                Question.id.in_(ids),
                Question.course_id == question_set.course_id,
                Question.created_by_user_id == user.id,
            )
        ).all()
    )
    if len(found) != len(ids):
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, QUESTION_OUTSIDE_COURSE)
    question_set.items = []
    db.flush()
    question_set.items = [
        QuestionSetItem(question_id=item.question_id, position=position, points=item.points)
        for position, item in enumerate(payload.items, 1)
    ]
    question_set.updated_at = func.now()
    db.commit()
    return _reload(db, user, set_id)


@router.post("/question-sets/{set_id}/assemble", response_model=AssembleResult)
def assemble_question_set(
    set_id: UUID,
    payload: AssembleRequest,
    user: User = Depends(require_lecturer),
    db: Session = Depends(get_db),
):
    question_set = get_question_set(db, user, set_id)
    available = assembly.availability(db, question_set, payload.rules)
    if payload.dry_run:
        return AssembleResult(available=available)
    try:
        items = assembly.assemble(db, question_set, payload.rules)
    except assembly.NotEnoughQuestions:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, NOT_ENOUGH_QUESTIONS)
    question_set.assembly_rules = [rule.model_dump(mode="json") for rule in payload.rules]
    db.commit()
    return AssembleResult(available=available, items=items)
