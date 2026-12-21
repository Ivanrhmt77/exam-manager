from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "e4a7c2f9b1d3"
down_revision: Union[str, Sequence[str], None] = "d8c3f5a2e7b1"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("material_chunks", sa.Column("last_sampled_at", sa.DateTime(timezone=True), nullable=True))


def downgrade() -> None:
    op.drop_column("material_chunks", "last_sampled_at")
