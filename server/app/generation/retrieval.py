from uuid import UUID

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.materials.models import MaterialChunk, MaterialSegment
from app.topics.models import Topic

K = 5


def effective_topic():
    return func.coalesce(Topic.merged_into_topic_id, Topic.id)


def _chunks():
    return (
        select(MaterialChunk.id, MaterialChunk.content, MaterialChunk.page_number)
        .join(MaterialSegment, MaterialSegment.id == MaterialChunk.material_segment_id)
        .join(Topic, Topic.id == MaterialSegment.topic_id)
    )


def has_chunks(db: Session, topic_id: UUID) -> bool:
    return db.execute(_chunks().where(effective_topic() == topic_id).limit(1)).first() is not None


def select_chunks(db: Session, topic_id: UUID, used: set[UUID]) -> list[dict]:
    order = [
        MaterialChunk.used_count.asc(),
        MaterialChunk.last_used_at.asc().nulls_first(),
        func.random(),
    ]
    if used:
        order.insert(0, MaterialChunk.id.in_(used))
    rows = db.execute(_chunks().where(effective_topic() == topic_id).order_by(*order).limit(K)).all()
    return [{"chunk_id": row.id, "content": row.content, "page": row.page_number} for row in rows]
