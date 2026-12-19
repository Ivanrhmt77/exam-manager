from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "e5f1a9c3d7b2"
down_revision: Union[str, Sequence[str], None] = "b7d4e2f9a1c6"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "questions",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "course_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("courses.id", ondelete="RESTRICT"),
            nullable=False,
        ),
        sa.Column(
            "topic_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("topics.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column(
            "material_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("materials.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("topic_name_snapshot", sa.String(length=255), nullable=True),
        sa.Column("material_title_snapshot", sa.String(length=255), nullable=True),
        sa.Column(
            "created_by_user_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="RESTRICT"),
            nullable=False,
        ),
        sa.Column("question_type", sa.String(length=20), nullable=False),
        sa.Column("difficulty", sa.String(length=10), nullable=False),
        sa.Column("bloom_level", sa.String(length=20), nullable=True),
        sa.Column("question_text", sa.Text(), nullable=False),
        sa.Column("answer_key", sa.Text(), nullable=True),
        sa.Column("explanation", sa.Text(), nullable=True),
        sa.Column("rubric", sa.Text(), nullable=True),
        sa.Column("source", sa.String(length=10), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint(
            "question_type IN ('multiple_choice', 'true_false', 'short_answer', 'essay')",
            name="ck_questions_question_type",
        ),
        sa.CheckConstraint("difficulty IN ('easy', 'medium', 'hard')", name="ck_questions_difficulty"),
        sa.CheckConstraint(
            "bloom_level IN ('remember', 'understand', 'apply', 'analyze', 'evaluate', 'create')",
            name="ck_questions_bloom_level",
        ),
        sa.CheckConstraint("source IN ('ai', 'manual')", name="ck_questions_source"),
        sa.CheckConstraint(
            "(question_type = 'multiple_choice' AND answer_key IS NULL)"
            " OR (question_type = 'true_false' AND answer_key IN ('true', 'false'))"
            " OR (question_type = 'short_answer' AND answer_key IS NOT NULL)"
            " OR (question_type = 'essay')",
            name="ck_questions_answer_key_by_type",
        ),
        sa.CheckConstraint(
            "question_type = 'essay' OR rubric IS NULL", name="ck_questions_rubric_essay_only"
        ),
    )
    op.create_index(
        "ix_questions_course_owner_type_difficulty",
        "questions",
        ["course_id", "created_by_user_id", "question_type", "difficulty"],
    )
    op.create_index("ix_questions_created_by_user_id", "questions", ["created_by_user_id"])
    op.create_index("ix_questions_topic_id", "questions", ["topic_id"])
    op.create_index("ix_questions_material_id", "questions", ["material_id"])

    op.create_table(
        "question_options",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "question_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("questions.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("position", sa.SmallInteger(), nullable=False),
        sa.Column("content", sa.Text(), nullable=False),
        sa.Column("is_correct", sa.Boolean(), server_default=sa.false(), nullable=False),
        sa.UniqueConstraint("question_id", "position", name="uq_question_options_question_position"),
    )
    op.create_index(
        "ux_question_options_correct",
        "question_options",
        ["question_id"],
        unique=True,
        postgresql_where=sa.text("is_correct"),
    )


def downgrade() -> None:
    op.drop_index("ux_question_options_correct", table_name="question_options")
    op.drop_table("question_options")
    op.drop_index("ix_questions_material_id", table_name="questions")
    op.drop_index("ix_questions_topic_id", table_name="questions")
    op.drop_index("ix_questions_created_by_user_id", table_name="questions")
    op.drop_index("ix_questions_course_owner_type_difficulty", table_name="questions")
    op.drop_table("questions")
