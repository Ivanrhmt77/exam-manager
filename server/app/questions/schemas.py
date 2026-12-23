from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from app import limits
from app.questions.models import BloomLevel, Difficulty, QuestionSource, QuestionType
from app.validators import blank_to_none, required_text

MAX_OPTIONS = 10
SHORT_ANSWER_MAX = 255
MAX_ACCEPTED_ANSWERS = 10
MAX_KEYWORDS = 15
MAX_SYNONYMS = 10
KEYWORD_MAX = 100


class OptionIn(BaseModel):
    content: str = Field(min_length=1, max_length=limits.OPTION)
    is_correct: bool = False

    _content = field_validator("content")(required_text)


class Keyword(BaseModel):
    keyword: str
    synonyms: list[str] = Field(default_factory=list, max_length=MAX_SYNONYMS)

    @model_validator(mode="after")
    def clean(self):
        self.keyword = self.keyword.strip()
        self.synonyms = [value.strip() for value in self.synonyms]
        terms = [self.keyword, *self.synonyms]
        if any(not term for term in terms):
            raise ValueError("Keywords must not be blank")
        if any(len(term) > KEYWORD_MAX for term in terms):
            raise ValueError("Keyword is too long")
        if len({term.lower() for term in terms}) != len(terms):
            raise ValueError("Keyword synonyms must be unique")
        return self


class QuestionInput(BaseModel):
    question_type: QuestionType
    difficulty: Difficulty
    bloom_level: BloomLevel | None = None
    question_text: str = Field(min_length=1, max_length=limits.QUESTION_TEXT)
    answer_key: str | None = Field(default=None, max_length=limits.LONG_TEXT)
    explanation: str | None = Field(default=None, max_length=limits.LONG_TEXT)
    rubric: str | None = Field(default=None, max_length=limits.LONG_TEXT)
    topic_id: UUID | None = None
    material_id: UUID | None = None
    options: list[OptionIn] = Field(default_factory=list, max_length=MAX_OPTIONS)
    accepted_answers: list[str] = Field(default_factory=list, max_length=MAX_ACCEPTED_ANSWERS)
    keywords: list[Keyword] = Field(default_factory=list, max_length=MAX_KEYWORDS)

    _question_text = field_validator("question_text")(required_text)
    _optional = field_validator("answer_key", "explanation", "rubric")(blank_to_none)

    @field_validator("accepted_answers")
    @classmethod
    def clean_accepted_answers(cls, values: list[str]) -> list[str]:
        cleaned = [value.strip() for value in values]
        if any(not value for value in cleaned):
            raise ValueError("Accepted answers must not be blank")
        if any(len(value) > SHORT_ANSWER_MAX for value in cleaned):
            raise ValueError("Accepted answer is too long")
        if len({value.lower() for value in cleaned}) != len(cleaned):
            raise ValueError("Accepted answers must be unique")
        return cleaned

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
        if self.accepted_answers:
            if kind != QuestionType.SHORT_ANSWER:
                raise ValueError("Only short answer questions have accepted answers")
            if self.answer_key.lower() in {value.lower() for value in self.accepted_answers}:
                raise ValueError("Accepted answers must differ from answer_key")
        if self.keywords:
            if kind != QuestionType.ESSAY:
                raise ValueError("Only essay questions have keywords")
            if len({item.keyword.lower() for item in self.keywords}) != len(self.keywords):
                raise ValueError("Keywords must be unique")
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
    accepted_answers: list[str] = []
    keywords: list[Keyword] = []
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
