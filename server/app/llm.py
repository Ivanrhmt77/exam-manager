import threading
import time
from collections.abc import Callable

from google import genai
from google.genai import errors, types
from pydantic import BaseModel, ValidationError

from app.config import settings

TIMEOUT_SECONDS = 90
RETRIES = 5
RETRY_BASE_SECONDS = 30
RETRY_CODES = {429, 500, 502, 503, 504}
NETWORK_ERRORS = {
    "ConnectError", "ConnectTimeout", "ReadTimeout", "WriteTimeout", "PoolTimeout", "TimeoutException",
    "ReadError", "RemoteProtocolError", "WriteError",
}
SEED = 42
INVALID_NOTE = "\n\nJawaban sebelumnya tidak valid ({name}). Kembalikan JSON persis sesuai format."

_semaphore = threading.Semaphore(settings.MAX_CONCURRENT_AI_TASKS)
_client = None
_client_lock = threading.Lock()


class LLMError(RuntimeError):
    pass


class LLMUnavailable(LLMError):
    pass


class LLMInvalidOutput(LLMError):
    pass


def _get_client():
    global _client
    if not settings.LLM_API_KEY:
        raise LLMUnavailable("LLM_API_KEY belum diatur")
    with _client_lock:
        if _client is None:
            _client = genai.Client(
                api_key=settings.LLM_API_KEY,
                http_options=types.HttpOptions(timeout=TIMEOUT_SECONDS * 1000),
            )
    return _client


def _retryable(exc):
    if isinstance(exc, errors.APIError):
        return exc.code in RETRY_CODES
    return type(exc).__name__ in NETWORK_ERRORS


def _call(label, request):
    for attempt in range(RETRIES + 1):
        try:
            with _semaphore:
                return request()
        except Exception as exc:
            if _retryable(exc) and attempt < RETRIES:
                time.sleep(RETRY_BASE_SECONDS * (attempt + 1))
                continue
            code = exc.code if isinstance(exc, errors.APIError) else type(exc).__name__
            raise LLMError(f"{label}: {code}") from exc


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
) -> T:
    if not settings.LLM_MODEL:
        raise LLMUnavailable("LLM_MODEL belum diatur")
    client = _get_client()
    for attempt in range(2):
        config = types.GenerateContentConfig(
            temperature=temperature, seed=SEED, response_mime_type="application/json", response_schema=schema
        )
        contents = _contents(prompt, parts)
        response = _call(
            "generate_json",
            lambda: client.models.generate_content(model=settings.LLM_MODEL, contents=contents, config=config),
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
