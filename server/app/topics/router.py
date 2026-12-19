from collections import defaultdict
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import delete, func, select, update
from sqlalchemy.orm import Session, aliased

from app.academic.models import Course, UserCourse
from app.database import commit_or_409, get_db
from app.deps import assigned_to, require_course_access, require_lecturer
from app.materials.models import Material, MaterialChunk, MaterialSegment
from app.materials.schemas import BulkDeleteResult, ChunkOut
from app.questions.models import Question
from app.topics.models import Topic
from app.topics.schemas import (
    MergedTopic,
    TopicBulkDelete,
    TopicDetail,
    TopicMaterial,
    TopicMaterialChunks,
    TopicMerge,
    TopicOut,
    TopicSplit,
    TopicUpdate,
)
from app.users.models import User

router = APIRouter(tags=["topics"])
Parent = aliased(Topic)

TOPIC_NOT_FOUND = "Topic not found"
TOPIC_EXISTS = "Topic name already exists"
MERGE_INTO_ITSELF = "Cannot merge a topic into itself"
TOPIC_OUTSIDE_COURSE = "topic_id must reference a topic in the same course"
NOT_MERGED_HERE = "merged_topic_id must reference a topic merged into this topic"


def _get_topic(db: Session, user: User, topic_id: UUID) -> Topic:
    topic = db.scalar(
        select(Topic)
        .join(UserCourse, assigned_to(Topic.course_id, user))
        .where(
            Topic.id == topic_id,
            Topic.created_by_user_id == user.id,
            Topic.merged_into_topic_id.is_(None),
        )
    )
    if topic is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, TOPIC_NOT_FOUND)
    return topic


def _effective_topic():
    return func.coalesce(Topic.merged_into_topic_id, Topic.id)


def _snapshot_names(db: Session, topic_ids: set[UUID]) -> None:
    db.execute(
        update(Question)
        .where(
            Question.topic_id == Topic.id,
            Parent.id == _effective_topic(),
            Parent.id.in_(topic_ids),
        )
        .values(topic_name_snapshot=Parent.name)
    )


def _topic_materials(db: Session, course_id: UUID, user: User):
    stats = (
        select(
            MaterialChunk.material_segment_id.label("segment_id"),
            func.count().label("chunk_count"),
            func.min(MaterialChunk.page_number).label("start_page"),
            func.max(MaterialChunk.page_number).label("end_page"),
        )
        .group_by(MaterialChunk.material_segment_id)
        .subquery()
    )
    first_position = func.min(MaterialSegment.position)
    effective = _effective_topic()
    return db.execute(
        select(
            effective,
            Material.id,
            Material.title,
            func.coalesce(func.sum(stats.c.chunk_count), 0),
            func.min(stats.c.start_page),
            func.max(stats.c.end_page),
        )
        .select_from(MaterialSegment)
        .join(Material, Material.id == MaterialSegment.material_id)
        .join(Topic, Topic.id == MaterialSegment.topic_id)
        .outerjoin(stats, stats.c.segment_id == MaterialSegment.id)
        .where(Material.course_id == course_id, Material.uploaded_by_user_id == user.id)
        .group_by(effective, Material.id, Material.title, Material.created_at)
        .order_by(Material.created_at, Material.id, first_position)
    ).all()


@router.get("/courses/{course_id}/topics", response_model=list[TopicDetail])
def list_topics(
    course: Course = Depends(require_course_access),
    user: User = Depends(require_lecturer),
    db: Session = Depends(get_db),
):
    topics = db.scalars(
        select(Topic).where(Topic.course_id == course.id, Topic.created_by_user_id == user.id)
    ).all()
    children = sorted(
        (t for t in topics if t.merged_into_topic_id is not None), key=lambda t: t.name.lower()
    )
    child_titles = defaultdict(list)
    for topic_id, title in db.execute(
        select(MaterialSegment.topic_id, Material.title)
        .join(Material, Material.id == MaterialSegment.material_id)
        .where(MaterialSegment.topic_id.in_([t.id for t in children]))
        .group_by(MaterialSegment.topic_id, Material.id, Material.title, Material.created_at)
        .order_by(Material.created_at, Material.id)
    ).all():
        child_titles[topic_id].append(title)
    merged = defaultdict(list)
    for child in children:
        merged[child.merged_into_topic_id].append(
            MergedTopic(id=child.id, name=child.name, material_titles=child_titles[child.id])
        )
    topics = [t for t in topics if t.merged_into_topic_id is None]
    rows = _topic_materials(db, course.id, user)
    by_topic, first = defaultdict(list), {}
    for index, (topic_id, material_id, title, chunks, start_page, end_page) in enumerate(rows):
        by_topic[topic_id].append(
            TopicMaterial(
                material_id=material_id,
                material_title=title,
                chunk_count=chunks,
                start_page=start_page,
                end_page=end_page,
            )
        )
        first.setdefault(topic_id, index)
    ordered = sorted(topics, key=lambda t: (first.get(t.id, len(rows)), t.name.lower()))
    effective = _effective_topic()
    question_counts = dict(
        db.execute(
            select(effective, func.count(Question.id))
            .select_from(Question)
            .join(Topic, Topic.id == Question.topic_id)
            .where(Question.course_id == course.id, Question.created_by_user_id == user.id)
            .group_by(effective)
        ).all()
    )
    return [
        TopicDetail(
            **TopicOut.model_validate(topic).model_dump(),
            material_count=len(by_topic[topic.id]),
            chunk_count=sum(m.chunk_count for m in by_topic[topic.id]),
            question_count=question_counts.get(topic.id, 0),
            materials=by_topic[topic.id],
            merged=merged[topic.id],
        )
        for topic in ordered
    ]


@router.get("/topics/{topic_id}/chunks", response_model=list[TopicMaterialChunks])
def topic_chunks(
    topic_id: UUID,
    user: User = Depends(require_lecturer),
    db: Session = Depends(get_db),
):
    topic = _get_topic(db, user, topic_id)
    rows = db.execute(
        select(Material.id, Material.title, MaterialChunk)
        .join(MaterialSegment, MaterialSegment.material_id == Material.id)
        .join(MaterialChunk, MaterialChunk.material_segment_id == MaterialSegment.id)
        .join(Topic, Topic.id == MaterialSegment.topic_id)
        .where(_effective_topic() == topic.id, Material.uploaded_by_user_id == user.id)
        .order_by(Material.created_at, Material.id, MaterialSegment.position, MaterialChunk.position)
    ).all()
    grouped: dict[UUID, TopicMaterialChunks] = {}
    for material_id, title, chunk in rows:
        entry = grouped.setdefault(
            material_id, TopicMaterialChunks(material_id=material_id, material_title=title, chunks=[])
        )
        entry.chunks.append(ChunkOut.model_validate(chunk))
    return list(grouped.values())


@router.patch("/topics/{topic_id}", response_model=TopicOut)
def update_topic(
    topic_id: UUID,
    payload: TopicUpdate,
    user: User = Depends(require_lecturer),
    db: Session = Depends(get_db),
):
    topic = _get_topic(db, user, topic_id)
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(topic, field, value)
    commit_or_409(db, TOPIC_EXISTS)
    db.refresh(topic)
    return topic


@router.delete("/topics/{topic_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_topic(
    topic_id: UUID,
    user: User = Depends(require_lecturer),
    db: Session = Depends(get_db),
):
    topic = _get_topic(db, user, topic_id)
    _snapshot_names(db, {topic.id})
    db.delete(topic)
    db.commit()


@router.post("/courses/{course_id}/topics/bulk-delete", response_model=BulkDeleteResult)
def bulk_delete_topics(
    payload: TopicBulkDelete,
    course: Course = Depends(require_course_access),
    user: User = Depends(require_lecturer),
    db: Session = Depends(get_db),
):
    ids = set(payload.topic_ids)
    owned = set(
        db.scalars(
            select(Topic.id).where(
                Topic.id.in_(ids),
                Topic.course_id == course.id,
                Topic.created_by_user_id == user.id,
                Topic.merged_into_topic_id.is_(None),
            )
        ).all()
    )
    if owned != ids:
        raise HTTPException(status.HTTP_404_NOT_FOUND, TOPIC_NOT_FOUND)
    _snapshot_names(db, ids)
    db.execute(delete(Topic).where(Topic.id.in_(ids)))
    db.commit()
    return BulkDeleteResult(deleted=len(ids))


@router.post("/topics/{topic_id}/merge", status_code=status.HTTP_204_NO_CONTENT)
def merge_topic(
    topic_id: UUID,
    payload: TopicMerge,
    user: User = Depends(require_lecturer),
    db: Session = Depends(get_db),
):
    if payload.target_topic_id == topic_id:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, MERGE_INTO_ITSELF)
    source = _get_topic(db, user, topic_id)
    target = _get_topic(db, user, payload.target_topic_id)
    if target.course_id != source.course_id:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, TOPIC_OUTSIDE_COURSE)
    db.execute(
        update(Topic)
        .where(Topic.merged_into_topic_id == source.id)
        .values(merged_into_topic_id=target.id, updated_at=func.now())
    )
    source.merged_into_topic_id = target.id
    db.flush()
    if payload.name is not None:
        target.name = payload.name
    commit_or_409(db, TOPIC_EXISTS)


@router.post("/topics/{topic_id}/split", response_model=TopicOut)
def split_topic(
    topic_id: UUID,
    payload: TopicSplit,
    user: User = Depends(require_lecturer),
    db: Session = Depends(get_db),
):
    parent = _get_topic(db, user, topic_id)
    child = db.scalar(
        select(Topic).where(
            Topic.id == payload.merged_topic_id, Topic.merged_into_topic_id == parent.id
        )
    )
    if child is None:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, NOT_MERGED_HERE)
    child.merged_into_topic_id = None
    child.name = payload.name
    commit_or_409(db, TOPIC_EXISTS)
    db.refresh(child)
    return child
