from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "5d2f9a7c3e61"
down_revision: Union[str, Sequence[str], None] = "84bceed0758c"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _timestamps():
    return (
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.Column(
            "updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
    )


def upgrade() -> None:
    op.add_column("materials", sa.Column("segmentation_mode", sa.String(20), nullable=True))
    op.add_column("materials", sa.Column("manual_topics", postgresql.JSONB(), nullable=True))
    op.add_column("materials", sa.Column("warning", sa.Text(), nullable=True))
    op.create_check_constraint(
        "ck_materials_segmentation_mode",
        "materials",
        "segmentation_mode IN ('numbering', 'overview', 'full_llm', 'manual')",
    )
    op.drop_constraint("ck_materials_status", "materials", type_="check")
    op.create_check_constraint(
        "ck_materials_status",
        "materials",
        "status IN ('pending', 'extracting', 'segmenting', 'chunking', 'ready', 'failed')",
    )

    op.create_table(
        "topics",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "course_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("courses.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "created_by_user_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="RESTRICT"),
            nullable=False,
        ),
        sa.Column("name", sa.String(255), nullable=False),
        sa.Column("description", sa.Text(), nullable=True),
        *_timestamps(),
    )
    op.create_index(
        "uq_topics_course_owner_name",
        "topics",
        ["course_id", "created_by_user_id", sa.text("lower(name)")],
        unique=True,
    )
    op.create_index("ix_topics_created_by_user_id", "topics", ["created_by_user_id"])

    op.create_table(
        "material_segments",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "material_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("materials.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "topic_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("topics.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("position", sa.Integer(), nullable=False),
        sa.Column("start_element_index", sa.Integer(), nullable=False),
        sa.Column("end_element_index", sa.Integer(), nullable=False),
        *_timestamps(),
        sa.UniqueConstraint(
            "material_id", "position", name="uq_material_segments_material_position"
        ),
        sa.CheckConstraint("position >= 1", name="ck_material_segments_position"),
        sa.CheckConstraint(
            "end_element_index >= start_element_index", name="ck_material_segments_range"
        ),
    )
    op.create_index("ix_material_segments_topic_id", "material_segments", ["topic_id"])

    op.create_table(
        "material_chunks",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "material_segment_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("material_segments.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("position", sa.Integer(), nullable=False),
        sa.Column("content", sa.Text(), nullable=False),
        sa.Column("token_count", sa.Integer(), nullable=False),
        sa.Column("page_number", sa.Integer(), nullable=True),
        sa.Column("used_count", sa.Integer(), nullable=False, server_default=sa.text("0")),
        sa.Column("last_used_at", sa.DateTime(timezone=True), nullable=True),
        *_timestamps(),
        sa.UniqueConstraint(
            "material_segment_id", "position", name="uq_material_chunks_segment_position"
        ),
        sa.CheckConstraint("position >= 1", name="ck_material_chunks_position"),
        sa.CheckConstraint("token_count > 0", name="ck_material_chunks_token_count"),
        sa.CheckConstraint("used_count >= 0", name="ck_material_chunks_used_count"),
    )


def downgrade() -> None:
    op.drop_table("material_chunks")
    op.drop_table("material_segments")
    op.drop_table("topics")
    op.execute(
        "UPDATE materials SET status = 'failed', error_message = 'Terhenti karena migrasi basis data. Tekan Proses ulang.' "
        "WHERE status IN ('segmenting', 'chunking')"
    )
    op.drop_constraint("ck_materials_status", "materials", type_="check")
    op.create_check_constraint(
        "ck_materials_status",
        "materials",
        "status IN ('pending', 'extracting', 'ready', 'failed')",
    )
    op.drop_constraint("ck_materials_segmentation_mode", "materials", type_="check")
    op.drop_column("materials", "warning")
    op.drop_column("materials", "manual_topics")
    op.drop_column("materials", "segmentation_mode")
