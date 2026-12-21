import enum
import uuid

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Column,
    ForeignKey,
    Index,
    SmallInteger,
    String,
    Text,
    UniqueConstraint,
    false,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import relationship

from app.database import Base, enum_check, str_enum, timestamps


class QuestionType(str, enum.Enum):
    MULTIPLE_CHOICE = "multiple_choice"
    TRUE_FALSE = "true_false"
    SHORT_ANSWER = "short_answer"
    ESSAY = "essay"


class Difficulty(str, enum.Enum):
    EASY = "easy"
    MEDIUM = "medium"
    HARD = "hard"


class BloomLevel(str, enum.Enum):
    REMEMBER = "remember"
    UNDERSTAND = "understand"
    APPLY = "apply"
    ANALYZE = "analyze"
    EVALUATE = "evaluate"
    CREATE = "create"


class QuestionSource(str, enum.Enum):
    AI = "ai"
    MANUAL = "manual"


ANSWER_KEY_BY_TYPE = (
    "(question_type = 'multiple_choice' AND answer_key IS NULL)"
    " OR (question_type = 'true_false' AND answer_key IN ('true', 'false'))"
    " OR (question_type = 'short_answer' AND answer_key IS NOT NULL)"
    " OR (question_type = 'essay')"
)


class Question(Base):
    __tablename__ = "questions"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    course_id = Column(
        UUID(as_uuid=True), ForeignKey("courses.id", ondelete="RESTRICT"), nullable=False
    )
    topic_id = Column(
        UUID(as_uuid=True), ForeignKey("topics.id", ondelete="SET NULL"), nullable=True
    )
    material_id = Column(
        UUID(as_uuid=True), ForeignKey("materials.id", ondelete="SET NULL"), nullable=True
    )
    topic_name_snapshot = Column(String(255), nullable=True)
    material_title_snapshot = Column(String(255), nullable=True)
    created_by_user_id = Column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="RESTRICT"), nullable=False
    )
    question_type = Column(str_enum(QuestionType, 20), nullable=False)
    difficulty = Column(str_enum(Difficulty, 10), nullable=False)
    bloom_level = Column(str_enum(BloomLevel, 20), nullable=True)
    question_text = Column(Text, nullable=False)
    answer_key = Column(Text, nullable=True)
    explanation = Column(Text, nullable=True)
    rubric = Column(Text, nullable=True)
    accepted_answers = Column(JSONB(none_as_null=True), nullable=True)
    keywords = Column(JSONB(none_as_null=True), nullable=True)
    source = Column(str_enum(QuestionSource, 10), nullable=False)
    created_at, updated_at = timestamps()

    options = relationship(
        "QuestionOption",
        order_by="QuestionOption.position",
        cascade="all, delete-orphan",
        passive_deletes=True,
    )

    __table_args__ = (
        Index(
            "ix_questions_course_owner_type_difficulty",
            "course_id",
            "created_by_user_id",
            "question_type",
            "difficulty",
        ),
        Index("ix_questions_created_by_user_id", "created_by_user_id"),
        Index("ix_questions_topic_id", "topic_id"),
        Index("ix_questions_material_id", "material_id"),
        enum_check("question_type", QuestionType, "ck_questions_question_type"),
        enum_check("difficulty", Difficulty, "ck_questions_difficulty"),
        enum_check("bloom_level", BloomLevel, "ck_questions_bloom_level"),
        enum_check("source", QuestionSource, "ck_questions_source"),
        CheckConstraint(ANSWER_KEY_BY_TYPE, name="ck_questions_answer_key_by_type"),
        CheckConstraint(
            "question_type = 'essay' OR rubric IS NULL", name="ck_questions_rubric_essay_only"
        ),
        CheckConstraint(
            "question_type = 'short_answer' OR accepted_answers IS NULL",
            name="ck_questions_accepted_answers_short_answer",
        ),
        CheckConstraint("question_type = 'essay' OR keywords IS NULL", name="ck_questions_keywords_essay"),
    )


class QuestionOption(Base):
    __tablename__ = "question_options"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    question_id = Column(
        UUID(as_uuid=True), ForeignKey("questions.id", ondelete="CASCADE"), nullable=False
    )
    position = Column(SmallInteger, nullable=False)
    content = Column(Text, nullable=False)
    is_correct = Column(Boolean, nullable=False, default=False, server_default=false())

    __table_args__ = (
        UniqueConstraint("question_id", "position", name="uq_question_options_question_position"),
        Index(
            "ux_question_options_correct",
            "question_id",
            unique=True,
            postgresql_where=text("is_correct"),
        ),
    )
