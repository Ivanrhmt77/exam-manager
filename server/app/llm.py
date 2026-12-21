import re
import threading
import time
from collections.abc import Callable
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo

from google import genai
from google.genai import errors, types
from pydantic import BaseModel, ValidationError

from app.config import settings

TIMEOUT_SECONDS = 90
BUSY_BLOCK_SECONDS = 600
RETRY_CODES = {500, 502, 503, 504}
QUOTA_CODE = 429
UNAVAILABLE_CODES = {403, 404}
MINUTE_BLOCK_SECONDS = 60
MAX_WAIT_SECONDS = 90
QUOTA_RESET_ZONE = ZoneInfo("America/Los_Angeles")
RETRY_DELAY = re.compile(r"retryDelay\W+(\d+)")
DAILY_QUOTA = re.compile(r"PerDay|limit: 0\b", re.I)
NETWORK_ERRORS = {
    "ConnectError", "ConnectTimeout", "ReadTimeout", "WriteTimeout", "PoolTimeout", "TimeoutException",
    "ReadError", "RemoteProtocolError", "WriteError",
}
SEED = 42
INVALID_NOTE = "\n\nJawaban sebelumnya tidak valid ({name}). Kembalikan JSON persis sesuai format."

_semaphore = threading.Semaphore(settings.MAX_CONCURRENT_AI_TASKS)
_clients: dict[str, genai.Client] = {}
_blocked: dict[tuple[str, str], float] = {}
_lock = threading.Lock()
_local = threading.local()


class LLMError(RuntimeError):
    pass


class LLMUnavailable(LLMError):
    pass


class LLMInvalidOutput(LLMError):
    pass


def _split(value: str) -> list[str]:
    return [item.strip() for item in value.split(",") if item.strip()]


def _keys() -> list[str]:
    return [key for key in (settings.LLM_API_KEY, settings.LLM_API_KEY_2) if key]


def _models(grading: bool) -> list[str]:
    return (_split(settings.LLM_GRADING_MODELS) if grading else []) or _split(settings.LLM_MODELS)


def _client(key: str):
    with _lock:
        if key not in _clients:
            _clients[key] = genai.Client(api_key=key, http_options=types.HttpOptions(timeout=TIMEOUT_SECONDS * 1000))
        return _clients[key]


def last_model() -> str | None:
    return getattr(_local, "model", None)


def seconds_until_reset(now: datetime) -> float:
    local = now.astimezone(QUOTA_RESET_ZONE)
    reset = (local + timedelta(days=1)).replace(hour=0, minute=0, second=0, microsecond=0)
    return (reset - local).total_seconds()


def _block_seconds(exc: errors.APIError) -> float:
    text = str(exc)
    if exc.code in UNAVAILABLE_CODES or DAILY_QUOTA.search(text):
        return seconds_until_reset(datetime.now(timezone.utc))
    delay = RETRY_DELAY.search(text)
    return float(delay.group(1)) + 1 if delay else MINUTE_BLOCK_SECONDS


def _retryable(exc):
    if isinstance(exc, errors.APIError):
        return exc.code in RETRY_CODES
    return type(exc).__name__ in NETWORK_ERRORS


def _block(pair: tuple[str, str], seconds: float):
    with _lock:
        _blocked[pair] = time.monotonic() + seconds


def _request(label: str, grading: bool, request):
    keys, models = _keys(), _models(grading)
    if not keys:
        raise LLMUnavailable("LLM_API_KEY belum diatur")
    if not models:
        raise LLMUnavailable("LLM_MODELS belum diatur")
    pairs = [(model, key) for model in models for key in keys]
    while True:
        now = time.monotonic()
        with _lock:
            ready = [pair for pair in pairs if _blocked.get(pair, 0) <= now]
            soonest = min(_blocked.get(pair, 0) for pair in pairs)
        if not ready:
            if soonest - now > MAX_WAIT_SECONDS:
                raise LLMUnavailable(f"{label}: semua model sedang tidak tersedia (kuota habis atau sibuk)")
            time.sleep(soonest - now)
            continue
        model, key = ready[0]
        try:
            with _semaphore:
                response = request(_client(key), model)
        except Exception as exc:
            if isinstance(exc, errors.APIError) and (exc.code == QUOTA_CODE or exc.code in UNAVAILABLE_CODES):
                _block((model, key), _block_seconds(exc))
                continue
            name = exc.code if isinstance(exc, errors.APIError) else type(exc).__name__
            if not _retryable(exc):
                raise LLMError(f"{label}: {name}") from exc
            _block((model, key), BUSY_BLOCK_SECONDS)
            continue
        _local.model = model
        return response


def _contents(prompt, parts):
    items = [types.Part.from_bytes(data=p[0], mime_type=p[1]) if isinstance(p, tuple) else p for p in parts or []]
    return items + [prompt]


def generate_json[T: BaseModel](
    prompt: str,
    schema: type[T],
    *,
    parts: list | None = None,
    temperature: float = 0.0,
    check: Callable[[T], None] | None = None,
    grading: bool = False,
) -> T:
    for attempt in range(2):
        config = types.GenerateContentConfig(
            temperature=temperature, seed=SEED, response_mime_type="application/json", response_schema=schema
        )
        contents = _contents(prompt, parts)
        response = _request(
            "generate_json",
            grading,
            lambda client, model: client.models.generate_content(model=model, contents=contents, config=config),
        )
        try:
            result = schema.model_validate_json(response.text or "")
            if check is not None:
                check(result)
            return result
        except (ValidationError, ValueError) as exc:
            if attempt == 1:
                raise LLMInvalidOutput(f"keluaran LLM tidak valid ({type(exc).__name__}: {exc})") from exc
            prompt += INVALID_NOTE.format(name=type(exc).__name__)
