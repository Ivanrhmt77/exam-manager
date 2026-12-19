from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "b7d4e2f9a1c6"
down_revision: Union[str, Sequence[str], None] = "c3a8e5d1b7f4"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "academic_period_starts",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("academic_year", sa.Integer(), nullable=False),
        sa.Column("term", sa.String(length=20), nullable=False),
        sa.Column("start_date", sa.Date(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint(
            "term IN ('odd', 'even', 'odd_short', 'even_short')", name="ck_academic_period_starts_term"
        ),
    )
    op.create_index(
        "ux_academic_period_starts_period", "academic_period_starts", ["academic_year", "term"], unique=True
    )
    op.drop_constraint("ck_classes_status", "classes", type_="check")
    op.drop_column("classes", "status")


def downgrade() -> None:
    op.add_column(
        "classes",
        sa.Column("status", sa.String(length=20), server_default=sa.text("'active'"), nullable=False),
    )
    op.create_check_constraint("ck_classes_status", "classes", "status IN ('active', 'completed')")
    op.drop_index("ux_academic_period_starts_period", table_name="academic_period_starts")
    op.drop_table("academic_period_starts")
