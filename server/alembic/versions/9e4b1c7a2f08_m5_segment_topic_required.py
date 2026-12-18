from typing import Sequence, Union

from alembic import op

revision: str = "9e4b1c7a2f08"
down_revision: Union[str, Sequence[str], None] = "5d2f9a7c3e61"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.execute("DELETE FROM material_segments WHERE topic_id IS NULL")
    op.drop_constraint("material_segments_topic_id_fkey", "material_segments", type_="foreignkey")
    op.create_foreign_key(
        "material_segments_topic_id_fkey",
        "material_segments",
        "topics",
        ["topic_id"],
        ["id"],
        ondelete="CASCADE",
    )
    op.alter_column("material_segments", "topic_id", nullable=False)


def downgrade() -> None:
    op.alter_column("material_segments", "topic_id", nullable=True)
    op.drop_constraint("material_segments_topic_id_fkey", "material_segments", type_="foreignkey")
    op.create_foreign_key(
        "material_segments_topic_id_fkey",
        "material_segments",
        "topics",
        ["topic_id"],
        ["id"],
        ondelete="SET NULL",
    )
