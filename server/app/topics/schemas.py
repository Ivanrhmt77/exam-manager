from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.materials.schemas import ChunkOut
from app.users.schemas import reject_null


def _clean_name(value: str) -> str:
    value = value.strip()
    if not value:
        raise ValueError("must not be blank")
    return value


def _clean_description(value: str | None) -> str | None:
    if value is None:
        return None
    return value.strip() or None


class TopicUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=255)
    description: str | None = None

    _name = field_validator("name")(lambda value: _clean_name(reject_null(value)))
    _description = field_validator("description")(_clean_description)


class TopicMerge(BaseModel):
    target_topic_id: UUID
    name: str | None = Field(default=None, min_length=1, max_length=255)

    _name = field_validator("name")(lambda value: None if value is None else _clean_name(value))


class TopicSplit(BaseModel):
    merged_topic_id: UUID
    name: str = Field(min_length=1, max_length=255)

    _name = field_validator("name")(_clean_name)


class TopicBulkDelete(BaseModel):
    topic_ids: list[UUID] = Field(min_length=1, max_length=500)


class TopicOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    course_id: UUID
    name: str
    description: str | None = None
    created_at: datetime
    updated_at: datetime


class TopicMaterial(BaseModel):
    material_id: UUID
    material_title: str
    chunk_count: int
    start_page: int | None = None
    end_page: int | None = None


class MergedTopic(BaseModel):
    id: UUID
    name: str
    material_titles: list[str]


class TopicDetail(TopicOut):
    material_count: int
    chunk_count: int
    materials: list[TopicMaterial]
    merged: list[MergedTopic]


class TopicMaterialChunks(BaseModel):
    material_id: UUID
    material_title: str
    chunks: list[ChunkOut]
