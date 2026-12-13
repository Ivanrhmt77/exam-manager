import pytest
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError

from app.users.models import User, UserRole


def create(client, headers, **body):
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
