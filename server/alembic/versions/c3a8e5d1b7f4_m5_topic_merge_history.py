from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "c3a8e5d1b7f4"
down_revision: Union[str, Sequence[str], None] = "9e4b1c7a2f08"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("topics", sa.Column("merged_into_topic_id", postgresql.UUID(as_uuid=True), nullable=True))
    op.create_foreign_key(
        "topics_merged_into_topic_id_fkey",
        "topics",
        "topics",
        ["merged_into_topic_id"],
        ["id"],
        ondelete="CASCADE",
    )
    op.create_check_constraint("ck_topics_not_merged_into_self", "topics", "merged_into_topic_id <> id")
    op.create_index("ix_topics_merged_into_topic_id", "topics", ["merged_into_topic_id"])
    op.drop_index("uq_topics_course_owner_name", table_name="topics")
    op.create_index(
        "uq_topics_course_owner_name",
        "topics",
        ["course_id", "created_by_user_id", sa.text("lower(name)")],
        unique=True,
        postgresql_where=sa.text("merged_into_topic_id IS NULL"),
    )


def downgrade() -> None:
    op.execute(
        "UPDATE material_segments s SET topic_id = t.merged_into_topic_id "
        "FROM topics t WHERE s.topic_id = t.id AND t.merged_into_topic_id IS NOT NULL"
    )
    op.execute("DELETE FROM topics WHERE merged_into_topic_id IS NOT NULL")
    op.drop_index("uq_topics_course_owner_name", table_name="topics")
    op.create_index(
        "uq_topics_course_owner_name",
        "topics",
        ["course_id", "created_by_user_id", sa.text("lower(name)")],
        unique=True,
    )
    op.drop_index("ix_topics_merged_into_topic_id", table_name="topics")
    op.drop_constraint("ck_topics_not_merged_into_self", "topics", type_="check")
    op.drop_constraint("topics_merged_into_topic_id_fkey", "topics", type_="foreignkey")
    op.drop_column("topics", "merged_into_topic_id")
