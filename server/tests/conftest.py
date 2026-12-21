import os
from datetime import date
from pathlib import Path

os.environ.setdefault("JWT_SECRET_KEY", "test-secret-key-that-is-long-enough-123456")

import pytest
from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, text
from sqlalchemy.engine import make_url
from sqlalchemy.orm import Session

from app import llm
from app.academic import period
from app.academic.models import Department, StudyProgram, StudyProgramLevel
from app.config import settings
from app.database import get_db
from app.exams import essay, grading
from app.generation import run as generation_run
from app.generation.prompts import GenerationOutput
from app.main import app
from app.materials import pipeline
from app.materials.figures import FigureList
from app.security import create_access_token, hash_password
from app.users.models import User, UserRole

SERVER_DIR = Path(__file__).resolve().parents[1]
PASSWORD = "password123"
_PASSWORD_HASH = hash_password(PASSWORD)
FAKE_PREVIEW = b"%PDF-1.4 preview"
TODAY = date(2026, 12, 18)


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


class LLMStub:
    def __init__(self):
        self.calls = []
        self.topics = [{"name": "Materi", "description": "Isi materi.", "start": 0, "end": 10**6}]
        self.figures = []
        self.error = None
        self.figure_error = None
        self.generations = []
        self.essay_grades = [{"score": 4, "reason": "Konsep utama benar, contoh kurang."}]

    def __call__(self, prompt, schema, *, parts=None, temperature=0.0, check=None, grading=False):
        self.calls.append((schema.__name__, prompt))
        if self.error is not None:
            raise self.error
        if schema is GenerationOutput:
            output = self.generations.pop(0) if len(self.generations) > 1 else self.generations[0]
            if isinstance(output, Exception):
                raise output
            return GenerationOutput.model_validate(output)
        if schema is essay.EssayGrade:
            output = self.essay_grades.pop(0) if len(self.essay_grades) > 1 else self.essay_grades[0]
            if isinstance(output, Exception):
                raise output
            result = essay.EssayGrade.model_validate(output)
            if check is not None:
                check(result)
            return result
        if schema is FigureList:
            if self.figure_error is not None:
                raise self.figure_error
            return FigureList(figures=self.figures)
        result = schema.model_validate({"topics": self.topics})
        if check is not None:
            check(result)
        return result


@pytest.fixture
def llm_stub(monkeypatch):
    stub = LLMStub()
    monkeypatch.setattr(llm, "generate_json", stub)
    return stub


@pytest.fixture
def client(db, monkeypatch, tmp_path, llm_stub):
    monkeypatch.setattr(settings, "STORAGE_DIR", tmp_path / "storage")
    monkeypatch.setattr(db, "close", lambda: None)
    monkeypatch.setattr(pipeline, "SessionLocal", lambda: db)
    monkeypatch.setattr(generation_run, "SessionLocal", lambda: db)
    monkeypatch.setattr(grading, "SessionLocal", lambda: db)
    monkeypatch.setattr(essay, "SessionLocal", lambda: db)
    monkeypatch.setattr(pipeline, "convert_to_pdf", fake_convert_to_pdf)
    monkeypatch.setattr(period, "today", lambda: TODAY)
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


@pytest.fixture
def study_program(db):
    department = Department(code="DTIK", name="Departemen Teknik Informatika dan Komputer")
    program = StudyProgram(department=department, level=StudyProgramLevel.STR, name="Teknik Informatika")
    db.add(program)
    db.flush()
    return program
