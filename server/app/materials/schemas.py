from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.materials.models import FileType, MaterialStatus, SegmentationMode

TOPIC_NAME_MAX = 255


def clean_topic_names(names: list[str]) -> list[str]:
    cleaned = [name.strip() for name in names]
    if not cleaned:
        raise ValueError("At least one topic name is required")
    if any(not name for name in cleaned):
        raise ValueError("Topic names must not be blank")
    if any(len(name) > TOPIC_NAME_MAX for name in cleaned):
        raise ValueError("Topic name is too long")
    if len({name.lower() for name in cleaned}) != len(cleaned):
        raise ValueError("Topic names must be unique")
    return cleaned


class MaterialOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    course_id: UUID
    title: str
    description: str | None = None
    original_filename: str
    file_type: FileType
    file_size_bytes: int
    status: MaterialStatus
    segmentation_mode: SegmentationMode | None = None
    manual_topics: list[str] | None = None
    error_message: str | None = None
    warning: str | None = None
    processed_at: datetime | None = None
    created_at: datetime
    updated_at: datetime


class MaterialUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=255)
    description: str | None = None

    @field_validator("title")
    @classmethod
    def clean_title(cls, value: str | None) -> str:
        if value is None:
            raise ValueError("must not be null")
        value = value.strip()
        if not value:
            raise ValueError("must not be blank")
        return value

    @field_validator("description")
    @classmethod
    def blank_description(cls, value: str | None) -> str | None:
        if value is None:
            return None
        return value.strip() or None


class ReprocessRequest(BaseModel):
    manual_topics: list[str] | None = None


class TopicRef(BaseModel):
    id: UUID
    name: str


class MaterialBulkDelete(BaseModel):
    material_ids: list[UUID] = Field(min_length=1, max_length=500)


class BulkDeleteResult(BaseModel):
    deleted: int


class ChunkOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    position: int
    content: str
    token_count: int
    page_number: int | None = None


class MaterialSegmentOut(BaseModel):
    id: UUID
    position: int
    topic: TopicRef
    start_page: int | None = None
    end_page: int | None = None
    chunks: list[ChunkOut]
