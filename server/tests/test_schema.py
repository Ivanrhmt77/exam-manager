import re

import pytest
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError

from app.academic.models import ClassStatus, CourseCategory, CourseDeliveryType, Term
from app.materials.models import FileType, MaterialStatus, SegmentationMode
from app.users.models import UserRole

ENUM_CHECKS = {
    "ck_users_role": ("users", UserRole),
    "ck_courses_category": ("courses", CourseCategory),
    "ck_courses_delivery_type": ("courses", CourseDeliveryType),
    "ck_classes_term": ("classes", Term),
    "ck_classes_status": ("classes", ClassStatus),
    "ck_materials_status": ("materials", MaterialStatus),
    "ck_materials_file_type": ("materials", FileType),
    "ck_materials_segmentation_mode": ("materials", SegmentationMode),
}


@pytest.mark.parametrize("name", ENUM_CHECKS)
def test_enum_check_matches_python_enum(db, name):
    table, enum_cls = ENUM_CHECKS[name]
    row = db.execute(
        text(
            "SELECT conrelid::regclass::text, pg_get_constraintdef(oid) FROM pg_constraint "
            "WHERE contype = 'c' AND conname = :name"
        ),
        {"name": name},
    ).one()
    assert row[0] == table
    assert set(re.findall(r"'([^']*)'", row[1])) == {member.value for member in enum_cls}


@pytest.mark.parametrize("value", ["LECTURER", "dosen"])
def test_database_rejects_unknown_enum_value(db, make_user, value):
    user = make_user(UserRole.LECTURER)
    with pytest.raises(IntegrityError):
        with db.begin_nested():
            db.execute(
                text("UPDATE users SET role = :role WHERE id = :id"),
                {"role": value, "id": str(user.id)},
            )
