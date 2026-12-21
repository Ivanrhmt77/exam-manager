import enum
import uuid

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Column,
    DateTime,
    ForeignKey,
    Index,
    SmallInteger,
    String,
    Text,
    UniqueConstraint,
    false,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import relationship

from app.database import Base, enum_check, str_enum, timestamps
from app.questions.models import BloomLevel, Difficulty, QuestionType


class GenerationStatus(str, enum.Enum):
    PENDING = "pending"
    PROCESSING = "processing"
    COMPLETED = "completed"
    FAILED = "failed"


class ReviewStatus(str, enum.Enum):
    PENDING = "pending"
    ACCEPTED = "accepted"
    REJECTED = "rejected"


class QuestionGeneration(Base):
    __tablename__ = "question_generations"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    course_id = Column(
        UUID(as_uuid=True), ForeignKey("courses.id", ondelete="CASCADE"), nullable=False
    )
    requested_by_user_id = Column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="RESTRICT"), nullable=False
    )
    question_type = Column(str_enum(QuestionType, 20), nullable=False)
    difficulty = Column(str_enum(Difficulty, 10), nullable=False)
    bloom_level = Column(str_enum(BloomLevel, 20), nullable=True)
    question_count = Column(SmallInteger, nullable=False)
    params = Column(JSONB, nullable=False)
    context = Column(JSONB, nullable=True)
    status = Column(
        str_enum(GenerationStatus, 20),
        nullable=False,
        default=GenerationStatus.PENDING,
        server_default=text("'pending'"),
    )
    llm_provider = Column(String(50), nullable=True)
    llm_model = Column(String(100), nullable=True)
    prompt_version = Column(String(50), nullable=True)
    raw_output = Column(Text, nullable=True)
    error_message = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    started_at = Column(DateTime(timezone=True), nullable=True)
    completed_at = Column(DateTime(timezone=True), nullable=True)

    candidates = relationship(
        "GeneratedQuestion", order_by="GeneratedQuestion.position", passive_deletes=True
    )

    __table_args__ = (
        Index(
            "ix_question_generations_course_owner_created",
            "course_id",
            "requested_by_user_id",
            "created_at",
        ),
        Index("ix_question_generations_requested_by_user_id", "requested_by_user_id"),
        Index("ix_question_generations_status", "status"),
        enum_check("question_type", QuestionType, "ck_question_generations_question_type"),
        enum_check("difficulty", Difficulty, "ck_question_generations_difficulty"),
        enum_check("bloom_level", BloomLevel, "ck_question_generations_bloom_level"),
        enum_check("status", GenerationStatus, "ck_question_generations_status"),
        CheckConstraint(
            "question_count BETWEEN 1 AND 20", name="ck_question_generations_question_count"
        ),
    )


class GeneratedQuestion(Base):
    __tablename__ = "generated_questions"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    question_generation_id = Column(
        UUID(as_uuid=True),
        ForeignKey("question_generations.id", ondelete="CASCADE"),
        nullable=False,
    )
    topic_id = Column(
        UUID(as_uuid=True), ForeignKey("topics.id", ondelete="SET NULL"), nullable=True
    )
    question_id = Column(
        UUID(as_uuid=True),
        ForeignKey("questions.id", ondelete="SET NULL"),
        nullable=True,
    )
    reviewed_by_user_id = Column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    position = Column(SmallInteger, nullable=False)
    question_text = Column(Text, nullable=False)
    options = Column(JSONB, nullable=True)
    answer_key = Column(Text, nullable=True)
    explanation = Column(Text, nullable=True)
    rubric = Column(Text, nullable=True)
    accepted_answers = Column(JSONB(none_as_null=True), nullable=True)
    keywords = Column(JSONB(none_as_null=True), nullable=True)
    source_quote = Column(Text, nullable=True)
    source_chunk_id = Column(
        UUID(as_uuid=True), ForeignKey("material_chunks.id", ondelete="SET NULL"), nullable=True
    )
    review_status = Column(
        str_enum(ReviewStatus, 20),
        nullable=False,
        default=ReviewStatus.PENDING,
        server_default=text("'pending'"),
    )
    is_edited = Column(Boolean, nullable=False, default=False, server_default=false())
    reviewed_at = Column(DateTime(timezone=True), nullable=True)
    created_at, updated_at = timestamps()

    __table_args__ = (
        UniqueConstraint(
            "question_generation_id",
            "position",
            name="uq_generated_questions_generation_position",
        ),
        UniqueConstraint("question_id", name="uq_generated_questions_question_id"),
        Index("ix_generated_questions_topic_id", "topic_id"),
        enum_check("review_status", ReviewStatus, "ck_generated_questions_review_status"),
    )
