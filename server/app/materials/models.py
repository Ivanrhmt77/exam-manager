import enum
import uuid

from sqlalchemy import (
    BigInteger,
    CheckConstraint,
    Column,
    DateTime,
    ForeignKey,
    Index,
    String,
    Text,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import UUID

from app.database import Base, enum_check, str_enum


class MaterialStatus(str, enum.Enum):
    PENDING = "pending"
    EXTRACTING = "extracting"
    READY = "ready"
    FAILED = "failed"


class FileType(str, enum.Enum):
    PDF = "pdf"
    DOCX = "docx"
    PPTX = "pptx"
    TXT = "txt"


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
    error_message = Column(Text, nullable=True)
    processed_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    updated_at = Column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False
    )

    __table_args__ = (
        Index("ix_materials_course_owner_created", "course_id", "uploaded_by_user_id", "created_at"),
        Index("ix_materials_uploaded_by_user_id", "uploaded_by_user_id"),
        Index("ix_materials_status", "status"),
        enum_check("status", MaterialStatus, "ck_materials_status"),
        enum_check("file_type", FileType, "ck_materials_file_type"),
        CheckConstraint("file_size_bytes > 0", name="ck_materials_file_size_bytes"),
    )
