from datetime import date

import pytest
from sqlalchemy import text

from app.academic.models import Term, class_label
from app.academic.period import auto_period, class_status
from app.users.models import UserRole

COURSE = {
    "code": "IF-101",
    "name": "Pemrograman Web",
    "credits": 3,
    "category": "MPI",
    "delivery_type": "theoretical",
}


@pytest.fixture
def course(client, admin_headers):
    res = client.post("/api/v1/courses", headers=admin_headers, json=COURSE)
    assert res.status_code == 201
    return res.json()


@pytest.fixture
def assignment(client, admin_headers, make_user, course):
    lecturer = make_user(UserRole.LECTURER)
    res = client.post(
        f"/api/v1/courses/{course['id']}/lecturers",
        headers=admin_headers,
        json={"user_id": str(lecturer.id)},
    )
    assert res.status_code == 201
    return res.json()


def new_class(client, headers, assignment, year=2026, term="odd"):
    return client.post(
        "/api/v1/classes",
        headers=headers,
        json={
            "course_id": assignment["course_id"],
            "lecturer_id": assignment["user"]["id"],
            "academic_year": year,
            "term": term,
        },
    )


def test_course_crud(client, admin_headers, course):
    assert course["description"] is None
    url = f"/api/v1/courses/{course['id']}"

    res = client.patch(url, headers=admin_headers, json={"description": "Dasar web"})
    assert res.status_code == 200
    assert res.json()["description"] == "Dasar web"

    res = client.patch(url, headers=admin_headers, json={"description": None})
    assert res.status_code == 200
    assert res.json()["description"] is None
    for field in ("code", "name", "credits", "category", "delivery_type"):
        assert client.patch(url, headers=admin_headers, json={field: None}).status_code == 422

    assert client.delete(url, headers=admin_headers).status_code == 204
    assert client.get(url, headers=admin_headers).status_code == 404


def test_course_duplicate_code(client, admin_headers, course):
    res = client.post("/api/v1/courses", headers=admin_headers, json=COURSE)
    assert res.status_code == 409

    other = client.post(
        "/api/v1/courses", headers=admin_headers, json={**COURSE, "code": "IF-102"}
    ).json()
    res = client.patch(
        f"/api/v1/courses/{other['id']}", headers=admin_headers, json={"code": "IF-101"}
    )
    assert res.status_code == 409


def test_assign_lecturer(client, admin_headers, course, assignment):
    url = f"/api/v1/courses/{course['id']}/lecturers"
    lecturer_id = assignment["user"]["id"]

    again = client.post(url, headers=admin_headers, json={"user_id": lecturer_id})
    assert again.status_code == 409

    listed = client.get(url, headers=admin_headers).json()
    assert [a["user"]["id"] for a in listed] == [lecturer_id]


def test_assign_non_lecturer_rejected(client, admin_headers, make_user, course):
    student = make_user(UserRole.STUDENT)
    res = client.post(
        f"/api/v1/courses/{course['id']}/lecturers",
        headers=admin_headers,
        json={"user_id": str(student.id)},
    )
    assert res.status_code == 400


def test_unassign_lecturer_deletes_its_classes(client, admin_headers, course, assignment):
    cls = new_class(client, admin_headers, assignment).json()

    res = client.delete(
        f"/api/v1/courses/{course['id']}/lecturers/{assignment['user']['id']}",
        headers=admin_headers,
    )

    assert res.status_code == 204
    assert client.get(f"/api/v1/classes/{cls['id']}", headers=admin_headers).status_code == 404


def test_create_class(client, db, admin_headers, assignment):
    new_class(client, admin_headers, assignment)
    res = new_class(client, admin_headers, assignment)

    assert res.status_code == 201
    body = res.json()
    assert body["name"] == "Pemrograman Web - Class B"
    assert body["status"] == "active"
    stored = db.execute(text("SELECT term FROM classes WHERE id = :id"), {"id": body["id"]}).one()
    assert tuple(stored) == ("odd",)


def test_class_letter_increments_per_lecturer_course_period(
    client, admin_headers, make_user, assignment
):
    letters = lambda *args, **kw: new_class(client, admin_headers, *args, **kw).json()["name"][-1]
    assert letters(assignment) == "A"
    second = new_class(client, admin_headers, assignment).json()
    assert second["name"].endswith("Class B")
    assert letters(assignment, term="even") == "A"
    assert letters(assignment, year=2027) == "A"

    other = {"course_id": assignment["course_id"], "user": {"id": str(make_user(UserRole.LECTURER).id)}}
    assert letters(other) == "A"

    client.delete(f"/api/v1/classes/{second['id']}", headers=admin_headers)
    assert letters(assignment) == "B"
    assert letters(assignment) == "C"


def test_create_class_assigns_unassigned_lecturer(client, admin_headers, make_user, course):
    lecturer = make_user(UserRole.LECTURER)
    res = new_class(client, admin_headers, {"course_id": course["id"], "user": {"id": str(lecturer.id)}})

    assert res.status_code == 201
    assert res.json()["lecturer"]["id"] == str(lecturer.id)
    lecturers = client.get(f"/api/v1/courses/{course['id']}/lecturers", headers=admin_headers).json()
    assert [item["user"]["id"] for item in lecturers] == [str(lecturer.id)]


def test_update_class_into_existing_period_conflicts(client, admin_headers, assignment):
    new_class(client, admin_headers, assignment, term="odd")
    even = new_class(client, admin_headers, assignment, term="even").json()

    res = client.patch(
        f"/api/v1/classes/{even['id']}", headers=admin_headers, json={"term": "odd"}
    )
    assert res.status_code == 409


def test_update_class_rejects_null_required_fields(client, admin_headers, assignment):
    cls = new_class(client, admin_headers, assignment).json()
    url = f"/api/v1/classes/{cls['id']}"
    for field in ("academic_year", "term"):
        assert client.patch(url, headers=admin_headers, json={field: None}).status_code == 422
    res = client.patch(url, headers=admin_headers, json={"room": None})
    assert res.status_code == 200


def test_create_class_rejects_unknown_course_or_non_lecturer(
    client, admin_headers, make_user, assignment
):
    missing = "00000000-0000-0000-0000-000000000000"
    unknown_course = {"course_id": missing, "user": assignment["user"]}
    assert new_class(client, admin_headers, unknown_course).status_code == 400
    student = {"course_id": assignment["course_id"], "user": {"id": str(make_user(UserRole.STUDENT).id)}}
    assert new_class(client, admin_headers, student).status_code == 400
    unknown_lecturer = {"course_id": assignment["course_id"], "user": {"id": missing}}
    assert new_class(client, admin_headers, unknown_lecturer).status_code == 400


def test_import_courses(client, admin_headers, course):
    rows = [
        {"line": 2, "code": " IF-201 ", "name": "Basis Data", "credits": "3", "category": "mw", "delivery_type": "Practicum", "description": " Dasar SQL ", "study_program": " D4 Teknik Informatika ", "department": " "},
        {"line": 3, "code": "IF-202", "name": "Jaringan", "credits": "2", "category": "MPI", "delivery_type": "theoretical"},
        {"line": 4, "code": "", "name": "Tanpa Kode", "credits": "2", "category": "MW", "delivery_type": "theoretical"},
        {"line": 5, "code": "IF-203", "name": "", "credits": "2", "category": "MW", "delivery_type": "theoretical"},
        {"line": 6, "code": "IF-204", "name": "SKS Salah", "credits": "dua", "category": "MW", "delivery_type": "theoretical"},
        {"line": 7, "code": "IF-205", "name": "Kategori Salah", "credits": "2", "category": "XX", "delivery_type": "theoretical"},
        {"line": 8, "code": "IF-206", "name": "Jenis Salah", "credits": "2", "category": "MW", "delivery_type": "teori"},
        {"line": 9, "code": "IF-201", "name": "Ganda", "credits": "2", "category": "MW", "delivery_type": "theoretical"},
        {"line": 10, "code": COURSE["code"], "name": "Sudah Ada", "credits": "2", "category": "MW", "delivery_type": "theoretical"},
    ]
    res = client.post("/api/v1/courses/import", headers=admin_headers, json={"rows": rows})

    assert res.status_code == 200
    created = res.json()["created"]
    assert [(c["code"], c["category"], c["delivery_type"], c["description"]) for c in created] == [
        ("IF-201", "MW", "practicum", "Dasar SQL"),
        ("IF-202", "MPI", "theoretical", None),
    ]
    assert [(c["study_program"], c["department"]) for c in created] == [("D4 Teknik Informatika", None), (None, None)]
    assert res.json()["skipped"] == [
        {"line": 4, "reason": "missing_code"},
        {"line": 5, "reason": "missing_name"},
        {"line": 6, "reason": "invalid_credits"},
        {"line": 7, "reason": "invalid_category"},
        {"line": 8, "reason": "invalid_delivery_type"},
        {"line": 9, "reason": "duplicate_in_file"},
        {"line": 10, "reason": "code_exists"},
    ]


def test_import_courses_limits_and_access(client, admin_headers, make_user, auth):
    assert client.post("/api/v1/courses/import", headers=admin_headers, json={"rows": []}).status_code == 422
    res = client.post(
        "/api/v1/courses/import",
        headers=auth(make_user(UserRole.LECTURER)),
        json={"rows": [{"line": 1, "code": "X"}]},
    )
    assert res.status_code == 403


@pytest.mark.parametrize("index, label", [(0, "A"), (25, "Z"), (26, "AA"), (27, "AB")])
def test_class_label(index, label):
    assert class_label(index) == label


def test_course_list_includes_lecturers(client, admin_headers, course, assignment):
    courses = client.get("/api/v1/courses", headers=admin_headers).json()
    listed = next(c for c in courses if c["id"] == course["id"])
    assert [lecturer["id"] for lecturer in listed["lecturers"]] == [assignment["user"]["id"]]


def test_class_includes_course_lecturer_and_count(client, admin_headers, course, assignment):
    created = new_class(client, admin_headers, assignment).json()
    assert created["course"] == {"id": course["id"], "code": course["code"], "name": course["name"]}
    assert created["lecturer"]["id"] == assignment["user"]["id"]
    assert created["student_count"] == 0


def test_class_students_lifecycle(client, admin_headers, make_user, assignment):
    cls = new_class(client, admin_headers, assignment).json()
    url = f"/api/v1/classes/{cls['id']}/students"
    first, second = make_user(UserRole.STUDENT), make_user(UserRole.STUDENT)
    lecturer = make_user(UserRole.LECTURER)

    res = client.post(
        url,
        headers=admin_headers,
        json={"nrps": [f" {first.nrp} ", first.nrp, second.nrp, "0000000000", lecturer.nip, ""]},
    )
    assert res.status_code == 200
    body = res.json()
    assert sorted(entry["user"]["nrp"] for entry in body["added"]) == sorted([first.nrp, second.nrp])
    assert body["already_enrolled"] == []
    assert body["not_found"] == ["0000000000", lecturer.nip]

    again = client.post(url, headers=admin_headers, json={"nrps": [first.nrp]}).json()
    assert again["added"] == [] and again["already_enrolled"] == [first.nrp]

    listed = client.get(url, headers=admin_headers).json()
    assert [entry["user"]["nrp"] for entry in listed] == sorted([first.nrp, second.nrp])
    detail = client.get(f"/api/v1/classes/{cls['id']}", headers=admin_headers).json()
    assert detail["student_count"] == 2

    assert client.delete(f"{url}/{first.id}", headers=admin_headers).status_code == 204
    assert client.delete(f"{url}/{first.id}", headers=admin_headers).status_code == 404
    assert len(client.get(url, headers=admin_headers).json()) == 1


@pytest.mark.parametrize("nrps", [[], ["  ", ""]])
def test_add_class_students_requires_nrp(client, admin_headers, assignment, nrps):
    cls = new_class(client, admin_headers, assignment).json()
    res = client.post(
        f"/api/v1/classes/{cls['id']}/students", headers=admin_headers, json={"nrps": nrps}
    )
    assert res.status_code == 422


def test_class_students_unknown_class(client, admin_headers):
    url = "/api/v1/classes/00000000-0000-0000-0000-000000000000/students"
    assert client.get(url, headers=admin_headers).status_code == 404
    assert client.post(url, headers=admin_headers, json={"nrps": ["1"]}).status_code == 404


def test_admin_summary(client, admin_headers, make_user, assignment):
    make_user(UserRole.STUDENT)
    active = new_class(client, admin_headers, assignment).json()
    done = new_class(client, admin_headers, assignment, year=2025, term="even").json()

    summary = client.get("/api/v1/admin/summary", headers=admin_headers).json()
    assert summary == {
        "lecturers": 1,
        "students": 1,
        "courses": 1,
        "classes": 2,
        "active_classes": 1,
    }
    assert active["status"] == "active"
    assert done["status"] == "completed"


@pytest.mark.parametrize(
    "day, expected",
    [
        (date(2026, 8, 1), (2026, Term.ODD)),
        (date(2026, 12, 31), (2026, Term.ODD)),
        (date(2027, 1, 15), (2026, Term.ODD_SHORT)),
        (date(2027, 2, 1), (2026, Term.EVEN)),
        (date(2027, 6, 30), (2026, Term.EVEN)),
        (date(2027, 7, 10), (2026, Term.EVEN_SHORT)),
    ],
)
def test_auto_period(day, expected):
    assert auto_period(day) == expected


def test_class_status_follows_term_order():
    current = (2026, Term.ODD_SHORT)
    assert class_status(2026, Term.ODD_SHORT, current) == "active"
    assert class_status(2026, Term.ODD, current) == "completed"
    assert class_status(2025, Term.EVEN_SHORT, current) == "completed"
    assert class_status(2026, Term.EVEN, current) == "upcoming"
    assert class_status(2027, Term.ODD, current) == "upcoming"


CALENDAR = "/api/v1/admin/academic-calendar"
DEFAULT_STARTS = {
    "odd": "2026-08-01",
    "odd_short": "2027-01-01",
    "even": "2027-02-01",
    "even_short": "2027-07-01",
}


def starts_of(body):
    return {p["term"]: p["start_date"] for p in body["periods"]}


def test_academic_calendar_defaults(client, admin_headers):
    body = client.get(CALENDAR, headers=admin_headers).json()
    assert body["academic_year"] == 2026
    assert body["current_academic_year"] == 2026
    assert body["earliest_start"] == "2026-07-02"
    assert body["next_year_start"] == "2027-08-01"
    assert starts_of(body) == DEFAULT_STARTS
    assert [p["current"] for p in body["periods"]] == [True, False, False, False]
    assert not any(p["custom"] for p in body["periods"])

    other = client.get(CALENDAR, headers=admin_headers, params={"academic_year": 2027}).json()
    assert other["academic_year"] == 2027
    assert starts_of(other)["odd"] == "2027-08-01"
    assert not any(p["current"] for p in other["periods"])


def test_saving_calendar_moves_current_period(client, auth, admin_headers, make_user, assignment):
    cls = new_class(client, admin_headers, assignment).json()
    short = new_class(client, admin_headers, assignment, term="odd_short").json()
    status_of = lambda item: client.get(f"/api/v1/classes/{item['id']}", headers=admin_headers).json()["status"]

    res = client.put(f"{CALENDAR}/2026", headers=admin_headers, json={**DEFAULT_STARTS, "odd_short": "2026-12-24"})
    assert res.status_code == 200
    assert starts_of(res.json())["odd_short"] == "2026-12-24"
    assert [p["custom"] for p in res.json()["periods"]] == [False, True, False, False]
    assert status_of(cls) == "active"

    res = client.put(f"{CALENDAR}/2026", headers=admin_headers, json={**DEFAULT_STARTS, "odd_short": "2026-12-18"})
    assert [p["current"] for p in res.json()["periods"]] == [False, True, False, False]
    assert status_of(cls) == "completed"
    assert status_of(short) == "active"
    assert client.get("/api/v1/admin/summary", headers=admin_headers).json()["active_classes"] == 1
    current = client.get("/api/v1/academic-period", headers=auth(make_user(UserRole.STUDENT))).json()
    assert current == {
        "academic_year": 2026,
        "term": "odd_short",
        "start_date": "2026-12-18",
        "next_academic_year": 2026,
        "next_term": "even",
        "next_start_date": "2027-02-01",
    }

    res = client.put(f"{CALENDAR}/2026", headers=admin_headers, json=DEFAULT_STARTS)
    assert not any(p["custom"] for p in res.json()["periods"])
    assert status_of(cls) == "active"


def test_saving_defaults_leaves_no_rows(client, admin_headers, db):
    client.put(f"{CALENDAR}/2026", headers=admin_headers, json={**DEFAULT_STARTS, "even": "2027-02-10"})
    client.put(f"{CALENDAR}/2026", headers=admin_headers, json=DEFAULT_STARTS)
    assert db.execute(text("SELECT count(*) FROM academic_period_starts")).scalar() == 0


@pytest.mark.parametrize(
    "changes",
    [
        {"odd_short": "2027-02-05"},
        {"even": "2027-01-01"},
        {"odd": "2026-07-01"},
        {"even_short": "2027-08-01"},
        {"odd": None},
    ],
)
def test_calendar_rejects_invalid_order(client, admin_headers, changes):
    res = client.put(f"{CALENDAR}/2026", headers=admin_headers, json={**DEFAULT_STARTS, **changes})
    assert res.status_code == 422


def test_completed_periods_cannot_be_rescheduled(client, admin_headers):
    res = client.put(f"{CALENDAR}/2026", headers=admin_headers, json={**DEFAULT_STARTS, "odd_short": "2026-12-10"})
    assert res.status_code == 200
    moved = {**DEFAULT_STARTS, "odd_short": "2026-12-10", "odd": "2026-08-05"}
    assert client.put(f"{CALENDAR}/2026", headers=admin_headers, json=moved).status_code == 422
    previous = client.get(CALENDAR, headers=admin_headers, params={"academic_year": 2025}).json()
    starts = {**starts_of(previous), "even": "2026-02-10"}
    assert client.put(f"{CALENDAR}/2025", headers=admin_headers, json=starts).status_code == 422


def test_academic_period_permissions(client, auth, make_user):
    headers = auth(make_user(UserRole.LECTURER))
    assert client.get(CALENDAR, headers=headers).status_code == 403
    assert client.get("/api/v1/academic-period", headers=headers).status_code == 200
    assert client.get("/api/v1/academic-period").status_code == 401
