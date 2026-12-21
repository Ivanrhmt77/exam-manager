from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "b9e3f1a7c5d2"
down_revision: Union[str, Sequence[str], None] = "e2a9d4b7c3f8"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _timestamps() -> list[sa.Column]:
    return [
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    ]


def _fk(column: str, target: str) -> sa.Column:
    return sa.Column(
        column, postgresql.UUID(as_uuid=True), sa.ForeignKey(target, ondelete="RESTRICT"), nullable=True
    )


def upgrade() -> None:
    op.create_table(
        "departments",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("code", sa.String(length=20), nullable=False),
        sa.Column("name", sa.String(length=255), nullable=False),
        *_timestamps(),
    )
    op.create_index("ux_departments_code", "departments", ["code"], unique=True)
    op.create_index("ux_departments_name", "departments", ["name"], unique=True)

    op.create_table(
        "study_programs",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "department_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("departments.id", ondelete="RESTRICT"),
            nullable=False,
        ),
        sa.Column("level", sa.String(length=10), nullable=False),
        sa.Column("name", sa.String(length=255), nullable=False),
        *_timestamps(),
        sa.CheckConstraint("level IN ('d3', 'str', 'lj')", name="ck_study_programs_level"),
    )
    op.create_index("ux_study_programs_level_name", "study_programs", ["level", "name"], unique=True)
    op.create_index("ix_study_programs_department_id", "study_programs", ["department_id"])

    op.add_column("users", _fk("study_program_id", "study_programs.id"))
    op.add_column("users", _fk("department_id", "departments.id"))
    op.create_index("ix_users_study_program_id", "users", ["study_program_id"])
    op.create_index("ix_users_department_id", "users", ["department_id"])
    op.create_check_constraint(
        "ck_users_study_program_student", "users", "role = 'student' OR study_program_id IS NULL"
    )
    op.create_check_constraint(
        "ck_users_department_lecturer", "users", "role = 'lecturer' OR department_id IS NULL"
    )

    op.drop_column("courses", "study_program")
    op.drop_column("courses", "department")


def downgrade() -> None:
    op.add_column("courses", sa.Column("department", sa.String(length=255), nullable=True))
    op.add_column("courses", sa.Column("study_program", sa.String(length=255), nullable=True))
    op.drop_constraint("ck_users_department_lecturer", "users", type_="check")
    op.drop_constraint("ck_users_study_program_student", "users", type_="check")
    op.drop_index("ix_users_department_id", table_name="users")
    op.drop_index("ix_users_study_program_id", table_name="users")
    op.drop_column("users", "department_id")
    op.drop_column("users", "study_program_id")
    op.drop_table("study_programs")
    op.drop_table("departments")
