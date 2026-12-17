from types import SimpleNamespace

import pytest
from google.genai import errors, types
from pydantic import BaseModel

from app import llm
from app.config import settings


class ReadTimeout(Exception):
    pass


class Answer(BaseModel):
    value: int


class FakeModels:
    def __init__(self, outcomes):
        self.outcomes = list(outcomes)
        self.requests = []

    def _next(self, **kwargs):
        self.requests.append(kwargs)
        outcome = self.outcomes.pop(0)
        if isinstance(outcome, Exception):
            raise outcome
        return outcome

    def generate_content(self, **kwargs):
        return self._next(**kwargs)


@pytest.fixture
def fake_client(monkeypatch):
    def install(*outcomes):
        models = FakeModels(outcomes)
        monkeypatch.setattr(llm, "_client", SimpleNamespace(models=models))
        return models

    sleeps = []
    monkeypatch.setattr(settings, "LLM_API_KEY", "kunci-uji")
    monkeypatch.setattr(settings, "LLM_MODEL", "model-uji")
    monkeypatch.setattr(llm.time, "sleep", sleeps.append)
    install.sleeps = sleeps
    return install


def reply(text):
    return SimpleNamespace(text=text)


def test_generate_json_returns_validated_model(fake_client):
    models = fake_client(reply('{"value": 7}'))
    assert llm.generate_json("Hitung", Answer) == Answer(value=7)
    request = models.requests[0]
    assert request["model"] == "model-uji"
    assert request["contents"] == ["Hitung"]
    assert request["config"].response_schema is Answer
    assert request["config"].response_mime_type == "application/json"
    assert request["config"].temperature == 0.0


def test_generate_json_retries_once_after_invalid_output(fake_client):
    models = fake_client(reply("bukan json"), reply('{"value": 1}'))
    assert llm.generate_json("Tugas", Answer).value == 1
    assert models.requests[1]["contents"][-1].endswith("Jawaban sebelumnya tidak valid (ValidationError). Kembalikan JSON persis sesuai format.")


def test_generate_json_fails_after_second_invalid_output(fake_client):
    fake_client(reply("{}"), reply('{"value": "x"}'))
    with pytest.raises(llm.LLMInvalidOutput):
        llm.generate_json("Tugas", Answer)


def test_check_errors_trigger_retry(fake_client):
    def positive(answer):
        if answer.value <= 0:
            raise ValueError("harus positif")

    models = fake_client(reply('{"value": 0}'), reply('{"value": 3}'))
    assert llm.generate_json("Tugas", Answer, check=positive).value == 3
    assert "(ValueError)" in models.requests[1]["contents"][-1]


def test_transient_errors_are_retried_with_growing_delay(fake_client):
    models = fake_client(
        errors.APIError(503, {"error": {"message": "overloaded"}}),
        ReadTimeout("timeout"),
        reply('{"value": 2}'),
    )
    assert llm.generate_json("Tugas", Answer).value == 2
    assert len(models.requests) == 3
    assert fake_client.sleeps == [llm.RETRY_BASE_SECONDS, 2 * llm.RETRY_BASE_SECONDS]


def test_retry_limit(fake_client):
    fake_client(*[errors.APIError(429, {"error": {"message": "quota"}})] * (llm.RETRIES + 1))
    with pytest.raises(llm.LLMError, match="429"):
        llm.generate_json("Tugas", Answer)
    assert len(fake_client.sleeps) == llm.RETRIES


def test_client_errors_are_not_retried(fake_client):
    models = fake_client(errors.APIError(400, {"error": {"message": "bad"}}))
    with pytest.raises(llm.LLMError, match="400"):
        llm.generate_json("Tugas", Answer)
    assert len(models.requests) == 1
    assert fake_client.sleeps == []


def test_attachments_become_parts(fake_client):
    models = fake_client(reply('{"value": 5}'))
    llm.generate_json("Tugas", Answer, parts=["BAGIAN 1", (b"%PDF", "application/pdf")])
    contents = models.requests[0]["contents"]
    assert contents[0] == "BAGIAN 1"
    assert isinstance(contents[1], types.Part)
    assert contents[1].inline_data.mime_type == "application/pdf"
    assert contents[2] == "Tugas"


def test_missing_configuration(monkeypatch):
    monkeypatch.setattr(settings, "LLM_MODEL", "")
    with pytest.raises(llm.LLMUnavailable):
        llm.generate_json("Tugas", Answer)
    monkeypatch.setattr(settings, "LLM_MODEL", "model-uji")
    monkeypatch.setattr(settings, "LLM_API_KEY", "")
    monkeypatch.setattr(llm, "_client", None)
    with pytest.raises(llm.LLMUnavailable):
        llm.generate_json("Tugas", Answer)
