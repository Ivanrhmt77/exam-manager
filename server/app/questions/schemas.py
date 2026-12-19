from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from app.questions.models import BloomLevel, Difficulty, QuestionSource, QuestionType
from app.validators import blank_to_none, required_text

MAX_OPTIONS = 10
SHORT_ANSWER_MAX = 255


class OptionIn(BaseModel):
    content: str = Field(min_length=1)
    is_correct: bool = False

    _content = field_validator("content")(required_text)


class QuestionInput(BaseModel):
    question_type: QuestionType
    difficulty: Difficulty
    bloom_level: BloomLevel | None = None
    question_text: str = Field(min_length=1)
    answer_key: str | None = None
    explanation: str | None = None
    rubric: str | None = None
    topic_id: UUID | None = None
    material_id: UUID | None = None
    options: list[OptionIn] = Field(default_factory=list, max_length=MAX_OPTIONS)

    _question_text = field_validator("question_text")(required_text)
    _optional = field_validator("answer_key", "explanation", "rubric")(blank_to_none)

    @model_validator(mode="after")
    def check_type_rules(self):
        kind = self.question_type
        if kind == QuestionType.MULTIPLE_CHOICE:
            if len(self.options) < 2:
                raise ValueError("Multiple choice questions need at least 2 options")
            if sum(option.is_correct for option in self.options) != 1:
                raise ValueError("Multiple choice questions need exactly one correct option")
            if len({option.content.lower() for option in self.options}) != len(self.options):
                raise ValueError("Options must be unique")
            if self.answer_key is not None:
                raise ValueError("answer_key must be empty for multiple choice questions")
        elif self.options:
            raise ValueError("Only multiple choice questions have options")
        if kind == QuestionType.TRUE_FALSE and self.answer_key not in ("true", "false"):
            raise ValueError("answer_key must be 'true' or 'false'")
        if kind == QuestionType.SHORT_ANSWER:
            if self.answer_key is None:
                raise ValueError("answer_key is required for short answer questions")
            if len(self.answer_key) > SHORT_ANSWER_MAX:
                raise ValueError("answer_key is too long for a short answer")
        if kind != QuestionType.ESSAY and self.rubric is not None:
            raise ValueError("Only essay questions have a rubric")
        return self


class OptionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    position: int
    content: str
    is_correct: bool


class QuestionTopic(BaseModel):
    id: UUID
    name: str
    in_materials: bool


class QuestionMaterial(BaseModel):
    id: UUID
    title: str


class QuestionOut(BaseModel):
    id: UUID
    course_id: UUID
    question_type: QuestionType
    difficulty: Difficulty
    bloom_level: BloomLevel | None = None
    question_text: str
    answer_key: str | None = None
    explanation: str | None = None
    rubric: str | None = None
    source: QuestionSource
    topic: QuestionTopic | None = None
    topic_name_snapshot: str | None = None
    material: QuestionMaterial | None = None
    material_title_snapshot: str | None = None
    options: list[OptionOut]
    created_at: datetime
    updated_at: datetime


class QuestionBulkDelete(BaseModel):
    question_ids: list[UUID] = Field(min_length=1, max_length=500)


class QuestionPage(BaseModel):
    items: list[QuestionOut]
    total: int
    page: int
    page_size: int
