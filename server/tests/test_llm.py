from datetime import datetime, timezone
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

    def call(self, key, **kwargs):
        self.requests.append({**kwargs, "key": key})
        outcome = self.outcomes.pop(0)
        if isinstance(outcome, Exception):
            raise outcome
        return outcome


@pytest.fixture
def fake_client(monkeypatch):
    clock = [1000.0]

    def install(*outcomes):
        models = FakeModels(outcomes)
        monkeypatch.setattr(
            llm,
            "_client",
            lambda key: SimpleNamespace(models=SimpleNamespace(generate_content=lambda **kw: models.call(key, **kw))),
        )
        return models

    def sleep(seconds):
        sleeps.append(seconds)
        clock[0] += seconds

    sleeps = []
    monkeypatch.setattr(settings, "LLM_API_KEY", "kunci-1")
    monkeypatch.setattr(settings, "LLM_API_KEY_2", "")
    monkeypatch.setattr(settings, "LLM_MODELS", "model-uji")
    monkeypatch.setattr(settings, "LLM_GRADING_MODELS", "")
    monkeypatch.setattr(llm, "_blocked", {})
    monkeypatch.setattr(llm.time, "sleep", sleep)
    monkeypatch.setattr(llm.time, "monotonic", lambda: clock[0])
    install.sleeps = sleeps
    install.clock = clock
    return install


def quota(message="Quota exceeded for metric GenerateRequestsPerMinutePerProjectPerModel-FreeTier, retryDelay 20s"):
    return errors.APIError(429, {"error": {"code": 429, "message": message, "status": "RESOURCE_EXHAUSTED"}})


DAILY = "Quota exceeded for metric GenerateRequestsPerDayPerProjectPerModel-FreeTier"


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


def test_busy_model_falls_back_to_next_model_at_once(fake_client, monkeypatch):
    monkeypatch.setattr(settings, "LLM_MODELS", "terbaik,kedua,ketiga")
    models = fake_client(
        errors.APIError(503, {"error": {"message": "overloaded"}}),
        ReadTimeout("timeout"),
        reply('{"value": 2}'),
        reply('{"value": 3}'),
    )
    assert llm.generate_json("Tugas", Answer).value == 2
    assert [r["model"] for r in models.requests] == ["terbaik", "kedua", "ketiga"]
    assert fake_client.sleeps == []
    fake_client.clock[0] += llm.BUSY_BLOCK_SECONDS
    assert llm.generate_json("Tugas", Answer).value == 3
    assert models.requests[-1]["model"] == "terbaik"


def test_busy_single_model_gives_up(fake_client):
    models = fake_client(errors.APIError(503, {"error": {"message": "overloaded"}}))
    with pytest.raises(llm.LLMUnavailable, match="tidak tersedia"):
        llm.generate_json("Tugas", Answer)
    assert len(models.requests) == 1 and fake_client.sleeps == []


def test_quota_falls_back_model_by_model_across_keys(fake_client, monkeypatch):
    monkeypatch.setattr(settings, "LLM_API_KEY_2", "kunci-2")
    monkeypatch.setattr(settings, "LLM_MODELS", "terbaik, kedua")
    models = fake_client(quota(DAILY), quota(DAILY), reply('{"value": 1}'), reply('{"value": 2}'), reply('{"value": 3}'))
    assert llm.generate_json("Tugas", Answer).value == 1
    assert [(r["model"], r["key"]) for r in models.requests] == [
        ("terbaik", "kunci-1"), ("terbaik", "kunci-2"), ("kedua", "kunci-1")
    ]
    assert llm.last_model() == "kedua"
    assert llm.generate_json("Tugas", Answer).value == 2
    assert models.requests[-1]["model"] == "kedua"
    fake_client.clock[0] += 24 * 3600
    assert llm.generate_json("Tugas", Answer).value == 3
    assert (models.requests[-1]["model"], models.requests[-1]["key"]) == ("terbaik", "kunci-1")
    assert fake_client.sleeps == []


def test_per_minute_quota_waits_when_every_model_is_busy(fake_client):
    models = fake_client(quota(), reply('{"value": 4}'))
    assert llm.generate_json("Tugas", Answer).value == 4
    assert fake_client.sleeps == [21.0] and len(models.requests) == 2


def test_unavailable_models_are_skipped(fake_client, monkeypatch):
    monkeypatch.setattr(settings, "LLM_MODELS", "hilang,ada")
    models = fake_client(errors.APIError(404, {"error": {"message": "not found"}}), reply('{"value": 5}'))
    assert llm.generate_json("Tugas", Answer).value == 5
    assert [r["model"] for r in models.requests] == ["hilang", "ada"]


def test_exhausted_quota_fails(fake_client):
    fake_client(quota(DAILY))
    with pytest.raises(llm.LLMUnavailable, match="tidak tersedia"):
        llm.generate_json("Tugas", Answer)


def test_grading_uses_its_own_chain(fake_client, monkeypatch):
    monkeypatch.setattr(settings, "LLM_GRADING_MODELS", "ringan")
    models = fake_client(reply('{"value": 6}'), reply('{"value": 7}'))
    llm.generate_json("Nilai", Answer, grading=True)
    llm.generate_json("Buat", Answer)
    assert [r["model"] for r in models.requests] == ["ringan", "model-uji"]


def test_daily_quota_resets_at_pacific_midnight():
    assert llm.seconds_until_reset(datetime(2026, 12, 21, 7, 59, tzinfo=timezone.utc)) == 60
    assert llm.seconds_until_reset(datetime(2026, 7, 1, 6, 30, tzinfo=timezone.utc)) == 30 * 60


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
    monkeypatch.setattr(settings, "LLM_API_KEY", "kunci-1")
    monkeypatch.setattr(settings, "LLM_MODELS", "")
    with pytest.raises(llm.LLMUnavailable, match="LLM_MODELS"):
        llm.generate_json("Tugas", Answer)
    monkeypatch.setattr(settings, "LLM_MODELS", "model-uji")
    monkeypatch.setattr(settings, "LLM_API_KEY", "")
    monkeypatch.setattr(settings, "LLM_API_KEY_2", "")
    with pytest.raises(llm.LLMUnavailable, match="LLM_API_KEY"):
        llm.generate_json("Tugas", Answer)
