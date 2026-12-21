import pytest
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError

from app.users.models import User, UserRole


@pytest.fixture(autouse=True)
def program(study_program):
    return study_program


def create(client, headers, **body):
    if body.get("role") == "lecturer":
        body.setdefault("department_id", client.get("/api/v1/departments", headers=headers).json()[0]["id"])
    if body.get("role") == "student":
        body.setdefault("study_program_id", client.get("/api/v1/study-programs", headers=headers).json()[0]["id"])
    return client.post("/api/v1/users", headers=headers, json=body)


def test_create_lecturer_initial_password_is_nip(client, admin_headers):
    res = create(
        client, admin_headers,
        email="Dosen.Baru@PENS.ac.id", name="Dosen Baru", role="lecturer", nip=" 197001 ",
    )

    assert res.status_code == 201
    body = res.json()
    assert body["email"] == "dosen.baru@pens.ac.id"
    assert body["nip"] == "197001"
    assert body["must_change_password"] is True
    assert body["is_active"] is True

    login = client.post(
        "/api/v1/auth/login", json={"email": "dosen.baru@pens.ac.id", "password": "197001"}
    )
    assert login.status_code == 200
    assert login.json()["must_change_password"] is True


@pytest.mark.parametrize(
    "body",
    [
        {"email": "a@pens.ac.id", "name": "A", "role": "lecturer"},
        {"email": "a@pens.ac.id", "name": "A", "role": "lecturer", "nip": "  "},
        {"email": "a@pens.ac.id", "name": "A", "role": "student"},
        {"email": "a@pens.ac.id", "name": "A", "role": "admin"},
        {"email": "bukan-email", "name": "A", "role": "student", "nrp": "1"},
    ],
    ids=["lecturer_no_nip", "lecturer_blank_nip", "student_no_nrp", "admin", "bad_email"],
)
def test_create_user_validation(client, admin_headers, body):
    assert create(client, admin_headers, **body).status_code == 422


def test_create_user_duplicates(client, admin_headers, make_user):
    lecturer = make_user(UserRole.LECTURER)
    student = make_user(UserRole.STUDENT)

    cases = [
        ({"email": lecturer.email.upper(), "role": "lecturer", "nip": "999"}, "Email"),
        ({"email": "x1@pens.ac.id", "role": "lecturer", "nip": lecturer.nip}, "NIP"),
        ({"email": "x2@pens.ac.id", "role": "student", "nrp": student.nrp}, "NRP"),
    ]
    for body, word in cases:
        res = create(client, admin_headers, name="Duplikat", **body)
        assert res.status_code == 409, body
        assert word in res.json()["detail"]


def test_update_user(client, admin_headers, make_user):
    lecturer = make_user(UserRole.LECTURER)
    other = make_user(UserRole.LECTURER)
    url = f"/api/v1/users/{lecturer.id}"

    res = client.patch(url, headers=admin_headers, json={"name": "Nama Baru"})
    assert res.status_code == 200
    assert res.json()["name"] == "Nama Baru"

    assert client.patch(url, headers=admin_headers, json={"nip": None}).status_code == 422
    assert client.patch(url, headers=admin_headers, json={"name": None}).status_code == 422
    assert client.patch(url, headers=admin_headers, json={"nip": other.nip}).status_code == 409


def test_get_and_delete_user(client, admin_headers, make_user):
    student = make_user(UserRole.STUDENT)
    url = f"/api/v1/users/{student.id}"

    assert client.get(url, headers=admin_headers).status_code == 200
    assert client.delete(url, headers=admin_headers).status_code == 204
    assert client.get(url, headers=admin_headers).status_code == 404


def test_list_users_filter_by_role(client, admin_headers, make_user):
    make_user(UserRole.LECTURER)
    make_user(UserRole.STUDENT)

    res = client.get("/api/v1/users", headers=admin_headers, params={"role": "student"})

    assert res.status_code == 200
    assert {u["role"] for u in res.json()} == {"student"}


def test_role_stored_as_lowercase_value(db, make_user):
    user = make_user(UserRole.LECTURER)
    stored = db.scalar(text("SELECT role FROM users WHERE id = :id"), {"id": str(user.id)})
    assert stored == "lecturer"


@pytest.mark.parametrize(
    "kwargs",
    [
        {"email": "Huruf.Besar@pens.ac.id"},
        {"nip": None},
    ],
    ids=["uppercase_email", "lecturer_without_nip"],
)
def test_database_check_constraints(db, make_user, kwargs):
    with pytest.raises(IntegrityError):
        with db.begin_nested():
            make_user(UserRole.LECTURER, **kwargs)


def test_database_unique_nip(db, make_user):
    first = make_user(UserRole.LECTURER)
    with pytest.raises(IntegrityError):
        with db.begin_nested():
            make_user(UserRole.LECTURER, nip=first.nip)


def test_admin_may_have_no_identity(db, make_user):
    admin = make_user(UserRole.ADMIN)
    assert db.get(User, admin.id).nip is None


def test_deactivate_and_reactivate_user(client, admin_headers, make_user, auth):
    student = make_user(UserRole.STUDENT)
    headers = auth(student)
    url = f"/api/v1/users/{student.id}"

    res = client.patch(url, headers=admin_headers, json={"is_active": False})
    assert res.status_code == 200
    assert res.json()["is_active"] is False
    assert client.get("/api/v1/auth/me", headers=headers).status_code == 401
    login = client.post(
        "/api/v1/auth/login", json={"email": student.email, "password": "password123"}
    )
    assert login.status_code == 401

    assert client.patch(url, headers=admin_headers, json={"is_active": True}).status_code == 200
    assert client.get("/api/v1/auth/me", headers=headers).status_code == 200
    assert client.patch(url, headers=admin_headers, json={"is_active": None}).status_code == 422


@pytest.mark.parametrize(
    "role, identifier", [(UserRole.LECTURER, "nip"), (UserRole.STUDENT, "nrp")]
)
def test_reset_password_restores_identifier(client, admin_headers, make_user, role, identifier):
    user = make_user(role)
    res = client.post(f"/api/v1/users/{user.id}/reset-password", headers=admin_headers)
    assert res.status_code == 200
    assert res.json()["must_change_password"] is True

    password = getattr(user, identifier)
    login = client.post("/api/v1/auth/login", json={"email": user.email, "password": password})
    assert login.status_code == 200
    assert login.json()["must_change_password"] is True


def test_admin_accounts_cannot_be_managed(client, admin_headers, make_user):
    other_admin = make_user(UserRole.ADMIN)
    url = f"/api/v1/users/{other_admin.id}"
    assert client.patch(url, headers=admin_headers, json={"is_active": False}).status_code == 403
    assert client.post(f"{url}/reset-password", headers=admin_headers).status_code == 403
    assert client.delete(url, headers=admin_headers).status_code == 403


def test_reset_password_unknown_user(client, admin_headers):
    url = "/api/v1/users/00000000-0000-0000-0000-000000000000/reset-password"
    assert client.post(url, headers=admin_headers).status_code == 404


def test_import_students_creates_valid_rows_and_reports_others(client, admin_headers, make_user):
    existing = make_user(UserRole.STUDENT)
    rows = [
        {"line": 2, "name": " Ani ", "email": "ANI.Import@pens.ac.id ", "number": " 9100000001 "},
        {"line": 3, "name": "Budi", "email": "budi.import@pens.ac.id", "number": "9100000002"},
        {"line": 4, "name": "", "email": "x@pens.ac.id", "number": "9100000003"},
        {"line": 5, "name": "Cici", "email": "bukan-email", "number": "9100000004"},
        {"line": 6, "name": "Dodi", "email": "dodi.import@pens.ac.id", "number": ""},
        {"line": 7, "name": "Ani Lagi", "email": "ani.import@pens.ac.id", "number": "9100000005"},
        {"line": 8, "name": "Eka", "email": existing.email, "number": "9100000006"},
        {"line": 9, "name": "Fani", "email": "fani.import@pens.ac.id", "number": existing.nrp},
        {"line": 10, "name": "Gita", "email": "gita.import@pens.ac.id", "number": "9100000007", "study_program": ""},
        {"line": 11, "name": "Hadi", "email": "hadi.import@pens.ac.id", "number": "9100000008", "study_program": "D3 Teknik Komputer"},
    ]
    rows = [{"study_program": "S.Tr. Teknik Informatika", **row} for row in rows]
    res = client.post(
        "/api/v1/users/import", headers=admin_headers, json={"role": "student", "rows": rows}
    )

    assert res.status_code == 200
    body = res.json()
    assert [(u["email"], u["nrp"]) for u in body["created"]] == [
        ("ani.import@pens.ac.id", "9100000001"),
        ("budi.import@pens.ac.id", "9100000002"),
    ]
    assert all(u["role"] == "student" and u["must_change_password"] for u in body["created"])
    assert body["skipped"] == [
        {"line": 4, "reason": "missing_name"},
        {"line": 5, "reason": "invalid_email"},
        {"line": 6, "reason": "missing_number"},
        {"line": 7, "reason": "duplicate_in_file"},
        {"line": 8, "reason": "email_exists"},
        {"line": 9, "reason": "number_exists"},
        {"line": 10, "reason": "missing_study_program"},
        {"line": 11, "reason": "study_program_not_found"},
    ]
    assert body["created"][0]["study_program"]["label"] == "S.Tr. Teknik Informatika"

    login = client.post(
        "/api/v1/auth/login", json={"email": "ani.import@pens.ac.id", "password": "9100000001"}
    )
    assert login.status_code == 200

    again = client.post(
        "/api/v1/users/import", headers=admin_headers, json={"role": "student", "rows": rows[:2]}
    )
    assert again.json()["created"] == []
    assert [s["reason"] for s in again.json()["skipped"]] == ["email_exists", "email_exists"]


def test_import_lecturers_uses_nip(client, admin_headers, make_user):
    existing = make_user(UserRole.LECTURER)
    rows = [
        {"line": 2, "name": "Dosen Impor", "email": "dosen.impor@pens.ac.id", "number": "198001012020011001"},
        {"line": 3, "name": "Dosen Lama", "email": "dosen.lama@pens.ac.id", "number": existing.nip},
        {"line": 4, "name": "Tanpa Dept", "email": "tanpa.dept@pens.ac.id", "number": "198001012020011002", "department": ""},
        {"line": 5, "name": "Dept Asing", "email": "dept.asing@pens.ac.id", "number": "198001012020011003", "department": "DXYZ"},
    ]
    rows = [{"department": "dtik", **row} for row in rows]
    res = client.post(
        "/api/v1/users/import", headers=admin_headers, json={"role": "lecturer", "rows": rows}
    )

    assert res.status_code == 200
    created = res.json()["created"]
    assert [(u["role"], u["nip"], u["nrp"]) for u in created] == [
        ("lecturer", "198001012020011001", None)
    ]
    assert res.json()["skipped"] == [
        {"line": 3, "reason": "number_exists"},
        {"line": 4, "reason": "missing_department"},
        {"line": 5, "reason": "department_not_found"},
    ]
    assert created[0]["department"]["code"] == "DTIK"
    login = client.post(
        "/api/v1/auth/login",
        json={"email": "dosen.impor@pens.ac.id", "password": "198001012020011001"},
    )
    assert login.status_code == 200


@pytest.mark.parametrize(
    "role, count", [("student", 0), ("student", 201), ("admin", 1), ("lecturer", 0)]
)
def test_import_users_rejects_invalid_requests(client, admin_headers, role, count):
    rows = [{"line": i, "name": "A", "email": f"a{i}@pens.ac.id", "number": str(i)} for i in range(count)]
    res = client.post("/api/v1/users/import", headers=admin_headers, json={"role": role, "rows": rows})
    assert res.status_code == 422


def test_import_users_admin_only(client, make_user, auth):
    res = client.post(
        "/api/v1/users/import",
        headers=auth(make_user(UserRole.LECTURER)),
        json={"role": "student", "rows": [{"line": 1, "name": "A", "email": "a@pens.ac.id", "number": "1"}]},
    )
    assert res.status_code == 403
