from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "c4f7a1e9b2d6"
down_revision: Union[str, Sequence[str], None] = "a6d2c8e4f1b3"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("exams", sa.Column("status", sa.String(length=10), server_default="draft", nullable=False))
    op.add_column("exams", sa.Column("results_published_at", sa.DateTime(timezone=True), nullable=True))
    op.create_check_constraint("ck_exams_status", "exams", "status IN ('draft', 'published')")

    op.create_table(
        "exam_attempts",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "exam_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("exams.id", ondelete="RESTRICT"),
            nullable=False,
        ),
        sa.Column(
            "student_user_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="RESTRICT"),
            nullable=False,
        ),
        sa.Column("started_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("deadline_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("submitted_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("violation_count", sa.SmallInteger(), server_default="0", nullable=False),
        sa.UniqueConstraint("exam_id", "student_user_id", name="uq_exam_attempts_exam_student"),
        sa.CheckConstraint("violation_count >= 0", name="ck_exam_attempts_violation_count"),
    )
    op.create_index("ix_exam_attempts_student_user_id", "exam_attempts", ["student_user_id"])

    op.create_table(
        "exam_answers",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "attempt_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("exam_attempts.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "exam_question_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("exam_questions.id", ondelete="RESTRICT"),
            nullable=False,
        ),
        sa.Column("selected_position", sa.SmallInteger(), nullable=True),
        sa.Column("answer_text", sa.Text(), nullable=True),
        sa.Column("status", sa.String(length=15), server_default="ungraded", nullable=False),
        sa.Column("method", sa.String(length=15), nullable=True),
        sa.Column("score", sa.Numeric(5, 2), nullable=True),
        sa.Column("feedback", sa.Text(), nullable=True),
        sa.Column(
            "graded_by_user_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.UniqueConstraint("attempt_id", "exam_question_id", name="uq_exam_answers_attempt_question"),
        sa.CheckConstraint(
            "status IN ('ungraded', 'auto_graded', 'needs_review', 'reviewed')", name="ck_exam_answers_status"
        ),
        sa.CheckConstraint(
            "method IS NULL OR method IN ('key', 'exact', 'alternative', 'manual')", name="ck_exam_answers_method"
        ),
        sa.CheckConstraint("score IS NULL OR score >= 0", name="ck_exam_answers_score"),
    )


def downgrade() -> None:
    op.drop_table("exam_answers")
    op.drop_index("ix_exam_attempts_student_user_id", table_name="exam_attempts")
    op.drop_table("exam_attempts")
    op.drop_constraint("ck_exams_status", "exams", type_="check")
    op.drop_column("exams", "results_published_at")
    op.drop_column("exams", "status")
