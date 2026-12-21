from datetime import datetime, timedelta, timezone

import pytest

from app.academic.models import Class, ClassStudent, Term, UserCourse
from app.exams import grading
from app.exams.models import Exam, ExamAttempt
from app.users.models import UserRole
from test_questions import PAYLOADS, create, mc
from test_topics import make_course


@pytest.fixture
def course(db):
    return make_course(db, "IF-601")


@pytest.fixture
def lecturer(db, make_user, course):
    user = make_user(UserRole.LECTURER)
    db.add(UserCourse(user_id=user.id, course_id=course.id))
    db.flush()
    return user


@pytest.fixture
def headers(auth, lecturer):
    return auth(lecturer)


@pytest.fixture
def klass(db, lecturer, course):
    assignment = db.query(UserCourse).filter_by(user_id=lecturer.id, course_id=course.id).one()
    cls = Class(user_course_id=assignment.id, class_index=0, name="3 D4 IT A", academic_year=2026, term=Term.ODD)
    db.add(cls)
    db.flush()
    return cls


@pytest.fixture
def student(db, make_user, klass):
    user = make_user(UserRole.STUDENT, name="Ani", nrp="3124600001")
    db.add(ClassStudent(class_id=klass.id, user_id=user.id))
    db.flush()
    return user


@pytest.fixture
def student_headers(auth, student):
    return auth(student)


def window(start_minutes=-10, length_minutes=120):
    start = datetime.now(timezone.utc) + timedelta(minutes=start_minutes)
    return {"starts_at": start.isoformat(), "ends_at": (start + timedelta(minutes=length_minutes)).isoformat()}


def make_exam(client, course, headers, klass, publish=True, essay=True, **overrides):
    questions = [
        create(client, course, headers, mc()),
        create(client, course, headers, PAYLOADS["true_false"]),
        create(client, course, headers, {**PAYLOADS["short_answer"], "accepted_answers": ["drop table nama_tabel"]}),
    ]
    if essay:
        questions.append(create(client, course, headers, PAYLOADS["essay"]))
    question_set = client.post(
        f"/api/v1/courses/{course.id}/question-sets", json={"title": "Paket"}, headers=headers
    ).json()
    items = [{"question_id": q["id"], "points": points} for q, points in zip(questions, (10, 10, 20, 60))]
    client.put(f"/api/v1/question-sets/{question_set['id']}/items", json={"items": items}, headers=headers)
    payload = {
        "title": "UTS Basis Data",
        "exam_type": "uts",
        "academic_year": 2026,
        "term": "odd",
        "nature": "closed",
        "duration_minutes": 60,
        "class_ids": [str(klass.id)],
        "question_set_id": question_set["id"],
        **window(),
        **overrides,
    }
    response = client.post(f"/api/v1/courses/{course.id}/exams", json=payload, headers=headers)
    assert response.status_code == 201, response.text
    exam = response.json()
    if publish:
        published = client.post(
            f"/api/v1/exams/{exam['id']}/publish",
            json={"show_answer_key": exam["show_answer_key"]},
            headers=headers,
        )
        assert published.status_code == 200, published.text
        exam = published.json()
    return exam


def start(client, exam, student_headers):
    response = client.post(f"/api/v1/student/exams/{exam['id']}/start", headers=student_headers)
    assert response.status_code == 201, response.text
    return response.json()


def save(client, attempt, question, student_headers, **answer):
    return client.put(
        f"/api/v1/student/attempts/{attempt['id']}/answers/{question['id']}", json=answer, headers=student_headers
    )


def end_exam(db, exam):
    past = datetime.now(timezone.utc) - timedelta(minutes=1)
    db.query(Exam).filter_by(id=exam["id"]).update({"ends_at": past, "starts_at": past - timedelta(hours=2)})
    db.query(ExamAttempt).filter_by(exam_id=exam["id"]).update({"deadline_at": past})
    db.flush()
    db.expire_all()


@pytest.mark.parametrize(
    "given, expected",
    [("  DROP   Table. ", "drop table"), ("“Ｄrop”", "“drop”"), ("(drop)", "drop"), (None, ""), ("", "")],
)
def test_normalize(given, expected):
    assert grading.normalize(given) == expected


def test_publish_rules(client, course, headers, klass):
    draft = make_exam(client, course, headers, klass, publish=False, starts_at=None, ends_at=None)
    assert draft["status"] == "draft"
    response = client.post(f"/api/v1/exams/{draft['id']}/publish", json={"show_answer_key": False}, headers=headers)
    assert response.status_code == 422
    assert response.json()["detail"] == "Exam must be scheduled before publishing"

    ended = make_exam(client, course, headers, klass, publish=False, **window(-180, 60))
    response = client.post(f"/api/v1/exams/{ended['id']}/publish", json={"show_answer_key": False}, headers=headers)
    assert response.json()["detail"] == "Exam schedule has already ended"

    exam = make_exam(client, course, headers, klass)
    assert exam["status"] == "published" and exam["attempt_count"] == 0
    assert client.post(f"/api/v1/exams/{exam['id']}/unpublish", headers=headers).json()["status"] == "draft"


def test_student_sees_published_exams_of_own_classes(client, db, course, headers, klass, student_headers, make_user, auth):
    exam = make_exam(client, course, headers, klass)
    make_exam(client, course, headers, klass, publish=False)

    rows = client.get("/api/v1/student/exams", headers=student_headers).json()
    assert [r["id"] for r in rows] == [exam["id"]]
    assert rows[0]["class_names"] == ["3 D4 IT A"]
    assert rows[0]["attempt"]["state"] == "not_started"
    assert rows[0]["course"]["code"] == "IF-601"
    assert client.get(f"/api/v1/student/exams?class_id={klass.id}", headers=student_headers).json()[0]["id"] == exam["id"]

    classes = client.get("/api/v1/student/classes", headers=student_headers).json()
    assert [c["id"] for c in classes] == [str(klass.id)]
    assert client.get(f"/api/v1/student/classes/{klass.id}", headers=student_headers).json()["status"] == "active"

    outsider = auth(make_user(UserRole.STUDENT))
    assert client.get(f"/api/v1/student/exams/{exam['id']}", headers=outsider).status_code == 404
    assert client.post(f"/api/v1/student/exams/{exam['id']}/start", headers=outsider).status_code == 404
    assert client.get(f"/api/v1/student/classes/{klass.id}", headers=outsider).status_code == 404
    assert client.get("/api/v1/student/exams", headers=headers).status_code == 403


def test_start_only_once_inside_window(client, course, headers, klass, student_headers):
    later = make_exam(client, course, headers, klass, **window(30))
    response = client.post(f"/api/v1/student/exams/{later['id']}/start", headers=student_headers)
    assert response.status_code == 409
    assert response.json()["detail"] == "Exam is not open"

    exam = make_exam(client, course, headers, klass)
    attempt = start(client, exam, student_headers)
    assert "is_correct" not in str(attempt) and "answer_key" not in str(attempt)
    assert [q["question_type"] for q in attempt["questions"]] == ["multiple_choice", "true_false", "short_answer", "essay"]
    assert attempt["questions"][0]["options"] == ["Primary key", "Foreign key", "Index"]
    deadline = datetime.fromisoformat(attempt["deadline_at"])
    assert timedelta(minutes=59) < deadline - datetime.now(timezone.utc) <= timedelta(minutes=60)

    again = client.post(f"/api/v1/student/exams/{exam['id']}/start", headers=student_headers)
    assert again.status_code == 409
    resumed = client.get(f"/api/v1/student/exams/{exam['id']}/attempt", headers=student_headers).json()
    assert resumed["id"] == attempt["id"]
    detail = client.get(f"/api/v1/student/exams/{exam['id']}", headers=student_headers).json()
    assert detail["attempt"]["state"] == "in_progress"


def test_deadline_is_capped_by_exam_end(client, course, headers, klass, student_headers):
    exam = make_exam(client, course, headers, klass, **window(-100, 120))
    attempt = start(client, exam, student_headers)
    assert attempt["deadline_at"] == client.get(f"/api/v1/exams/{exam['id']}", headers=headers).json()["ends_at"]


def test_answers_are_saved_validated_and_graded(client, db, course, headers, klass, student_headers):
    exam = make_exam(client, course, headers, klass)
    attempt = start(client, exam, student_headers)
    mc_q, tf_q, short_q, essay_q = attempt["questions"]

    assert save(client, attempt, mc_q, student_headers, selected_position=4).status_code == 422
    assert save(client, attempt, tf_q, student_headers, answer_text="benar").status_code == 422
    assert save(client, attempt, short_q, student_headers, selected_position=1).status_code == 422
    assert save(client, attempt, mc_q, student_headers, selected_position=1).status_code == 204
    assert save(client, attempt, tf_q, student_headers, answer_text="false").status_code == 204
    assert save(client, attempt, short_q, student_headers, answer_text=" Drop  table nama_tabel. ").status_code == 204
    assert save(client, attempt, essay_q, student_headers, answer_text="3NF tanpa dependensi transitif").status_code == 204
    resumed = client.get(f"/api/v1/student/exams/{exam['id']}/attempt", headers=student_headers).json()
    assert resumed["questions"][0]["selected_position"] == 1

    violations = client.post(f"/api/v1/student/attempts/{attempt['id']}/violations", headers=student_headers)
    assert violations.json() == {"violation_count": 1}

    assert client.post(f"/api/v1/student/attempts/{attempt['id']}/submit", headers=student_headers).status_code == 204
    assert save(client, attempt, mc_q, student_headers, selected_position=2).status_code == 409
    assert client.post(f"/api/v1/student/attempts/{attempt['id']}/submit", headers=student_headers).status_code == 409
    assert client.get(f"/api/v1/student/exams/{exam['id']}/attempt", headers=student_headers).status_code == 409

    review = client.get(f"/api/v1/exams/{exam['id']}/attempts/{attempt['id']}", headers=headers).json()
    assert [(a["status"], a["method"], a["score"]) for a in review["answers"]] == [
        ("auto_graded", "key", "10.00"),
        ("auto_graded", "key", "0.00"),
        ("auto_graded", "alternative", "20.00"),
        ("needs_review", None, None),
    ]
    assert review["score"] == "30.00" and review["total_points"] == "100.00"
    assert review["violation_count"] == 1
    assert [a["ai"] is None for a in review["answers"]] == [True, True, True, False]
    assert review["answers"][3]["ai"] == {
        "suggested_score": "48.00",
        "llm_score": 4,
        "keyword_score": None,
        "matched_keywords": [],
        "reason": "Konsep utama benar, contoh kurang.",
        "error_message": None,
    }

    participants = client.get(f"/api/v1/exams/{exam['id']}/participants", headers=headers).json()
    assert participants[0]["state"] == "submitted"
    assert participants[0]["pending_review"] == 1
    assert participants[0]["violation_count"] == 1


def test_overdue_attempt_is_closed_when_read(client, db, course, headers, klass, student_headers):
    exam = make_exam(client, course, headers, klass)
    attempt = start(client, exam, student_headers)
    save(client, attempt, attempt["questions"][0], student_headers, selected_position=1)
    past = datetime.now(timezone.utc) - timedelta(seconds=5)
    db.query(ExamAttempt).filter_by(id=attempt["id"]).update({"deadline_at": past})
    db.flush()
    db.expire_all()

    assert save(client, attempt, attempt["questions"][1], student_headers, answer_text="true").status_code == 409
    row = db.get(ExamAttempt, attempt["id"])
    assert row.submitted_at == past
    participant = client.get(f"/api/v1/exams/{exam['id']}/participants", headers=headers).json()[0]
    assert participant["state"] == "submitted" and participant["score"] == "10.00"


def test_startup_closes_overdue_attempts(client, db, course, headers, klass, student_headers):
    exam = make_exam(client, course, headers, klass)
    attempt = start(client, exam, student_headers)
    db.query(ExamAttempt).filter_by(id=attempt["id"]).update({"deadline_at": datetime.now(timezone.utc)})
    db.flush()
    db.expire_all()
    grading.close_overdue_on_startup()
    assert db.get(ExamAttempt, attempt["id"]).submitted_at is not None


def test_participants_states(client, db, course, headers, klass, student, student_headers, make_user):
    other = make_user(UserRole.STUDENT, name="Budi", nrp="3124600002")
    db.add(ClassStudent(class_id=klass.id, user_id=other.id))
    db.flush()
    exam = make_exam(client, course, headers, klass)
    start(client, exam, student_headers)
    rows = client.get(f"/api/v1/exams/{exam['id']}/participants", headers=headers).json()
    assert [(r["name"], r["state"], r["score"]) for r in rows] == [("Ani", "in_progress", None), ("Budi", "not_started", None)]


def test_exam_is_locked_after_attempts(client, db, course, headers, klass, student, student_headers, admin_headers):
    exam = make_exam(client, course, headers, klass)
    start(client, exam, student_headers)
    detail = client.get(f"/api/v1/exams/{exam['id']}", headers=headers).json()
    assert detail["attempt_count"] == 1
    url = f"/api/v1/exams/{exam['id']}"
    payload = {
        key: detail[key]
        for key in ("title", "exam_type", "academic_year", "term", "nature", "starts_at", "ends_at", "duration_minutes")
    }
    for response in (
        client.put(url, json={**payload, "class_ids": [str(klass.id)]}, headers=headers),
        client.post(f"{url}/sync-questions", headers=headers),
        client.post(f"{url}/unpublish", headers=headers),
        client.delete(url, headers=headers),
    ):
        assert response.status_code == 409
        assert response.json()["detail"] == "Exam already has attempts"
    assert client.delete(f"/api/v1/users/{student.id}", headers=admin_headers).status_code == 409


def test_results_are_visible_once_everything_is_reviewed(client, db, course, headers, klass, student_headers):
    exam = make_exam(client, course, headers, klass, show_answer_key=True)
    assert exam["show_answer_key"] is True
    attempt = start(client, exam, student_headers)
    save(client, attempt, attempt["questions"][0], student_headers, selected_position=1)
    review_url = f"/api/v1/exams/{exam['id']}/attempts/{attempt['id']}"
    essay = client.get(review_url, headers=headers).json()["answers"][3]
    grade_url = f"{review_url}/answers/{essay['id']}"
    assert client.put(grade_url, json={"score": 50}, headers=headers).json()["detail"] == "Attempt has not been submitted"

    end_exam(db, exam)
    blank = client.get(review_url, headers=headers).json()["answers"][3]
    assert blank["status"] == "needs_review"
    assert (blank["ai"]["llm_score"], blank["ai"]["suggested_score"], blank["ai"]["reason"]) == (0, "0.00", "Jawaban kosong.")
    assert client.get(f"/api/v1/student/exams/{exam['id']}/result", headers=student_headers).status_code == 409
    summary = client.get(f"/api/v1/student/exams/{exam['id']}", headers=student_headers).json()
    assert summary["results_published"] is False and summary["attempt"]["score"] is None

    assert client.put(grade_url, json={"score": 61}, headers=headers).status_code == 422
    choice_url = f"{review_url}/answers/{client.get(review_url, headers=headers).json()['answers'][0]['id']}"
    changed = client.put(choice_url, json={"score": 5, "feedback": "Abaikan"}, headers=headers).json()["answers"][0]
    assert (changed["score"], changed["status"], changed["method"]) == ("5.00", "reviewed", "manual")
    assert changed["feedback"] is None
    graded = client.put(grade_url, json={"score": 45.5, "feedback": " Kurang contoh. "}, headers=headers).json()
    assert (graded["answers"][3]["status"], graded["answers"][3]["method"]) == ("reviewed", "manual")
    assert graded["answers"][3]["feedback"] == "Kurang contoh."
    assert graded["score"] == "50.50"
    assert "results_published_at" not in client.get(f"/api/v1/exams/{exam['id']}", headers=headers).json()
    assert client.post(f"/api/v1/exams/{exam['id']}/publish-results", headers=headers).status_code == 404

    result = client.get(f"/api/v1/student/exams/{exam['id']}/result", headers=student_headers).json()
    assert result["score"] == "50.50" and result["total_points"] == "100.00"
    assert result["answers"][0]["options"][0] and "answer_key" not in result["answers"][2]
    assert "score" not in result["answers"][0] and "feedback" not in result["answers"][3]
    assert result["show_answer_key"] is True and result["answer_key_available"] is True
    key = result["answer_key"]
    assert key[0]["question"]["options"][0]["is_correct"] is True
    assert key[2]["question"]["answer_key"] == "DROP TABLE"
    assert key[3]["question"]["rubric"] is None and key[3]["ai"] is None
    db.query(Exam).filter_by(id=exam["id"]).update({"show_answer_key": False})
    db.flush()
    db.expire_all()
    hidden = client.get(f"/api/v1/student/exams/{exam['id']}/result", headers=student_headers).json()
    assert hidden["answer_key_available"] is False and hidden["answer_key"] == []
    summary = client.get(f"/api/v1/student/exams/{exam['id']}", headers=student_headers).json()
    assert summary["results_published"] is True and summary["attempt"]["score"] == "50.50"


def test_results_without_essay_are_visible_after_submit(client, db, course, headers, klass, student_headers):
    exam = make_exam(client, course, headers, klass, essay=False, show_answer_key=True)
    attempt = start(client, exam, student_headers)
    save(client, attempt, attempt["questions"][0], student_headers, selected_position=1)
    detail_url = f"/api/v1/student/exams/{exam['id']}"
    summary = client.get(detail_url, headers=student_headers).json()
    assert summary["results_published"] is False and summary["attempt"]["score"] is None
    assert client.get(f"{detail_url}/result", headers=student_headers).status_code == 404

    client.post(f"/api/v1/student/attempts/{attempt['id']}/submit", headers=student_headers)
    summary = client.get(detail_url, headers=student_headers).json()
    assert summary["results_published"] is True and summary["attempt"]["score"] == "10.00"
    result = client.get(f"{detail_url}/result", headers=student_headers).json()
    assert result["score"] == "10.00" and result["total_points"] == "40.00"
    assert result["show_answer_key"] is True and result["answer_key_available"] is False
    assert result["answer_key"] == []
    end_exam(db, exam)
    assert client.get(detail_url, headers=student_headers).json()["answer_key_available"] is True
    assert len(client.get(f"{detail_url}/result", headers=student_headers).json()["answer_key"]) == 3


def test_other_lecturer_cannot_review(client, db, course, headers, klass, student_headers, make_user, auth):
    exam = make_exam(client, course, headers, klass)
    attempt = start(client, exam, student_headers)
    other = make_user(UserRole.LECTURER)
    db.add(UserCourse(user_id=other.id, course_id=course.id))
    db.flush()
    response = client.get(f"/api/v1/exams/{exam['id']}/attempts/{attempt['id']}", headers=auth(other))
    assert response.status_code == 404
