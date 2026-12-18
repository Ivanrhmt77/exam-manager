import enum
import uuid

from sqlalchemy import (
    BigInteger,
    CheckConstraint,
    Column,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    UniqueConstraint,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB, UUID

from app.database import Base, enum_check, str_enum


class MaterialStatus(str, enum.Enum):
    PENDING = "pending"
    EXTRACTING = "extracting"
    SEGMENTING = "segmenting"
    CHUNKING = "chunking"
    READY = "ready"
    FAILED = "failed"


class FileType(str, enum.Enum):
    PDF = "pdf"
    DOCX = "docx"
    PPTX = "pptx"
    TXT = "txt"


class SegmentationMode(str, enum.Enum):
    NUMBERING = "numbering"
    OVERVIEW = "overview"
    FULL_LLM = "full_llm"
    MANUAL = "manual"


def _timestamps():
    return (
        Column("created_at", DateTime(timezone=True), server_default=func.now(), nullable=False),
        Column(
            "updated_at",
            DateTime(timezone=True),
            server_default=func.now(),
            onupdate=func.now(),
            nullable=False,
        ),
    )


class Material(Base):
    __tablename__ = "materials"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    course_id = Column(
        UUID(as_uuid=True), ForeignKey("courses.id", ondelete="RESTRICT"), nullable=False
    )
    uploaded_by_user_id = Column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="RESTRICT"), nullable=False
    )
    title = Column(String(255), nullable=False)
    description = Column(Text, nullable=True)
    original_filename = Column(String(255), nullable=False)
    file_type = Column(str_enum(FileType, 10), nullable=False)
    file_size_bytes = Column(BigInteger, nullable=False)
    status = Column(
        str_enum(MaterialStatus, 20),
        nullable=False,
        default=MaterialStatus.PENDING,
        server_default=text("'pending'"),
    )
    segmentation_mode = Column(str_enum(SegmentationMode, 20), nullable=True)
    manual_topics = Column(JSONB, nullable=True)
    error_message = Column(Text, nullable=True)
    warning = Column(Text, nullable=True)
    processed_at = Column(DateTime(timezone=True), nullable=True)
    created_at, updated_at = _timestamps()

    __table_args__ = (
        Index("ix_materials_course_owner_created", "course_id", "uploaded_by_user_id", "created_at"),
        Index("ix_materials_uploaded_by_user_id", "uploaded_by_user_id"),
        Index("ix_materials_status", "status"),
        enum_check("status", MaterialStatus, "ck_materials_status"),
        enum_check("file_type", FileType, "ck_materials_file_type"),
        enum_check("segmentation_mode", SegmentationMode, "ck_materials_segmentation_mode"),
        CheckConstraint("file_size_bytes > 0", name="ck_materials_file_size_bytes"),
    )


class MaterialSegment(Base):
    __tablename__ = "material_segments"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    material_id = Column(
        UUID(as_uuid=True), ForeignKey("materials.id", ondelete="CASCADE"), nullable=False
    )
    topic_id = Column(
        UUID(as_uuid=True), ForeignKey("topics.id", ondelete="CASCADE"), nullable=False
    )
    position = Column(Integer, nullable=False)
    start_element_index = Column(Integer, nullable=False)
    end_element_index = Column(Integer, nullable=False)
    created_at, updated_at = _timestamps()

    __table_args__ = (
        UniqueConstraint("material_id", "position", name="uq_material_segments_material_position"),
        Index("ix_material_segments_topic_id", "topic_id"),
        CheckConstraint("position >= 1", name="ck_material_segments_position"),
        CheckConstraint(
            "end_element_index >= start_element_index", name="ck_material_segments_range"
        ),
    )


class MaterialChunk(Base):
    __tablename__ = "material_chunks"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    material_segment_id = Column(
        UUID(as_uuid=True),
        ForeignKey("material_segments.id", ondelete="CASCADE"),
        nullable=False,
    )
    position = Column(Integer, nullable=False)
    content = Column(Text, nullable=False)
    token_count = Column(Integer, nullable=False)
    page_number = Column(Integer, nullable=True)
    used_count = Column(Integer, nullable=False, default=0, server_default=text("0"))
    last_used_at = Column(DateTime(timezone=True), nullable=True)
    created_at, updated_at = _timestamps()

    __table_args__ = (
        UniqueConstraint(
            "material_segment_id", "position", name="uq_material_chunks_segment_position"
        ),
        CheckConstraint("position >= 1", name="ck_material_chunks_position"),
        CheckConstraint("token_count > 0", name="ck_material_chunks_token_count"),
        CheckConstraint("used_count >= 0", name="ck_material_chunks_used_count"),
    )
