from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "84bceed0758c"
down_revision: Union[str, Sequence[str], None] = "7c1e4b2a9d55"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "materials",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "course_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("courses.id", ondelete="RESTRICT"),
            nullable=False,
        ),
        sa.Column(
            "uploaded_by_user_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="RESTRICT"),
            nullable=False,
        ),
        sa.Column("title", sa.String(255), nullable=False),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("original_filename", sa.String(255), nullable=False),
        sa.Column("file_type", sa.String(10), nullable=False),
        sa.Column("file_size_bytes", sa.BigInteger(), nullable=False),
        sa.Column("status", sa.String(20), nullable=False, server_default=sa.text("'pending'")),
        sa.Column("error_message", sa.Text(), nullable=True),
        sa.Column("processed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.Column(
            "updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.CheckConstraint(
            "status IN ('pending', 'extracting', 'ready', 'failed')", name="ck_materials_status"
        ),
        sa.CheckConstraint(
            "file_type IN ('pdf', 'docx', 'pptx', 'txt')", name="ck_materials_file_type"
        ),
        sa.CheckConstraint("file_size_bytes > 0", name="ck_materials_file_size_bytes"),
    )
    op.create_index(
        "ix_materials_course_owner_created",
        "materials",
        ["course_id", "uploaded_by_user_id", "created_at"],
    )
    op.create_index("ix_materials_uploaded_by_user_id", "materials", ["uploaded_by_user_id"])
    op.create_index("ix_materials_status", "materials", ["status"])


def downgrade() -> None:
    op.drop_table("materials")
