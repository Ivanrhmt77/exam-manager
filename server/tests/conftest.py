import os
from pathlib import Path

os.environ.setdefault("JWT_SECRET_KEY", "test-secret-key-that-is-long-enough-123456")

import pytest
from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, text
from sqlalchemy.engine import make_url
from sqlalchemy.orm import Session

from app.config import settings
from app.database import get_db
from app.main import app
from app.materials import pipeline
from app.security import create_access_token, hash_password
from app.users.models import User, UserRole

SERVER_DIR = Path(__file__).resolve().parents[1]
PASSWORD = "password123"
_PASSWORD_HASH = hash_password(PASSWORD)
FAKE_PREVIEW = b"%PDF-1.4 preview"


def fake_convert_to_pdf(source, target):
    target.write_bytes(FAKE_PREVIEW)


def _test_url():
    url = make_url(settings.database_url)
    return url.set(database=f"{url.database}_test")


@pytest.fixture(scope="session")
def engine():
    url = _test_url()
    assert url.database.endswith("_test")

    admin_engine = create_engine(url.set(database="postgres"), isolation_level="AUTOCOMMIT")
    with admin_engine.connect() as conn:
        exists = conn.scalar(
            text("SELECT 1 FROM pg_database WHERE datname = :name"), {"name": url.database}
        )
        if not exists:
            conn.execute(text(f'CREATE DATABASE "{url.database}"'))
    admin_engine.dispose()

    engine = create_engine(url)
    with engine.begin() as conn:
        conn.execute(text("DROP SCHEMA public CASCADE"))
        conn.execute(text("CREATE SCHEMA public"))

    cfg = Config(str(SERVER_DIR / "alembic.ini"))
    cfg.set_main_option("script_location", str(SERVER_DIR / "alembic"))
    cfg.set_main_option(
        "sqlalchemy.url", url.render_as_string(hide_password=False).replace("%", "%%")
    )
    command.upgrade(cfg, "head")

    yield engine
    engine.dispose()


@pytest.fixture
def db(engine):
    connection = engine.connect()
    transaction = connection.begin()
    session = Session(
        bind=connection, autoflush=False, join_transaction_mode="create_savepoint"
    )
    yield session
    session.close()
    transaction.rollback()
    connection.close()


@pytest.fixture
def client(db, monkeypatch, tmp_path):
    monkeypatch.setattr(settings, "STORAGE_DIR", tmp_path / "storage")
    monkeypatch.setattr(db, "close", lambda: None)
    monkeypatch.setattr(pipeline, "SessionLocal", lambda: db)
    monkeypatch.setattr(pipeline, "convert_to_pdf", fake_convert_to_pdf)
    app.dependency_overrides[get_db] = lambda: db
    with TestClient(app) as c:
        yield c
    app.dependency_overrides.clear()


_counter = 0


@pytest.fixture
def make_user(db):
    def factory(role: UserRole = UserRole.LECTURER, **kwargs) -> User:
        global _counter
        _counter += 1
        defaults = {
            "email": f"{role.value}{_counter}@pens.ac.id",
            "name": f"{role.value.title()} {_counter}",
            "role": role,
            "hashed_password": _PASSWORD_HASH,
            "must_change_password": False,
            "nip": f"1980{_counter:06d}" if role == UserRole.LECTURER else None,
            "nrp": f"3123{_counter:06d}" if role == UserRole.STUDENT else None,
        }
        user = User(**{**defaults, **kwargs})
        db.add(user)
        db.flush()
        return user

    return factory


def _auth(user: User) -> dict:
    return {"Authorization": f"Bearer {create_access_token(user.id)}"}


@pytest.fixture
def auth():
    return _auth


@pytest.fixture
def admin_headers(make_user):
    return _auth(make_user(UserRole.ADMIN))
