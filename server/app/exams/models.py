import enum
import uuid

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Column,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    Numeric,
    SmallInteger,
    String,
    Text,
    UniqueConstraint,
    false,
    func,
    select,
)
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import column_property, relationship

from app.academic.models import Term
from app.database import Base, enum_check, str_enum, timestamps
from app.questions.models import Difficulty, QuestionType


class ExamType(str, enum.Enum):
    UTS = "uts"
    UAS = "uas"
    QUIZ = "quiz"
    OTHER = "other"


class ExamNature(str, enum.Enum):
    OPEN = "open"
    CLOSED = "closed"


class ExamStatus(str, enum.Enum):
    DRAFT = "draft"
    PUBLISHED = "published"


class AnswerStatus(str, enum.Enum):
    UNGRADED = "ungraded"
    AUTO_GRADED = "auto_graded"
    NEEDS_REVIEW = "needs_review"
    FAILED = "failed"
    REVIEWED = "reviewed"


class GradingMethod(str, enum.Enum):
    KEY = "key"
    EXACT = "exact"
    ALTERNATIVE = "alternative"
    APPROXIMATE = "approximate"
    AI = "ai"
    MANUAL = "manual"


class QuestionSet(Base):
    __tablename__ = "question_sets"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    course_id = Column(
        UUID(as_uuid=True), ForeignKey("courses.id", ondelete="RESTRICT"), nullable=False
    )
    created_by_user_id = Column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="RESTRICT"), nullable=False
    )
    title = Column(String(255), nullable=False)
    description = Column(Text, nullable=True)
    assembly_rules = Column(JSONB(none_as_null=True), nullable=True)
    created_at, updated_at = timestamps()

    items = relationship(
        "QuestionSetItem",
        order_by="QuestionSetItem.position",
        cascade="all, delete-orphan",
        passive_deletes=True,
    )

    __table_args__ = (Index("ix_question_sets_course_owner", "course_id", "created_by_user_id"),)


class QuestionSetItem(Base):
    __tablename__ = "question_set_items"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    question_set_id = Column(
        UUID(as_uuid=True), ForeignKey("question_sets.id", ondelete="CASCADE"), nullable=False
    )
    question_id = Column(
        UUID(as_uuid=True), ForeignKey("questions.id", ondelete="CASCADE"), nullable=False
    )
    position = Column(SmallInteger, nullable=False)
    points = Column(Numeric(5, 2), nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)

    question = relationship("Question")

    __table_args__ = (
        UniqueConstraint("question_set_id", "position", name="uq_question_set_items_set_position"),
        UniqueConstraint("question_set_id", "question_id", name="uq_question_set_items_set_question"),
        Index("ix_question_set_items_question_id", "question_id"),
        CheckConstraint("points > 0", name="ck_question_set_items_points"),
    )


class Exam(Base):
    __tablename__ = "exams"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    course_id = Column(
        UUID(as_uuid=True), ForeignKey("courses.id", ondelete="RESTRICT"), nullable=False
    )
    created_by_user_id = Column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="RESTRICT"), nullable=False
    )
    question_set_id = Column(
        UUID(as_uuid=True), ForeignKey("question_sets.id", ondelete="SET NULL"), nullable=True
    )
    title = Column(String(255), nullable=False)
    exam_type = Column(str_enum(ExamType, 10), nullable=False)
    academic_year = Column(Integer, nullable=False)
    term = Column(str_enum(Term, 20), nullable=False)
    nature = Column(str_enum(ExamNature, 10), nullable=False, server_default="closed")
    starts_at = Column(DateTime(timezone=True), nullable=True)
    ends_at = Column(DateTime(timezone=True), nullable=True)
    duration_minutes = Column(SmallInteger, nullable=False)
    instructions = Column(Text, nullable=True)
    status = Column(str_enum(ExamStatus, 10), nullable=False, server_default="draft", default=ExamStatus.DRAFT)
    show_answer_key = Column(Boolean, nullable=False, server_default=false(), default=False)
    created_at, updated_at = timestamps()

    course = relationship("Course")
    question_set = relationship("QuestionSet")
    creator = relationship("User")
    questions = relationship(
        "ExamQuestion",
        order_by="ExamQuestion.position",
        cascade="all, delete-orphan",
        passive_deletes=True,
    )
    classes = relationship("Class", secondary="exam_classes", viewonly=True, order_by="Class.name")

    __table_args__ = (
        Index("ix_exams_course_owner", "course_id", "created_by_user_id"),
        Index("ix_exams_question_set_id", "question_set_id"),
        enum_check("exam_type", ExamType, "ck_exams_exam_type"),
        enum_check("term", Term, "ck_exams_term"),
        enum_check("nature", ExamNature, "ck_exams_nature"),
        enum_check("status", ExamStatus, "ck_exams_status"),
        CheckConstraint("duration_minutes BETWEEN 1 AND 600", name="ck_exams_duration_minutes"),
        CheckConstraint("ends_at > starts_at", name="ck_exams_schedule"),
    )


class ExamClass(Base):
    __tablename__ = "exam_classes"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    exam_id = Column(UUID(as_uuid=True), ForeignKey("exams.id", ondelete="CASCADE"), nullable=False)
    class_id = Column(UUID(as_uuid=True), ForeignKey("classes.id", ondelete="CASCADE"), nullable=False)

    __table_args__ = (
        UniqueConstraint("exam_id", "class_id", name="uq_exam_classes_exam_class"),
        Index("ix_exam_classes_class_id", "class_id"),
    )


class ExamQuestion(Base):
    __tablename__ = "exam_questions"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    exam_id = Column(UUID(as_uuid=True), ForeignKey("exams.id", ondelete="CASCADE"), nullable=False)
    question_id = Column(
        UUID(as_uuid=True), ForeignKey("questions.id", ondelete="SET NULL"), nullable=True
    )
    position = Column(SmallInteger, nullable=False)
    points = Column(Numeric(5, 2), nullable=False)
    question_type = Column(str_enum(QuestionType, 20), nullable=False)
    difficulty = Column(str_enum(Difficulty, 10), nullable=False)
    topic_name = Column(String(255), nullable=True)
    question_text = Column(Text, nullable=False)
    options = Column(JSONB(none_as_null=True), nullable=True)
    answer_key = Column(Text, nullable=True)
    accepted_answers = Column(JSONB(none_as_null=True), nullable=True)
    keywords = Column(JSONB(none_as_null=True), nullable=True)
    rubric = Column(Text, nullable=True)
    explanation = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)

    __table_args__ = (
        UniqueConstraint("exam_id", "position", name="uq_exam_questions_exam_position"),
        Index("ix_exam_questions_question_id", "question_id"),
        CheckConstraint("points > 0", name="ck_exam_questions_points"),
        enum_check("question_type", QuestionType, "ck_exam_questions_question_type"),
        enum_check("difficulty", Difficulty, "ck_exam_questions_difficulty"),
        CheckConstraint("question_type = 'essay' OR keywords IS NULL", name="ck_exam_questions_keywords_essay"),
    )


class ExamAttempt(Base):
    __tablename__ = "exam_attempts"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    exam_id = Column(UUID(as_uuid=True), ForeignKey("exams.id", ondelete="RESTRICT"), nullable=False)
    student_user_id = Column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="RESTRICT"), nullable=False
    )
    started_at = Column(DateTime(timezone=True), nullable=False)
    deadline_at = Column(DateTime(timezone=True), nullable=False)
    submitted_at = Column(DateTime(timezone=True), nullable=True)
    violation_count = Column(SmallInteger, nullable=False, server_default="0", default=0)

    exam = relationship("Exam")
    student = relationship("User")
    answers = relationship("ExamAnswer", cascade="all, delete-orphan", passive_deletes=True)

    __table_args__ = (
        UniqueConstraint("exam_id", "student_user_id", name="uq_exam_attempts_exam_student"),
        Index("ix_exam_attempts_student_user_id", "student_user_id"),
        CheckConstraint("violation_count >= 0", name="ck_exam_attempts_violation_count"),
    )


class ExamAnswer(Base):
    __tablename__ = "exam_answers"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    attempt_id = Column(
        UUID(as_uuid=True), ForeignKey("exam_attempts.id", ondelete="CASCADE"), nullable=False
    )
    exam_question_id = Column(
        UUID(as_uuid=True), ForeignKey("exam_questions.id", ondelete="RESTRICT"), nullable=False
    )
    selected_position = Column(SmallInteger, nullable=True)
    answer_text = Column(Text, nullable=True)
    status = Column(
        str_enum(AnswerStatus, 15), nullable=False, server_default="ungraded", default=AnswerStatus.UNGRADED
    )
    method = Column(str_enum(GradingMethod, 15), nullable=True)
    score = Column(Numeric(5, 2), nullable=True)
    feedback = Column(Text, nullable=True)
    ai_score = Column(SmallInteger, nullable=True)
    keyword_score = Column(Numeric(3, 2), nullable=True)
    ai_reason = Column(Text, nullable=True)
    prompt_version = Column(String(50), nullable=True)
    ai_model = Column(String(100), nullable=True)
    error_message = Column(Text, nullable=True)
    graded_by_user_id = Column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    created_at, updated_at = timestamps()

    question = relationship("ExamQuestion")

    __table_args__ = (
        UniqueConstraint("attempt_id", "exam_question_id", name="uq_exam_answers_attempt_question"),
        enum_check("status", AnswerStatus, "ck_exam_answers_status"),
        CheckConstraint(
            "method IS NULL OR method IN ('key', 'exact', 'alternative', 'approximate', 'ai', 'manual')",
            name="ck_exam_answers_method",
        ),
        CheckConstraint("score IS NULL OR score >= 0", name="ck_exam_answers_score"),
        CheckConstraint("ai_score IS NULL OR ai_score BETWEEN 0 AND 5", name="ck_exam_answers_ai_score"),
        CheckConstraint(
            "keyword_score IS NULL OR keyword_score BETWEEN 0 AND 5", name="ck_exam_answers_keyword_score"
        ),
    )


_attempts = ExamAttempt.__table__
Exam.attempt_count = column_property(
    select(func.count(_attempts.c.id))
    .where(_attempts.c.exam_id == Exam.__table__.c.id)
    .correlate_except(_attempts)
    .scalar_subquery()
)
