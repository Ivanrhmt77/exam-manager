import re

import pytest
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError

from app.academic.models import CourseCategory, CourseDeliveryType, Term
from app.exams.models import ExamNature, ExamType
from app.generation.models import GenerationStatus, ReviewStatus
from app.materials.models import FileType, MaterialStatus, SegmentationMode
from app.questions.models import BloomLevel, Difficulty, QuestionSource, QuestionType
from app.users.models import UserRole

ENUM_CHECKS = {
    "ck_users_role": ("users", UserRole),
    "ck_courses_category": ("courses", CourseCategory),
    "ck_courses_delivery_type": ("courses", CourseDeliveryType),
    "ck_classes_term": ("classes", Term),
    "ck_academic_period_starts_term": ("academic_period_starts", Term),
    "ck_materials_status": ("materials", MaterialStatus),
    "ck_materials_file_type": ("materials", FileType),
    "ck_materials_segmentation_mode": ("materials", SegmentationMode),
    "ck_questions_question_type": ("questions", QuestionType),
    "ck_questions_difficulty": ("questions", Difficulty),
    "ck_questions_bloom_level": ("questions", BloomLevel),
    "ck_questions_source": ("questions", QuestionSource),
    "ck_question_generations_question_type": ("question_generations", QuestionType),
    "ck_question_generations_difficulty": ("question_generations", Difficulty),
    "ck_question_generations_bloom_level": ("question_generations", BloomLevel),
    "ck_question_generations_status": ("question_generations", GenerationStatus),
    "ck_generated_questions_review_status": ("generated_questions", ReviewStatus),
    "ck_exams_exam_type": ("exams", ExamType),
    "ck_exams_term": ("exams", Term),
    "ck_exams_nature": ("exams", ExamNature),
    "ck_exam_questions_question_type": ("exam_questions", QuestionType),
    "ck_exam_questions_difficulty": ("exam_questions", Difficulty),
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
