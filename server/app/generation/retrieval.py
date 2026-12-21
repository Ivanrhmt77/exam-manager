from datetime import datetime
from uuid import UUID

from sqlalchemy import func, select, update
from sqlalchemy.orm import Session

from app.materials.models import MaterialChunk, MaterialSegment
from app.topics.models import Topic

K = 5


def effective_topic():
    return func.coalesce(Topic.merged_into_topic_id, Topic.id)


def _chunks(material_id: UUID, topic_ids: list[UUID]):
    query = (
        select(MaterialChunk.id, MaterialChunk.content, MaterialChunk.page_number, effective_topic().label("topic_id"))
        .join(MaterialSegment, MaterialSegment.id == MaterialChunk.material_segment_id)
        .join(Topic, Topic.id == MaterialSegment.topic_id)
        .where(MaterialSegment.material_id == material_id)
    )
    if topic_ids:
        query = query.where(effective_topic().in_(topic_ids))
    return query


def material_topics(db: Session, material_id: UUID) -> set[UUID]:
    return set(db.scalars(_chunks(material_id, []).with_only_columns(effective_topic()).distinct()).all())


def has_chunks(db: Session, material_id: UUID, topic_ids: list[UUID]) -> bool:
    return db.execute(_chunks(material_id, topic_ids).limit(1)).first() is not None


def select_chunks(db: Session, material_id: UUID, topic_ids: list[UUID], used: set[UUID]) -> list[dict]:
    order = [MaterialChunk.last_sampled_at.asc().nulls_first(), func.random()]
    if used:
        order.insert(0, MaterialChunk.id.in_(used))
    rows = db.execute(_chunks(material_id, topic_ids).order_by(*order).limit(K)).all()
    return [
        {"chunk_id": row.id, "content": row.content, "page": row.page_number, "topic_id": row.topic_id}
        for row in rows
    ]


def mark_sampled(db: Session, chunk_ids: list[UUID], when: datetime) -> None:
    db.execute(update(MaterialChunk).where(MaterialChunk.id.in_(chunk_ids)).values(last_sampled_at=when))
