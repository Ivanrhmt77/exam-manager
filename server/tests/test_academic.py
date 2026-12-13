import pytest
from sqlalchemy import text

from app.academic.router import class_label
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


def new_class(client, headers, user_course_id, class_index=0, year=2026, term="odd"):
    return client.post(
        "/api/v1/classes",
        headers=headers,
        json={
            "user_course_id": user_course_id,
            "class_index": class_index,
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
    cls = new_class(client, admin_headers, assignment["id"]).json()

    res = client.delete(
        f"/api/v1/courses/{course['id']}/lecturers/{assignment['user']['id']}",
        headers=admin_headers,
    )

    assert res.status_code == 204
    assert client.get(f"/api/v1/classes/{cls['id']}", headers=admin_headers).status_code == 404


def test_create_class(client, db, admin_headers, assignment):
    res = new_class(client, admin_headers, assignment["id"], class_index=1)

    assert res.status_code == 201
    body = res.json()
    assert body["name"] == "Pemrograman Web - Class B"
    assert body["status"] == "active"
    stored = db.execute(
        text("SELECT term, status FROM classes WHERE id = :id"), {"id": body["id"]}
    ).one()
    assert tuple(stored) == ("odd", "active")


def test_class_unique_per_period(client, admin_headers, assignment):
    uc = assignment["id"]
    assert new_class(client, admin_headers, uc).status_code == 201
    assert new_class(client, admin_headers, uc).status_code == 409
    assert new_class(client, admin_headers, uc, term="even").status_code == 201
    assert new_class(client, admin_headers, uc, year=2027).status_code == 201


def test_update_class_into_existing_period_conflicts(client, admin_headers, assignment):
    uc = assignment["id"]
    new_class(client, admin_headers, uc, term="odd")
    even = new_class(client, admin_headers, uc, term="even").json()

    res = client.patch(
        f"/api/v1/classes/{even['id']}", headers=admin_headers, json={"term": "odd"}
    )
    assert res.status_code == 409


def test_update_class_rejects_null_required_fields(client, admin_headers, assignment):
    cls = new_class(client, admin_headers, assignment["id"]).json()
    url = f"/api/v1/classes/{cls['id']}"
    for field in ("academic_year", "term", "status"):
        assert client.patch(url, headers=admin_headers, json={field: None}).status_code == 422
    res = client.patch(url, headers=admin_headers, json={"room": None})
    assert res.status_code == 200


def test_create_class_unknown_assignment(client, admin_headers):
    res = new_class(client, admin_headers, "00000000-0000-0000-0000-000000000000")
    assert res.status_code == 400


@pytest.mark.parametrize("index, label", [(0, "A"), (25, "Z"), (26, "AA"), (27, "AB")])
def test_class_label(index, label):
    assert class_label(index) == label

