from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "e2a9d4b7c3f8"
down_revision: Union[str, Sequence[str], None] = "c4f7a1e9b2d6"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "exams", sa.Column("show_answer_key", sa.Boolean(), server_default=sa.false(), nullable=False)
    )


def downgrade() -> None:
    op.drop_column("exams", "show_answer_key")
