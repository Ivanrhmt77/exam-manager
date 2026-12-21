from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "f1b6d8a3c5e2"
down_revision: Union[str, Sequence[str], None] = "e4a7c2f9b1d3"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("exam_answers", sa.Column("ai_model", sa.String(100), nullable=True))


def downgrade() -> None:
    op.drop_column("exam_answers", "ai_model")
