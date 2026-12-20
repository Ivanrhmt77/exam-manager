from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "f3b8d2a6c4e9"
down_revision: Union[str, Sequence[str], None] = "e5f1a9c3d7b2"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

QUESTION_TYPES = "('multiple_choice', 'true_false', 'short_answer', 'essay')"
DIFFICULTIES = "('easy', 'medium', 'hard')"
BLOOM_LEVELS = "('remember', 'understand', 'apply', 'analyze', 'evaluate', 'create')"


def upgrade() -> None:
    op.create_table(
        "question_generations",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "course_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("courses.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "requested_by_user_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="RESTRICT"),
            nullable=False,
        ),
        sa.Column("question_type", sa.String(length=20), nullable=False),
        sa.Column("difficulty", sa.String(length=10), nullable=False),
        sa.Column("bloom_level", sa.String(length=20), nullable=True),
        sa.Column("question_count", sa.SmallInteger(), nullable=False),
        sa.Column("params", postgresql.JSONB(), nullable=False),
        sa.Column("context", postgresql.JSONB(), nullable=True),
        sa.Column("status", sa.String(length=20), server_default=sa.text("'pending'"), nullable=False),
        sa.Column("llm_provider", sa.String(length=50), nullable=True),
        sa.Column("llm_model", sa.String(length=100), nullable=True),
        sa.Column("prompt_version", sa.String(length=50), nullable=True),
        sa.Column("raw_output", sa.Text(), nullable=True),
        sa.Column("error_message", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("started_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("completed_at", sa.DateTime(timezone=True), nullable=True),
        sa.CheckConstraint(f"question_type IN {QUESTION_TYPES}", name="ck_question_generations_question_type"),
        sa.CheckConstraint(f"difficulty IN {DIFFICULTIES}", name="ck_question_generations_difficulty"),
        sa.CheckConstraint(f"bloom_level IN {BLOOM_LEVELS}", name="ck_question_generations_bloom_level"),
        sa.CheckConstraint(
            "status IN ('pending', 'processing', 'completed', 'failed')",
            name="ck_question_generations_status",
        ),
        sa.CheckConstraint(
            "question_count BETWEEN 1 AND 20", name="ck_question_generations_question_count"
        ),
    )
    op.create_index(
        "ix_question_generations_course_owner_created",
        "question_generations",
        ["course_id", "requested_by_user_id", "created_at"],
    )
    op.create_index(
        "ix_question_generations_requested_by_user_id",
        "question_generations",
        ["requested_by_user_id"],
    )
    op.create_index("ix_question_generations_status", "question_generations", ["status"])

    op.create_table(
        "generated_questions",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "question_generation_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("question_generations.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "topic_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("topics.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column(
            "question_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("questions.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column(
            "reviewed_by_user_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("position", sa.SmallInteger(), nullable=False),
        sa.Column("question_text", sa.Text(), nullable=False),
        sa.Column("options", postgresql.JSONB(), nullable=True),
        sa.Column("answer_key", sa.Text(), nullable=True),
        sa.Column("explanation", sa.Text(), nullable=True),
        sa.Column("rubric", sa.Text(), nullable=True),
        sa.Column("source_quote", sa.Text(), nullable=True),
        sa.Column(
            "source_chunk_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("material_chunks.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column(
            "review_status", sa.String(length=20), server_default=sa.text("'pending'"), nullable=False
        ),
        sa.Column("is_edited", sa.Boolean(), server_default=sa.false(), nullable=False),
        sa.Column("reviewed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.UniqueConstraint(
            "question_generation_id", "position", name="uq_generated_questions_generation_position"
        ),
        sa.UniqueConstraint("question_id", name="uq_generated_questions_question_id"),
        sa.CheckConstraint(
            "review_status IN ('pending', 'accepted', 'rejected')",
            name="ck_generated_questions_review_status",
        ),
    )
    op.create_index("ix_generated_questions_topic_id", "generated_questions", ["topic_id"])


def downgrade() -> None:
    op.drop_index("ix_generated_questions_topic_id", table_name="generated_questions")
    op.drop_table("generated_questions")
    op.drop_index("ix_question_generations_status", table_name="question_generations")
    op.drop_index(
        "ix_question_generations_requested_by_user_id", table_name="question_generations"
    )
    op.drop_index(
        "ix_question_generations_course_owner_created", table_name="question_generations"
    )
    op.drop_table("question_generations")
