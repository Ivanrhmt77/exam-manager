from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app import limits
from app.materials.schemas import ChunkOut
from app.validators import blank_to_none, non_blank, required_text


class TopicUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=255)
    description: str | None = Field(default=None, max_length=limits.DESCRIPTION)

    _name = field_validator("name")(required_text)
    _description = field_validator("description")(blank_to_none)


class TopicMerge(BaseModel):
    target_topic_id: UUID
    name: str | None = Field(default=None, min_length=1, max_length=255)

    _name = field_validator("name")(non_blank)


class TopicSplit(BaseModel):
    merged_topic_id: UUID
    name: str = Field(min_length=1, max_length=255)

    _name = field_validator("name")(non_blank)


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
    question_count: int
    materials: list[TopicMaterial]
    merged: list[MergedTopic]


class TopicMaterialChunks(BaseModel):
    material_id: UUID
    material_title: str
    chunks: list[ChunkOut]
