import pytest

from app.users.models import UserRole
from test_academic import COURSE, new_class


def assign(client, headers, course_id, lecturer):
    res = client.post(
        f"/api/v1/courses/{course_id}/lecturers",
        headers=headers,
        json={"user_id": str(lecturer.id)},
    )
    assert res.status_code == 201
    return res.json()


@pytest.fixture
def setup(client, admin_headers, make_user):
    own, other = make_user(UserRole.LECTURER), make_user(UserRole.LECTURER)
    course = client.post("/api/v1/courses", headers=admin_headers, json=COURSE).json()
    second = client.post(
        "/api/v1/courses", headers=admin_headers, json={**COURSE, "code": "IF-102"}
    ).json()
    own_uc = assign(client, admin_headers, course["id"], own)
    other_uc = assign(client, admin_headers, second["id"], other)
    own_class = new_class(client, admin_headers, own_uc).json()
    other_class = new_class(client, admin_headers, other_uc).json()
    student = make_user(UserRole.STUDENT)
    client.post(
        f"/api/v1/classes/{own_class['id']}/students",
        headers=admin_headers,
        json={"nrps": [student.nrp]},
    )
    return {
        "own": own,
        "course": course,
        "own_class": own_class,
        "other_class": other_class,
        "student": student,
    }


def test_lecturer_sees_only_own_courses_and_classes(client, auth, setup):
    headers = auth(setup["own"])
    courses = client.get("/api/v1/me/courses", headers=headers).json()
    assert [c["id"] for c in courses] == [setup["course"]["id"]]
    assert courses[0]["active_class_count"] == 1
    classes = client.get("/api/v1/me/classes", headers=headers).json()
    assert [c["id"] for c in classes] == [setup["own_class"]["id"]]
    assert classes[0]["student_count"] == 1


def test_lecturer_class_detail_and_students(client, auth, setup):
    headers = auth(setup["own"])
    own_id, other_id = setup["own_class"]["id"], setup["other_class"]["id"]

    assert client.get(f"/api/v1/me/classes/{own_id}", headers=headers).status_code == 200
    students = client.get(f"/api/v1/me/classes/{own_id}/students", headers=headers).json()
    assert [s["user"]["nrp"] for s in students] == [setup["student"].nrp]

    assert client.get(f"/api/v1/me/classes/{other_id}", headers=headers).status_code == 404
    res = client.get(f"/api/v1/me/classes/{other_id}/students", headers=headers)
    assert res.status_code == 404


@pytest.mark.parametrize("role", [UserRole.ADMIN, UserRole.STUDENT])
@pytest.mark.parametrize("path", ["/api/v1/me/courses", "/api/v1/me/classes"])
def test_me_endpoints_only_for_lecturer(client, make_user, auth, role, path):
    assert client.get(path, headers=auth(make_user(role))).status_code == 403


def test_lecturer_cannot_manage_class_students(client, auth, setup):
    headers = auth(setup["own"])
    url = f"/api/v1/classes/{setup['own_class']['id']}/students"
    assert client.get(url, headers=headers).status_code == 403
    assert client.post(url, headers=headers, json={"nrps": ["1"]}).status_code == 403


def test_active_class_count_counts_only_current_period(client, auth, admin_headers, setup):
    own_uc = {"course_id": setup["course"]["id"], "user": {"id": str(setup["own"].id)}}
    new_class(client, admin_headers, own_uc)
    new_class(client, admin_headers, own_uc, year=2025, term="even")
    new_class(client, admin_headers, own_uc, year=2027, term="odd")
    courses = client.get("/api/v1/me/courses", headers=auth(setup["own"])).json()
    assert courses[0]["active_class_count"] == 2
    classes = client.get("/api/v1/me/classes", headers=auth(setup["own"])).json()
    assert sorted(c["status"] for c in classes) == ["active", "active", "completed", "upcoming"]
