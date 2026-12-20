from datetime import datetime, timedelta, timezone
from io import BytesIO
from urllib.parse import unquote

import pytest
from docx import Document

from app.academic.models import Class, ClassStudent, Term, UserCourse
from app.exams.models import Exam, ExamClass
from app.users.models import UserRole
from conftest import FAKE_PREVIEW
from test_questions import PAYLOADS, create, mc
from test_topics import add_topic, make_course


@pytest.fixture
def course(db):
    course = make_course(db, "IF-501")
    course.study_program = "Program Studi Teknik Informatika"
    course.department = "Departemen Teknik Informatika dan Komputer"
    db.flush()
    return course


@pytest.fixture
def lecturer(db, make_user, course):
    user = make_user(UserRole.LECTURER, name="Dr. Dosen Penguji")
    db.add(UserCourse(user_id=user.id, course_id=course.id))
    db.flush()
    return user


@pytest.fixture
def headers(auth, lecturer):
    return auth(lecturer)


def add_class(db, lecturer, course, name, year=2026, term=Term.ODD, index=0):
    assignment = db.query(UserCourse).filter_by(user_id=lecturer.id, course_id=course.id).one()
    cls = Class(user_course_id=assignment.id, class_index=index, name=name, academic_year=year, term=term)
    db.add(cls)
    db.flush()
    return cls


EXAM = {
    "title": "UAS Basis Data",
    "exam_type": "uas",
    "academic_year": 2026,
    "term": "odd",
    "nature": "closed",
    "starts_at": "2027-01-04T15:30:00+07:00",
    "ends_at": "2027-01-04T17:00:00+07:00",
    "duration_minutes": 90,
    "instructions": "Kerjakan semua soal.",
}


@pytest.fixture(autouse=True)
def default_class(db, lecturer, course, monkeypatch):
    cls = add_class(db, lecturer, course, "3 D4 IT Z", index=9)
    monkeypatch.setitem(EXAM, "class_ids", [str(cls.id)])
    return cls


def create_set(client, course, headers, title="Paket Basis Data", **extra):
    response = client.post(
        f"/api/v1/courses/{course.id}/question-sets", json={"title": title, **extra}, headers=headers
    )
    assert response.status_code == 201, response.text
    return response.json()


def set_items(client, question_set, headers, items, expected=200):
    response = client.put(
        f"/api/v1/question-sets/{question_set['id']}/items", json={"items": items}, headers=headers
    )
    assert response.status_code == expected, response.text
    return response.json()


def filled_set(client, course, headers, questions=None, points=(10,)):
    questions = questions or [create(client, course, headers, mc())]
    question_set = create_set(client, course, headers)
    items = [{"question_id": q["id"], "points": points[i % len(points)]} for i, q in enumerate(questions)]
    return set_items(client, question_set, headers, items)


def create_exam(client, course, headers, question_set=None, **overrides):
    question_set = question_set or filled_set(client, course, headers)
    response = client.post(
        f"/api/v1/courses/{course.id}/exams",
        json={**EXAM, "question_set_id": question_set["id"], **overrides},
        headers=headers,
    )
    assert response.status_code == 201, response.text
    return response.json()


def test_question_set_crud(client, course, headers):
    question_set = create_set(client, course, headers, description="  ")
    assert question_set["description"] is None
    assert question_set["question_count"] == 0 and question_set["exam_count"] == 0

    updated = client.put(
        f"/api/v1/question-sets/{question_set['id']}",
        json={"title": "Paket UTS", "description": "Bab 1-4"},
        headers=headers,
    )
    assert updated.status_code == 200 and updated.json()["description"] == "Bab 1-4"
    assert client.put(
        f"/api/v1/question-sets/{question_set['id']}", json={"title": " "}, headers=headers
    ).status_code == 422

    listed = client.get(f"/api/v1/courses/{course.id}/question-sets", headers=headers).json()
    assert [item["title"] for item in listed] == ["Paket UTS"]
    assert client.delete(f"/api/v1/question-sets/{question_set['id']}", headers=headers).status_code == 204
    assert client.get(f"/api/v1/question-sets/{question_set['id']}", headers=headers).status_code == 404


def test_question_set_items_follow_bank(client, db, course, headers, lecturer):
    topic = add_topic(db, course, lecturer, "Normalisasi")
    first = create(client, course, headers, mc(topic_id=str(topic.id)))
    second = create(client, course, headers, PAYLOADS["short_answer"])
    question_set = create_set(client, course, headers)
    question_set = set_items(
        client,
        question_set,
        headers,
        [{"question_id": second["id"], "points": "60"}, {"question_id": first["id"], "points": 40}],
    )
    assert question_set["question_count"] == 2 and question_set["total_points"] == "100.00"
    assert [item["question_id"] for item in question_set["items"]] == [second["id"], first["id"]]
    assert question_set["items"][1]["topic_name"] == "Normalisasi"

    client.put(f"/api/v1/questions/{first['id']}", json=mc(question_text="Diubah"), headers=headers)
    client.delete(f"/api/v1/questions/{second['id']}", headers=headers)
    question_set = client.get(f"/api/v1/question-sets/{question_set['id']}", headers=headers).json()
    assert [item["question_text"] for item in question_set["items"]] == ["Diubah"]

    question_set = set_items(client, question_set, headers, [])
    assert question_set["items"] == []


def test_question_set_items_reject_bad_input(client, db, course, headers, make_user, auth):
    question = create(client, course, headers, mc())
    question_set = create_set(client, course, headers)
    item = {"question_id": question["id"], "points": 1}
    set_items(client, question_set, headers, [item, item], 422)
    set_items(client, question_set, headers, [{**item, "points": 0}], 422)
    set_items(client, question_set, headers, [{**item, "points": "1.234"}], 422)
    set_items(client, question_set, headers, [{"question_id": question_set["id"], "points": 1}], 422)

    other = make_user(UserRole.LECTURER)
    db.add(UserCourse(user_id=other.id, course_id=course.id))
    db.flush()
    foreign = create(client, course, auth(other), mc())
    set_items(client, question_set, headers, [{"question_id": foreign["id"], "points": 1}], 422)
    assert client.get(f"/api/v1/question-sets/{question_set['id']}", headers=auth(other)).status_code == 404
    assert client.get(f"/api/v1/courses/{course.id}/question-sets", headers=auth(other)).json() == []


def test_assemble_by_distribution(client, db, course, headers, lecturer):
    topic = add_topic(db, course, lecturer, "Normalisasi")
    in_topic = [
        create(client, course, headers, mc(question_text=f"Soal topik {i}", topic_id=str(topic.id), difficulty="easy"))
        for i in range(3)
    ]
    others = [create(client, course, headers, mc(question_text=f"Soal lain {i}", difficulty="hard")) for i in range(2)]
    essay = create(client, course, headers, PAYLOADS["essay"])
    question_set = create_set(client, course, headers)
    url = f"/api/v1/question-sets/{question_set['id']}/assemble"
    rules = [
        {"topic_id": str(topic.id), "question_type": "multiple_choice", "count": 2, "points": 5},
        {"question_type": "multiple_choice", "difficulty": "hard", "count": 2, "points": 5},
        {"question_type": "essay", "count": 1, "points": 30},
    ]

    dry = client.post(url, json={"rules": rules, "dry_run": True}, headers=headers).json()
    assert dry == {"available": [3, 2, 1], "items": []}

    result = client.post(url, json={"rules": rules}, headers=headers).json()
    picked = [item["question_id"] for item in result["items"]]
    assert len(picked) == len(set(picked)) == 5
    assert set(picked[:2]) <= {q["id"] for q in in_topic}
    assert set(picked[2:4]) == {q["id"] for q in others}
    assert picked[4] == essay["id"]
    assert result["items"][0]["topic_name"] == "Normalisasi"
    assert result["items"][4]["points"] == "30"
    saved = client.get(f"/api/v1/question-sets/{question_set['id']}", headers=headers).json()
    assert saved["assembly_rules"][0]["count"] == 2 and saved["question_count"] == 0

    too_many = [{"question_type": "essay", "count": 2, "points": 10}]
    response = client.post(url, json={"rules": too_many}, headers=headers)
    assert response.status_code == 422
    assert response.json()["detail"] == "Not enough questions in the bank for the distribution"


def test_assemble_prefers_questions_not_in_other_sets(client, course, headers):
    questions = [create(client, course, headers, mc(question_text=f"Soal {i}")) for i in range(3)]
    filled_set(client, course, headers, questions[:2])
    question_set = create_set(client, course, headers, title="Paket baru")
    for _ in range(5):
        result = client.post(
            f"/api/v1/question-sets/{question_set['id']}/assemble",
            json={"rules": [{"question_type": "multiple_choice", "count": 2, "points": 1}]},
            headers=headers,
        ).json()
        assert result["items"][0]["question_id"] == questions[2]["id"]
        assert [item["used"] for item in result["items"]] == [False, True]


def test_exam_copies_questions_from_set(client, course, headers):
    first = create(client, course, headers, mc())
    second = create(client, course, headers, {**PAYLOADS["short_answer"], "accepted_answers": ["DROP TABLE nama"]})
    question_set = filled_set(client, course, headers, [first, second], points=(40, 60))
    exam = create_exam(client, course, headers, question_set)
    assert exam["question_set"] == {"id": question_set["id"], "title": "Paket Basis Data"}
    assert exam["course"]["study_program"] == "Program Studi Teknik Informatika"
    assert exam["lecturer_name"] == "Dr. Dosen Penguji"
    assert exam["question_count"] == 2 and exam["total_points"] == "100.00"
    assert exam["questions"][0]["options"][0] == {"content": "Primary key", "is_correct": True}
    assert exam["questions"][1]["accepted_answers"] == ["DROP TABLE nama"]

    client.put(f"/api/v1/questions/{first['id']}", json=mc(question_text="Diubah"), headers=headers)
    client.delete(f"/api/v1/questions/{second['id']}", headers=headers)
    exam = client.get(f"/api/v1/exams/{exam['id']}", headers=headers).json()
    assert exam["questions"][0]["question_text"] == "Kunci utama tabel disebut?"
    assert exam["questions"][1]["question_id"] is None

    synced = client.post(f"/api/v1/exams/{exam['id']}/sync-questions", headers=headers)
    assert synced.status_code == 200, synced.text
    assert [q["question_text"] for q in synced.json()["questions"]] == ["Diubah"]
    listed = client.get(f"/api/v1/courses/{course.id}/question-sets", headers=headers).json()
    assert listed[0]["exam_count"] == 1

    assert client.delete(f"/api/v1/question-sets/{question_set['id']}", headers=headers).status_code == 204
    exam = client.get(f"/api/v1/exams/{exam['id']}", headers=headers).json()
    assert exam["question_set"] is None and exam["question_count"] == 1
    response = client.post(f"/api/v1/exams/{exam['id']}/sync-questions", headers=headers)
    assert response.status_code == 422 and response.json()["detail"] == "Exam has no source question set"


def test_exam_requires_own_non_empty_set(client, db, course, headers, make_user, auth):
    url = f"/api/v1/courses/{course.id}/exams"
    empty = create_set(client, course, headers)
    response = client.post(url, json={**EXAM, "question_set_id": empty["id"]}, headers=headers)
    assert response.status_code == 422 and response.json()["detail"] == "Question set has no questions"
    assert client.post(url, json=EXAM, headers=headers).status_code == 422

    other = make_user(UserRole.LECTURER)
    db.add(UserCourse(user_id=other.id, course_id=course.id))
    db.flush()
    foreign = filled_set(client, course, auth(other))
    response = client.post(url, json={**EXAM, "question_set_id": foreign["id"]}, headers=headers)
    assert response.status_code == 422


def test_exam_crud(client, course, headers):
    exam = create_exam(client, course, headers)
    listed = client.get(f"/api/v1/courses/{course.id}/exams", headers=headers).json()
    assert [item["id"] for item in listed] == [exam["id"]]
    assert listed[0]["question_set"]["title"] == "Paket Basis Data"

    updated = client.put(
        f"/api/v1/exams/{exam['id']}",
        json={**EXAM, "title": "Kuis 1", "exam_type": "quiz", "starts_at": None, "ends_at": None},
        headers=headers,
    )
    assert updated.status_code == 200, updated.text
    assert updated.json()["exam_type"] == "quiz" and updated.json()["starts_at"] is None
    assert updated.json()["question_count"] == 1

    assert client.delete(f"/api/v1/exams/{exam['id']}", headers=headers).status_code == 204
    assert client.get(f"/api/v1/exams/{exam['id']}", headers=headers).status_code == 404


@pytest.mark.parametrize(
    "overrides",
    [
        {"ends_at": "2027-01-04T15:00:00+07:00"},
        {"ends_at": None},
        {"starts_at": "2027-01-04T15:30:00", "ends_at": "2027-01-04T17:00:00"},
        {"duration_minutes": 0},
        {"duration_minutes": 91},
        {"exam_type": "final"},
        {"title": "  "},
    ],
)
def test_exam_validation(client, course, headers, overrides):
    question_set = filled_set(client, course, headers)
    response = client.post(
        f"/api/v1/courses/{course.id}/exams",
        json={**EXAM, "question_set_id": question_set["id"], **overrides},
        headers=headers,
    )
    assert response.status_code == 422


def test_other_lecturer_cannot_see_exam(client, db, course, headers, make_user, auth):
    exam = create_exam(client, course, headers)
    other = make_user(UserRole.LECTURER)
    db.add(UserCourse(user_id=other.id, course_id=course.id))
    db.flush()
    other_headers = auth(other)
    assert client.get(f"/api/v1/exams/{exam['id']}", headers=other_headers).status_code == 404
    assert client.get(f"/api/v1/exams/{exam['id']}/participants", headers=other_headers).status_code == 404
    assert client.get(f"/api/v1/courses/{course.id}/exams", headers=other_headers).json() == []
    outsider = make_user(UserRole.LECTURER)
    assert client.get(f"/api/v1/courses/{course.id}/exams", headers=auth(outsider)).status_code == 404


def test_exam_classes_follow_period(client, db, course, headers, lecturer, make_user):
    class_a = add_class(db, lecturer, course, "3 D4 IT A")
    class_b = add_class(db, lecturer, course, "3 D4 IT B", index=1)
    upcoming = add_class(db, lecturer, course, "3 D4 IT A", year=2026, term=Term.ODD_SHORT)
    older = add_class(db, lecturer, course, "3 D4 IT A", year=2025, term=Term.EVEN)
    exam = create_exam(client, course, headers, class_ids=[str(class_b.id), str(class_a.id)])
    assert [c["name"] for c in exam["classes"]] == ["3 D4 IT A", "3 D4 IT B"]
    url = f"/api/v1/exams/{exam['id']}"

    def update(**overrides):
        return client.put(url, json={**EXAM, **overrides}, headers=headers)

    response = update(class_ids=[str(class_b.id), str(upcoming.id)])
    assert response.status_code == 422
    assert response.json()["detail"] == "class_ids must reference your classes of this course in the exam period"

    other = make_user(UserRole.LECTURER)
    db.add(UserCourse(user_id=other.id, course_id=course.id))
    db.flush()
    foreign = add_class(db, other, course, "3 D4 IT C", index=2)
    assert update(class_ids=[str(foreign.id)]).status_code == 422

    for year, term, cls in [(2026, "odd_short", upcoming), (2025, "even", older)]:
        rejected = update(academic_year=year, term=term, class_ids=[str(cls.id)])
        assert rejected.status_code == 422
        assert rejected.json()["detail"] == "class_ids must reference active classes"
    assert update(class_ids=[]).status_code == 422


def test_exam_keeps_classes_after_period_completed(client, db, course, headers, lecturer):
    older = add_class(db, lecturer, course, "3 D4 IT A", year=2025, term=Term.EVEN)
    exam = create_exam(client, course, headers)
    db.query(Exam).filter_by(id=exam["id"]).update({"academic_year": 2025, "term": Term.EVEN})
    db.query(ExamClass).filter_by(exam_id=exam["id"]).delete()
    db.add(ExamClass(exam_id=exam["id"], class_id=older.id))
    db.flush()
    payload = {**EXAM, "academic_year": 2025, "term": "even"}

    kept = client.put(f"/api/v1/exams/{exam['id']}", json={**payload, "class_ids": [str(older.id)]}, headers=headers)
    assert kept.status_code == 200, kept.text
    assert [c["id"] for c in kept.json()["classes"]] == [str(older.id)]
    response = client.post(
        f"/api/v1/courses/{course.id}/exams",
        json={**payload, "question_set_id": exam["question_set"]["id"], "class_ids": [str(older.id)]},
        headers=headers,
    )
    assert response.status_code == 422


def test_exam_participants(client, db, course, headers, lecturer, make_user):
    class_a = add_class(db, lecturer, course, "3 D4 IT A")
    class_b = add_class(db, lecturer, course, "3 D4 IT B", index=1)
    unused = add_class(db, lecturer, course, "3 D4 IT C", index=2)
    budi = make_user(UserRole.STUDENT, name="Budi", nrp="3124600002")
    ani = make_user(UserRole.STUDENT, name="Ani", nrp="3124600001")
    citra = make_user(UserRole.STUDENT, name="Citra", nrp="3124600000")
    dodi = make_user(UserRole.STUDENT, name="Dodi", nrp="3124600003")
    db.add_all(
        [
            ClassStudent(class_id=class_a.id, user_id=budi.id),
            ClassStudent(class_id=class_a.id, user_id=ani.id),
            ClassStudent(class_id=class_b.id, user_id=citra.id),
            ClassStudent(class_id=unused.id, user_id=dodi.id),
        ]
    )
    db.flush()
    exam = create_exam(client, course, headers)
    url = f"/api/v1/exams/{exam['id']}/participants"
    assert client.get(url, headers=headers).json() == []

    payload = {**EXAM, "class_ids": [str(class_a.id), str(class_b.id)]}
    client.put(f"/api/v1/exams/{exam['id']}", json=payload, headers=headers)
    rows = client.get(url, headers=headers).json()
    assert [(r["name"], r["nrp"], r["class_name"]) for r in rows] == [
        ("Ani", "3124600001", "3 D4 IT A"),
        ("Budi", "3124600002", "3 D4 IT A"),
        ("Citra", "3124600000", "3 D4 IT B"),
    ]
    assert rows[0]["class_id"] == str(class_a.id)


def test_upcoming_exams_across_courses(client, db, course, headers, make_user, auth):
    now = datetime.now(timezone.utc)

    def window(start_hours):
        start = now + timedelta(hours=start_hours)
        return {"starts_at": start.isoformat(), "ends_at": (start + timedelta(hours=2)).isoformat()}

    later = create_exam(client, course, headers, title="Nanti", **window(48))
    ongoing = create_exam(client, course, headers, title="Berlangsung", **window(-1))
    create_exam(client, course, headers, title="Belum dijadwalkan", starts_at=None, ends_at=None)
    create_exam(client, course, headers, title="Lampau", **window(-48))
    rows = client.get("/api/v1/me/upcoming-exams", headers=headers).json()
    assert [(r["id"], r["course"]["code"]) for r in rows] == [(ongoing["id"], "IF-501"), (later["id"], "IF-501")]
    assert rows[0]["classes"][0]["name"] == "3 D4 IT Z"
    other = make_user(UserRole.LECTURER)
    assert client.get("/api/v1/me/upcoming-exams", headers=auth(other)).json() == []


def test_class_exams(client, db, course, headers, lecturer, default_class, make_user, auth):
    other_class = add_class(db, lecturer, course, "3 D4 IT A")
    unscheduled = create_exam(client, course, headers, title="Kuis", starts_at=None, ends_at=None)
    scheduled = create_exam(client, course, headers)
    create_exam(client, course, headers, class_ids=[str(other_class.id)])
    url = f"/api/v1/me/classes/{default_class.id}/exams"
    assert [r["id"] for r in client.get(url, headers=headers).json()] == [unscheduled["id"], scheduled["id"]]
    other = make_user(UserRole.LECTURER)
    assert client.get(url, headers=auth(other)).status_code == 404


def _docx_text(content: bytes) -> str:
    doc = Document(BytesIO(content))
    parts = [p.text for p in doc.paragraphs]
    for table in doc.tables:
        for row in table.rows:
            for cell in row.cells:
                parts.extend(p.text for p in cell.paragraphs)
    return "\n".join(parts)


def test_document_docx_follows_template(client, db, course, headers, lecturer):
    first = create(client, course, headers, mc())
    second = create(client, course, headers, {**PAYLOADS["short_answer"], "accepted_answers": ["drop"]})
    exam = create_exam(client, course, headers, filled_set(client, course, headers, [first, second], points=(1, 2)))
    cls = add_class(db, lecturer, course, "3 D4 IT A")
    client.put(f"/api/v1/exams/{exam['id']}", json={**EXAM, "class_ids": [str(cls.id)]}, headers=headers)

    response = client.get(f"/api/v1/exams/{exam['id']}/document?format=docx", headers=headers)
    assert response.status_code == 200
    assert unquote(response.headers["content-disposition"]).endswith("UAS - Basis Data.docx")
    text = _docx_text(response.content)
    for expected in (
        "Ujian Akhir Semester Ganjil Tahun Akademik 2026/2027",
        "Program Studi Teknik Informatika",
        "Departemen Teknik Informatika dan Komputer",
        "POLITEKNIK ELEKTRONIKA NEGERI SURABAYA",
        "Dr. Dosen Penguji",
        "3 D4 IT A",
        "Tertutup",
        "90 menit (15.30–17.00)",
        "Senin, 4 Januari 2027",
        "Awali dengan membaca doa",
        "Kerjakan semua soal.",
        "(33,33%)",
        "(66,67%)",
        "A. Primary key",
        "Kerjakan dengan jujur",
    ):
        assert expected in text, expected
    assert "Kunci:" not in text and "KUNCI JAWABAN" not in text

    key = client.get(f"/api/v1/exams/{exam['id']}/document?format=docx&version=key", headers=headers)
    key_text = _docx_text(key.content)
    assert "KUNCI JAWABAN" in key_text
    assert "Kunci: A. Primary key" in key_text
    assert "Jawaban alternatif: drop" in key_text
    assert unquote(key.headers["content-disposition"]).endswith("UAS - Basis Data - Kunci Jawaban.docx")


def test_document_pdf_uses_conversion(client, course, headers):
    exam = create_exam(client, course, headers, exam_type="quiz", title="Kuis 1", starts_at=None, ends_at=None)
    response = client.get(f"/api/v1/exams/{exam['id']}/document", headers=headers)
    assert response.status_code == 200
    assert response.content == FAKE_PREVIEW
    assert response.headers["content-type"] == "application/pdf"
    assert unquote(response.headers["content-disposition"]).endswith("Kuis - Basis Data.pdf")


def test_document_heading_for_other_type_and_short_term(client, db, course, headers):
    exam = create_exam(client, course, headers, exam_type="other", title="Ujian Praktikum")
    db.query(Exam).filter_by(id=exam["id"]).update({"term": Term.EVEN_SHORT})
    db.flush()
    response = client.get(f"/api/v1/exams/{exam['id']}/document?format=docx", headers=headers)
    assert "Ujian Praktikum Semester Antara Genap Tahun Akademik 2026/2027" in _docx_text(response.content)


@pytest.mark.parametrize(
    "payload",
    [
        {**PAYLOADS["essay"], "accepted_answers": ["x"]},
        {**PAYLOADS["short_answer"], "accepted_answers": ["a", "A"]},
        {**PAYLOADS["short_answer"], "accepted_answers": [" "]},
        {**PAYLOADS["short_answer"], "accepted_answers": ["drop table"]},
        {**PAYLOADS["short_answer"], "accepted_answers": ["x" * 256]},
        {**PAYLOADS["short_answer"], "accepted_answers": [str(i) for i in range(11)]},
    ],
)
def test_accepted_answers_validation(client, course, headers, payload):
    response = client.post(f"/api/v1/courses/{course.id}/questions", json=payload, headers=headers)
    assert response.status_code == 422


def test_course_study_program_and_department(client, admin_headers):
    payload = {
        "code": "IF-777",
        "name": "Kecerdasan Buatan",
        "credits": 3,
        "category": "MW",
        "delivery_type": "theoretical",
        "study_program": " Program Studi Teknik Informatika ",
        "department": "",
    }
    created = client.post("/api/v1/courses", json=payload, headers=admin_headers).json()
    assert created["study_program"] == "Program Studi Teknik Informatika"
    assert created["department"] is None
    updated = client.patch(
        f"/api/v1/courses/{created['id']}", json={"department": "Departemen Teknik Informatika"}, headers=admin_headers
    ).json()
    assert updated["department"] == "Departemen Teknik Informatika"
    assert updated["study_program"] == "Program Studi Teknik Informatika"
