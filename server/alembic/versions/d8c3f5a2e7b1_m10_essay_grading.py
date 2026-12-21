from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "d8c3f5a2e7b1"
down_revision: Union[str, Sequence[str], None] = "b9e3f1a7c5d2"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

OLD_STATUS = "status IN ('ungraded', 'auto_graded', 'needs_review', 'reviewed')"
NEW_STATUS = "status IN ('ungraded', 'auto_graded', 'needs_review', 'failed', 'reviewed')"
OLD_METHOD = "method IS NULL OR method IN ('key', 'exact', 'alternative', 'manual')"
NEW_METHOD = "method IS NULL OR method IN ('key', 'exact', 'alternative', 'approximate', 'ai', 'manual')"


def upgrade() -> None:
    op.add_column("questions", sa.Column("keywords", postgresql.JSONB(), nullable=True))
    op.create_check_constraint(
        "ck_questions_keywords_essay", "questions", "question_type = 'essay' OR keywords IS NULL"
    )
    op.add_column("exam_questions", sa.Column("keywords", postgresql.JSONB(), nullable=True))
    op.create_check_constraint(
        "ck_exam_questions_keywords_essay", "exam_questions", "question_type = 'essay' OR keywords IS NULL"
    )
    op.add_column("generated_questions", sa.Column("accepted_answers", postgresql.JSONB(), nullable=True))
    op.add_column("generated_questions", sa.Column("keywords", postgresql.JSONB(), nullable=True))

    op.add_column("exam_answers", sa.Column("ai_score", sa.SmallInteger(), nullable=True))
    op.add_column("exam_answers", sa.Column("keyword_score", sa.Numeric(3, 2), nullable=True))
    op.add_column("exam_answers", sa.Column("ai_reason", sa.Text(), nullable=True))
    op.add_column("exam_answers", sa.Column("prompt_version", sa.String(length=50), nullable=True))
    op.add_column("exam_answers", sa.Column("error_message", sa.Text(), nullable=True))
    op.create_check_constraint(
        "ck_exam_answers_ai_score", "exam_answers", "ai_score IS NULL OR ai_score BETWEEN 0 AND 5"
    )
    op.create_check_constraint(
        "ck_exam_answers_keyword_score", "exam_answers", "keyword_score IS NULL OR keyword_score BETWEEN 0 AND 5"
    )
    op.drop_constraint("ck_exam_answers_status", "exam_answers", type_="check")
    op.create_check_constraint("ck_exam_answers_status", "exam_answers", NEW_STATUS)
    op.drop_constraint("ck_exam_answers_method", "exam_answers", type_="check")
    op.create_check_constraint("ck_exam_answers_method", "exam_answers", NEW_METHOD)

    op.drop_column("exams", "results_published_at")


def downgrade() -> None:
    op.add_column("exams", sa.Column("results_published_at", sa.DateTime(timezone=True), nullable=True))

    op.execute("UPDATE exam_answers SET status = 'needs_review' WHERE status = 'failed'")
    op.execute("UPDATE exam_answers SET method = 'exact' WHERE method = 'approximate'")
    op.execute("UPDATE exam_answers SET method = 'manual' WHERE method = 'ai'")
    op.drop_constraint("ck_exam_answers_method", "exam_answers", type_="check")
    op.create_check_constraint("ck_exam_answers_method", "exam_answers", OLD_METHOD)
    op.drop_constraint("ck_exam_answers_status", "exam_answers", type_="check")
    op.create_check_constraint("ck_exam_answers_status", "exam_answers", OLD_STATUS)
    op.drop_constraint("ck_exam_answers_keyword_score", "exam_answers", type_="check")
    op.drop_constraint("ck_exam_answers_ai_score", "exam_answers", type_="check")
    for column in ("error_message", "prompt_version", "ai_reason", "keyword_score", "ai_score"):
        op.drop_column("exam_answers", column)

    op.drop_column("generated_questions", "keywords")
    op.drop_column("generated_questions", "accepted_answers")
    op.drop_constraint("ck_exam_questions_keywords_essay", "exam_questions", type_="check")
    op.drop_column("exam_questions", "keywords")
    op.drop_constraint("ck_questions_keywords_essay", "questions", type_="check")
    op.drop_column("questions", "keywords")
