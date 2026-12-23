from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, Field, field_validator

from app import limits
from app.generation.models import GenerationStatus, ReviewStatus
from app.questions.models import BloomLevel, Difficulty, QuestionType
from app.questions.schemas import MAX_ACCEPTED_ANSWERS, MAX_KEYWORDS, MAX_OPTIONS, Keyword, OptionIn
from app.validators import blank_to_none, required_text

MAX_COUNT = 10


class GenerationCreate(BaseModel):
    material_id: UUID
    topic_ids: list[UUID] = Field(default_factory=list)
    question_type: QuestionType
    difficulty: Difficulty
    bloom_level: BloomLevel | None = None
    question_count: int = Field(ge=1, le=MAX_COUNT)


class CandidateInput(BaseModel):
    question_text: str = Field(min_length=1, max_length=limits.QUESTION_TEXT)
    answer_key: str | None = Field(default=None, max_length=limits.LONG_TEXT)
    explanation: str | None = Field(default=None, max_length=limits.LONG_TEXT)
    rubric: str | None = Field(default=None, max_length=limits.LONG_TEXT)
    options: list[OptionIn] = Field(default_factory=list, max_length=MAX_OPTIONS)
    accepted_answers: list[str] = Field(default_factory=list, max_length=MAX_ACCEPTED_ANSWERS)
    keywords: list[Keyword] = Field(default_factory=list, max_length=MAX_KEYWORDS)

    _question_text = field_validator("question_text")(required_text)
    _optional = field_validator("answer_key", "explanation", "rubric")(blank_to_none)


class Ref(BaseModel):
    id: UUID
    name: str


class CandidateOption(BaseModel):
    position: int
    content: str
    is_correct: bool


class SourceChunk(BaseModel):
    id: UUID
    content: str
    page_number: int | None = None
    material: Ref | None = None


class CandidateOut(BaseModel):
    id: UUID
    position: int
    question_text: str
    options: list[CandidateOption]
    answer_key: str | None = None
    explanation: str | None = None
    rubric: str | None = None
    accepted_answers: list[str] = []
    keywords: list[Keyword] = []
    source_quote: str | None = None
    source_chunk: SourceChunk | None = None
    topic: Ref | None = None
    review_status: ReviewStatus
    is_edited: bool
    reviewed_at: datetime | None = None
    question_id: UUID | None = None
    warnings: list[str]


class GenerationOut(BaseModel):
    id: UUID
    course_id: UUID
    question_type: QuestionType
    difficulty: Difficulty
    bloom_level: BloomLevel | None = None
    question_count: int
    material: Ref | None = None
    topics: list[Ref]
    status: GenerationStatus
    error_message: str | None = None
    created_at: datetime
    started_at: datetime | None = None
    completed_at: datetime | None = None
    candidate_count: int
    accepted_count: int
    rejected_count: int


class GenerationDetail(GenerationOut):
    candidates: list[CandidateOut]


class AcceptAllResult(BaseModel):
    accepted: int


class RejectAllResult(BaseModel):
    rejected: int
