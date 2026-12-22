import pytest

from app.academic.models import UserCourse
from app.users.models import UserRole
from test_essay_grading import exam_with, submit
from test_exam_attempts import course, headers, klass, lecturer, student, student_headers
from test_generation import generate, mc_item, output, payload
from test_topics import add_material, add_topic, make_course

SUMMARY = "/api/v1/me/summary"


def test_lecturer_summary_counts_work_to_do(client, db, course, headers, lecturer, klass, student_headers, llm_stub):
    topic = add_topic(db, course, lecturer, "Normalisasi")
    material = add_material(db, course, lecturer, "Pertemuan 3", [topic], chunks_per_segment=2)[0]
    llm_stub.generations = [output(mc_item(1), mc_item(2))]
    generation = generate(client, course, headers, payload(material))
    exam = exam_with(client, course, headers, klass)
    submit(client, exam, student_headers, "drop table", "Pada 3NF tidak ada dependensi transitif.")

    summary = client.get(SUMMARY, headers=headers).json()
    assert summary["courses"] == 1
    assert (summary["active_classes"], summary["active_students"]) == (1, 1)
    assert summary["materials"] == {"total": 1, "ready": 1, "processing": 0, "failed": 0}
    assert summary["topics"] == 1
    assert summary["questions"]["total"] == 2
    assert summary["questions"]["by_type"]["essay"] == 1 and summary["questions"]["by_type"]["short_answer"] == 1
    assert summary["generations"] == {"running": 0, "to_review": 1, "pending_candidates": 2}
    assert summary["question_sets"] == 1
    assert summary["exams"] == {"draft": 0, "scheduled": 0, "ongoing": 1, "finished": 0}
    assert summary["answers_to_review"] == 1
    assert summary["review_generations"][0]["id"] == generation["id"]
    assert summary["review_generations"][0]["material_title"] == "Pertemuan 3"
    assert summary["review_generations"][0]["course"]["code"] == course.code
    assert summary["review_exams"] == [
        {"id": exam["id"], "course": {"id": str(course.id), "code": course.code, "name": course.name}, "title": "Kuis", "pending": 1}
    ]

    course_summary = client.get(f"/api/v1/me/courses/{course.id}/summary", headers=headers).json()
    assert course_summary == summary


def test_course_summary_is_limited_to_course_and_owner(client, db, course, headers, lecturer, make_user, auth):
    other_course = make_course(db, "IF-999")
    db.add(UserCourse(user_id=lecturer.id, course_id=other_course.id))
    other = make_user(UserRole.LECTURER)
    db.add(UserCourse(user_id=other.id, course_id=course.id))
    db.flush()
    add_topic(db, other_course, lecturer, "Topik lain")
    add_topic(db, course, other, "Milik dosen lain")

    assert client.get(SUMMARY, headers=headers).json()["topics"] == 1
    assert client.get(f"/api/v1/me/courses/{course.id}/summary", headers=headers).json()["topics"] == 0
    assert client.get(f"/api/v1/me/courses/{other_course.id}/summary", headers=headers).json()["courses"] == 1

    stranger = auth(make_user(UserRole.LECTURER))
    assert client.get(f"/api/v1/me/courses/{course.id}/summary", headers=stranger).status_code == 404


@pytest.mark.parametrize("role", [UserRole.ADMIN, UserRole.STUDENT])
def test_lecturer_summary_only_for_lecturer(client, make_user, auth, role):
    assert client.get(SUMMARY, headers=auth(make_user(role))).status_code == 403
