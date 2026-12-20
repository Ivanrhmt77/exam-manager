from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "a6d2c8e4f1b3"
down_revision: Union[str, Sequence[str], None] = "f3b8d2a6c4e9"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("courses", sa.Column("study_program", sa.String(length=255), nullable=True))
    op.add_column("courses", sa.Column("department", sa.String(length=255), nullable=True))
    op.add_column("questions", sa.Column("accepted_answers", postgresql.JSONB(), nullable=True))
    op.create_check_constraint(
        "ck_questions_accepted_answers_short_answer",
        "questions",
        "question_type = 'short_answer' OR accepted_answers IS NULL",
    )

    op.create_table(
        "question_sets",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "course_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("courses.id", ondelete="RESTRICT"),
            nullable=False,
        ),
        sa.Column(
            "created_by_user_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="RESTRICT"),
            nullable=False,
        ),
        sa.Column("title", sa.String(length=255), nullable=False),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("assembly_rules", postgresql.JSONB(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )
    op.create_index("ix_question_sets_course_owner", "question_sets", ["course_id", "created_by_user_id"])

    op.create_table(
        "question_set_items",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "question_set_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("question_sets.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "question_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("questions.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("position", sa.SmallInteger(), nullable=False),
        sa.Column("points", sa.Numeric(5, 2), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint("points > 0", name="ck_question_set_items_points"),
        sa.UniqueConstraint("question_set_id", "position", name="uq_question_set_items_set_position"),
        sa.UniqueConstraint("question_set_id", "question_id", name="uq_question_set_items_set_question"),
    )
    op.create_index("ix_question_set_items_question_id", "question_set_items", ["question_id"])

    op.create_table(
        "exams",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "course_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("courses.id", ondelete="RESTRICT"),
            nullable=False,
        ),
        sa.Column(
            "created_by_user_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="RESTRICT"),
            nullable=False,
        ),
        sa.Column(
            "question_set_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("question_sets.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("title", sa.String(length=255), nullable=False),
        sa.Column("exam_type", sa.String(length=10), nullable=False),
        sa.Column("academic_year", sa.Integer(), nullable=False),
        sa.Column("term", sa.String(length=20), nullable=False),
        sa.Column("nature", sa.String(length=10), server_default=sa.text("'closed'"), nullable=False),
        sa.Column("starts_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("ends_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("duration_minutes", sa.SmallInteger(), nullable=False),
        sa.Column("instructions", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint("exam_type IN ('uts', 'uas', 'quiz', 'other')", name="ck_exams_exam_type"),
        sa.CheckConstraint("term IN ('odd', 'even', 'odd_short', 'even_short')", name="ck_exams_term"),
        sa.CheckConstraint("nature IN ('open', 'closed')", name="ck_exams_nature"),
        sa.CheckConstraint("duration_minutes BETWEEN 1 AND 600", name="ck_exams_duration_minutes"),
        sa.CheckConstraint("ends_at > starts_at", name="ck_exams_schedule"),
    )
    op.create_index("ix_exams_course_owner", "exams", ["course_id", "created_by_user_id"])
    op.create_index("ix_exams_question_set_id", "exams", ["question_set_id"])

    op.create_table(
        "exam_classes",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "exam_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("exams.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "class_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("classes.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.UniqueConstraint("exam_id", "class_id", name="uq_exam_classes_exam_class"),
    )
    op.create_index("ix_exam_classes_class_id", "exam_classes", ["class_id"])

    op.create_table(
        "exam_questions",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "exam_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("exams.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "question_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("questions.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("position", sa.SmallInteger(), nullable=False),
        sa.Column("points", sa.Numeric(5, 2), nullable=False),
        sa.Column("question_type", sa.String(length=20), nullable=False),
        sa.Column("difficulty", sa.String(length=10), nullable=False),
        sa.Column("topic_name", sa.String(length=255), nullable=True),
        sa.Column("question_text", sa.Text(), nullable=False),
        sa.Column("options", postgresql.JSONB(), nullable=True),
        sa.Column("answer_key", sa.Text(), nullable=True),
        sa.Column("accepted_answers", postgresql.JSONB(), nullable=True),
        sa.Column("rubric", sa.Text(), nullable=True),
        sa.Column("explanation", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint("points > 0", name="ck_exam_questions_points"),
        sa.CheckConstraint(
            "question_type IN ('multiple_choice', 'true_false', 'short_answer', 'essay')",
            name="ck_exam_questions_question_type",
        ),
        sa.CheckConstraint("difficulty IN ('easy', 'medium', 'hard')", name="ck_exam_questions_difficulty"),
        sa.UniqueConstraint("exam_id", "position", name="uq_exam_questions_exam_position"),
    )
    op.create_index("ix_exam_questions_question_id", "exam_questions", ["question_id"])


def downgrade() -> None:
    op.drop_index("ix_exam_questions_question_id", table_name="exam_questions")
    op.drop_table("exam_questions")
    op.drop_index("ix_exam_classes_class_id", table_name="exam_classes")
    op.drop_table("exam_classes")
    op.drop_index("ix_exams_question_set_id", table_name="exams")
    op.drop_index("ix_exams_course_owner", table_name="exams")
    op.drop_table("exams")
    op.drop_index("ix_question_set_items_question_id", table_name="question_set_items")
    op.drop_table("question_set_items")
    op.drop_index("ix_question_sets_course_owner", table_name="question_sets")
    op.drop_table("question_sets")
    op.drop_constraint("ck_questions_accepted_answers_short_answer", "questions", type_="check")
    op.drop_column("questions", "accepted_answers")
    op.drop_column("courses", "department")
    op.drop_column("courses", "study_program")
