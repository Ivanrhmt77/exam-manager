from typing import Sequence, Union

from alembic import op

revision: str = "7c1e4b2a9d55"
down_revision: Union[str, Sequence[str], None] = "3f8a2c1d9b40"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

ENUM_CHECKS = [
    ("ck_users_role", "users", "role", ["admin", "lecturer", "student"]),
    ("ck_courses_category", "courses", "category", ["MW", "MPP", "MPI", "MPK", "MBKM"]),
    ("ck_courses_delivery_type", "courses", "delivery_type", ["theoretical", "practicum", "workshop"]),
    ("ck_classes_term", "classes", "term", ["odd", "even", "odd_short", "even_short"]),
    ("ck_classes_status", "classes", "status", ["active", "completed"]),
]


def upgrade() -> None:
    for name, table, column, values in ENUM_CHECKS:
        allowed = ", ".join(f"'{value}'" for value in values)
        op.create_check_constraint(name, table, f"{column} IN ({allowed})")


def downgrade() -> None:
    for name, table, _, _ in reversed(ENUM_CHECKS):
        op.drop_constraint(name, table, type_="check")
