from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "3f8a2c1d9b40"
down_revision: Union[str, Sequence[str], None] = "a19281ae1a90"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

ENUM_COLUMNS = [
    ("users", "role"),
    ("courses", "delivery_type"),
    ("classes", "term"),
    ("classes", "status"),
]


def upgrade() -> None:
    for table, column in ENUM_COLUMNS:
        op.execute(f"UPDATE {table} SET {column} = lower({column})")

    op.add_column(
        "users",
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.text("true")),
    )
    op.execute("UPDATE users SET email = lower(email)")
    op.create_check_constraint("ck_users_email_lowercase", "users", "email = lower(email)")
    op.create_check_constraint(
        "ck_users_lecturer_nip", "users", "role <> 'lecturer' OR nip IS NOT NULL"
    )
    op.create_check_constraint(
        "ck_users_student_nrp", "users", "role <> 'student' OR nrp IS NOT NULL"
    )
    op.create_index(
        "ux_users_nip", "users", ["nip"], unique=True,
        postgresql_where=sa.text("nip IS NOT NULL"),
    )
    op.create_index(
        "ux_users_nrp", "users", ["nrp"], unique=True,
        postgresql_where=sa.text("nrp IS NOT NULL"),
    )
    op.create_index("ix_users_role", "users", ["role"])

    op.drop_index("ix_classes_user_course_id_class_index_unique", table_name="classes")
    op.create_index(
        "ux_classes_user_course_period_index",
        "classes",
        ["user_course_id", "academic_year", "term", "class_index"],
        unique=True,
    )
    op.create_index("ix_classes_academic_year_term", "classes", ["academic_year", "term"])
    op.alter_column("classes", "status", server_default=sa.text("'active'"))

    op.create_index("ix_user_courses_course_id", "user_courses", ["course_id"])
    op.create_index("ix_class_students_user_id", "class_students", ["user_id"])


def downgrade() -> None:
    op.drop_index("ix_class_students_user_id", table_name="class_students")
    op.drop_index("ix_user_courses_course_id", table_name="user_courses")

    op.alter_column("classes", "status", server_default=None)
    op.drop_index("ix_classes_academic_year_term", table_name="classes")
    op.drop_index("ux_classes_user_course_period_index", table_name="classes")
    op.create_index(
        "ix_classes_user_course_id_class_index_unique",
        "classes",
        ["user_course_id", "class_index"],
        unique=True,
    )

    op.drop_index("ix_users_role", table_name="users")
    op.drop_index("ux_users_nrp", table_name="users")
    op.drop_index("ux_users_nip", table_name="users")
    op.drop_constraint("ck_users_student_nrp", "users", type_="check")
    op.drop_constraint("ck_users_lecturer_nip", "users", type_="check")
    op.drop_constraint("ck_users_email_lowercase", "users", type_="check")
    op.drop_column("users", "is_active")

    for table, column in ENUM_COLUMNS:
        op.execute(f"UPDATE {table} SET {column} = upper({column})")
