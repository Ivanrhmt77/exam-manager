from pathlib import Path

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict

_ROOT = Path(__file__).resolve().parents[2]
_ROOT_ENV = _ROOT / ".env"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=_ROOT_ENV, extra="ignore")

    PROJECT_NAME: str = "ExamManager API"

    DATABASE_URL: str | None = None
    POSTGRES_USER: str = "exam_manager_user"
    POSTGRES_PASSWORD: str = ""
    POSTGRES_DB: str = "exam_manager"
    POSTGRES_HOST: str = "localhost"
    POSTGRES_PORT: int = 5432

    JWT_SECRET_KEY: str = Field(min_length=32)
    JWT_ALGORITHM: str = "HS256"
    JWT_EXPIRE_MINUTES: int = 480

    CORS_ORIGINS: str = "http://localhost:3000,http://localhost:5173"

    STORAGE_DIR: Path = _ROOT / "storage"
    MAX_UPLOAD_MB: int = Field(default=20, ge=1)

    LLM_API_KEY: str = ""
    LLM_API_KEY_2: str = ""
    LLM_MODELS: str = ""
    LLM_GRADING_MODELS: str = ""
    MAX_CONCURRENT_AI_TASKS: int = Field(default=2, ge=1)

    @property
    def database_url(self) -> str:
        if self.DATABASE_URL:
            return self.DATABASE_URL
        return (
            f"postgresql://{self.POSTGRES_USER}:{self.POSTGRES_PASSWORD}"
            f"@{self.POSTGRES_HOST}:{self.POSTGRES_PORT}/{self.POSTGRES_DB}"
        )

    @property
    def cors_origins(self) -> list[str]:
        return [o.strip() for o in self.CORS_ORIGINS.split(",") if o.strip()]


settings = Settings()
