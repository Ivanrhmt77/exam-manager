from datetime import datetime, timedelta, timezone

import jwt
import pytest

from app.config import settings
from app.security import decode_access_token
from app.users.models import UserRole
from conftest import PASSWORD


def login(client, email, password=PASSWORD):
    return client.post("/api/v1/auth/login", json={"email": email, "password": password})


def test_login_returns_access_token_only(client, make_user):
    user = make_user(UserRole.LECTURER)

    res = login(client, user.email)

    assert res.status_code == 200
    body = res.json()
    assert body["token_type"] == "bearer"
    assert body["must_change_password"] is False
    assert body["user"]["email"] == user.email
    assert body["user"]["is_active"] is True
    assert "refresh_token" not in body
    claims = decode_access_token(body["access_token"])
    assert set(claims) == {"sub", "iat", "exp"}
    assert claims["sub"] == str(user.id)
    assert claims["exp"] - claims["iat"] == settings.JWT_EXPIRE_MINUTES * 60


def test_login_email_is_case_insensitive(client, make_user):
    user = make_user()
    assert login(client, user.email.upper()).status_code == 200


@pytest.mark.parametrize("case", ["wrong_password", "unknown_email", "inactive"])
def test_login_rejected(client, make_user, case):
    user = make_user(is_active=(case != "inactive"))
    email = "nobody@pens.ac.id" if case == "unknown_email" else user.email
    password = "salah-password" if case == "wrong_password" else PASSWORD

    res = login(client, email, password)

    assert res.status_code == 401
    assert res.json() == {"detail": "Incorrect email or password"}


def test_me_returns_current_user(client, make_user, auth):
    user = make_user(UserRole.STUDENT)
    res = client.get("/api/v1/auth/me", headers=auth(user))
    assert res.status_code == 200
    assert res.json()["id"] == str(user.id)


def _token(sub, minutes=5, secret=None):
    now = datetime.now(timezone.utc)
    payload = {"sub": sub, "iat": now, "exp": now + timedelta(minutes=minutes)}
    return jwt.encode(payload, secret or settings.JWT_SECRET_KEY, algorithm="HS256")


@pytest.mark.parametrize(
    "header",
    [
        None,
        "Bearer not-a-jwt",
        "Bearer " + _token("00000000-0000-0000-0000-000000000000", secret="x" * 40),
        "Bearer " + _token("bukan-uuid"),
        "Bearer " + _token("00000000-0000-0000-0000-000000000000"),
    ],
    ids=["missing", "garbage", "wrong_secret", "bad_sub", "unknown_user"],
)
def test_me_rejects_invalid_token(client, header):
    headers = {"Authorization": header} if header else {}
    assert client.get("/api/v1/auth/me", headers=headers).status_code == 401


def test_expired_token_rejected(client, make_user):
    user = make_user()
    token = _token(str(user.id), minutes=-1)
    res = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert res.status_code == 401


def test_deactivated_user_token_rejected_immediately(client, db, make_user, auth):
    user = make_user()
    headers = auth(user)
    assert client.get("/api/v1/auth/me", headers=headers).status_code == 200

    user.is_active = False
    db.flush()

    assert client.get("/api/v1/auth/me", headers=headers).status_code == 401


def test_must_change_password_blocks_other_endpoints(client, make_user, auth):
    admin = make_user(UserRole.ADMIN, must_change_password=True)
    headers = auth(admin)

    res = client.get("/api/v1/users", headers=headers)
    assert res.status_code == 403
    assert res.json() == {"detail": "PASSWORD_CHANGE_REQUIRED"}

    assert client.get("/api/v1/auth/me", headers=headers).status_code == 200

    res = client.post(
        "/api/v1/auth/change-password",
        headers=headers,
        json={"current_password": PASSWORD, "new_password": "password-baru-1"},
    )
    assert res.status_code == 200
    assert res.json()["must_change_password"] is False

    assert client.get("/api/v1/users", headers=headers).status_code == 200
    assert login(client, admin.email, "password-baru-1").status_code == 200
    assert login(client, admin.email, PASSWORD).status_code == 401


@pytest.mark.parametrize(
    "body, status",
    [
        ({"current_password": "salah-password", "new_password": "password-baru-1"}, 400),
        ({"current_password": PASSWORD, "new_password": PASSWORD}, 400),
        ({"current_password": PASSWORD, "new_password": "pendek"}, 422),
    ],
    ids=["wrong_current", "same_as_current", "too_short"],
)
def test_change_password_validation(client, make_user, auth, body, status):
    user = make_user(must_change_password=True)
    res = client.post("/api/v1/auth/change-password", headers=auth(user), json=body)
    assert res.status_code == status


@pytest.mark.parametrize("role", [UserRole.LECTURER, UserRole.STUDENT])
@pytest.mark.parametrize(
    "path", ["/api/v1/users", "/api/v1/courses", "/api/v1/classes", "/api/v1/admin/summary"]
)
def test_admin_endpoints_forbidden_for_non_admin(client, make_user, auth, role, path):
    assert client.get(path, headers=auth(make_user(role))).status_code == 403


@pytest.mark.parametrize(
    "path", ["/api/v1/users", "/api/v1/courses", "/api/v1/classes", "/api/v1/admin/summary"]
)
def test_admin_endpoints_allowed_for_admin(client, admin_headers, path):
    assert client.get(path, headers=admin_headers).status_code == 200


@pytest.mark.parametrize("path", ["/api/v1/users", "/api/v1/courses"])
def test_admin_endpoints_require_token(client, path):
    assert client.get(path).status_code == 401


@pytest.mark.parametrize(
    "method, path",
    [
        ("post", "/api/v1/auth/refresh"),
        ("post", "/api/v1/auth/logout"),
        ("get", "/api/v1/auth/test-auth"),
        ("get", "/api/v1/auth/test-admin"),
        ("post", "/api/v1/test-job"),
        ("get", "/"),
    ],
)
def test_removed_endpoints(client, method, path):
    assert getattr(client, method)(path).status_code == 404
