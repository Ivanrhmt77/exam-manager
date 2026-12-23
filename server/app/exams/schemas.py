from datetime import datetime
from decimal import Decimal
from enum import Enum
from uuid import UUID

from pydantic import BaseModel, Field, field_validator, model_validator

from app import limits
from app.academic.models import Term
from app.exams.models import AnswerStatus, ExamNature, ExamStatus, ExamType, GradingMethod
from app.questions.models import Difficulty, QuestionType
from app.questions.schemas import Keyword
from app.validators import blank_to_none, required_text

MAX_QUESTIONS = 200
Points = Decimal


class QuestionSetInput(BaseModel):
    title: str = Field(min_length=1, max_length=255)
    description: str | None = Field(default=None, max_length=2000)

    _title = field_validator("title")(required_text)
    _description = field_validator("description")(blank_to_none)


class QuestionSetItemInput(BaseModel):
    question_id: UUID
    points: Points = Field(gt=0, le=999, decimal_places=2)


class QuestionSetItemsUpdate(BaseModel):
    items: list[QuestionSetItemInput] = Field(max_length=MAX_QUESTIONS)


class ExamInput(BaseModel):
    title: str = Field(min_length=1, max_length=255)
    exam_type: ExamType
    academic_year: int = Field(ge=2000, le=2100)
    term: Term
    nature: ExamNature = ExamNature.CLOSED
    starts_at: datetime | None = None
    ends_at: datetime | None = None
    duration_minutes: int = Field(ge=1, le=600)
    instructions: str | None = Field(default=None, max_length=limits.INSTRUCTIONS)
    show_answer_key: bool = False
    class_ids: list[UUID] = Field(min_length=1, max_length=100)

    _title = field_validator("title")(required_text)
    _instructions = field_validator("instructions")(blank_to_none)

    @model_validator(mode="after")
    def check_schedule(self):
        if (self.starts_at is None) != (self.ends_at is None):
            raise ValueError("starts_at and ends_at must be set together")
        if self.starts_at is not None:
            if self.starts_at.tzinfo is None or self.ends_at.tzinfo is None:
                raise ValueError("Schedule must include a timezone")
            if self.ends_at <= self.starts_at:
                raise ValueError("ends_at must be after starts_at")
            if self.duration_minutes * 60 > (self.ends_at - self.starts_at).total_seconds():
                raise ValueError("duration_minutes must fit between starts_at and ends_at")
        return self


class ExamCreate(ExamInput):
    question_set_id: UUID


class AssemblyRule(BaseModel):
    topic_id: UUID | None = None
    question_type: QuestionType
    difficulty: Difficulty | None = None
    count: int = Field(ge=1, le=100)
    points: Points = Field(gt=0, le=999, decimal_places=2)


class AssembleRequest(BaseModel):
    rules: list[AssemblyRule] = Field(min_length=1, max_length=30)
    dry_run: bool = False


class AssembledQuestion(BaseModel):
    question_id: UUID
    points: Points
    question_type: QuestionType
    difficulty: Difficulty
    topic_name: str | None = None
    question_text: str
    used: bool


class AssembleResult(BaseModel):
    available: list[int]
    items: list[AssembledQuestion] = []


class DocumentVersion(str, Enum):
    QUESTIONS = "questions"
    KEY = "key"


class DocumentFormat(str, Enum):
    PDF = "pdf"
    DOCX = "docx"


class QuestionSetItemOut(BaseModel):
    question_id: UUID
    position: int
    points: Points
    question_type: QuestionType
    difficulty: Difficulty
    topic_name: str | None = None
    question_text: str


class QuestionSetSummary(BaseModel):
    id: UUID
    title: str
    description: str | None = None
    question_count: int
    total_points: Points
    exam_count: int
    created_at: datetime
    updated_at: datetime


class QuestionSetOut(QuestionSetSummary):
    assembly_rules: list[AssemblyRule] | None = None
    items: list[QuestionSetItemOut]


class QuestionSetRef(BaseModel):
    id: UUID
    title: str


class ExamOption(BaseModel):
    content: str
    is_correct: bool


class ExamQuestionOut(BaseModel):
    id: UUID
    question_id: UUID | None = None
    position: int
    points: Points
    question_type: QuestionType
    difficulty: Difficulty
    topic_name: str | None = None
    question_text: str
    options: list[ExamOption] = []
    answer_key: str | None = None
    accepted_answers: list[str] = []
    keywords: list[Keyword] = []
    rubric: str | None = None
    explanation: str | None = None


class ExamClassOut(BaseModel):
    id: UUID
    name: str


class AttemptState(str, Enum):
    NOT_STARTED = "not_started"
    IN_PROGRESS = "in_progress"
    SUBMITTED = "submitted"


class ExamParticipant(BaseModel):
    id: UUID
    name: str
    nrp: str | None = None
    class_id: UUID
    class_name: str
    attempt_id: UUID | None = None
    state: AttemptState
    started_at: datetime | None = None
    submitted_at: datetime | None = None
    violation_count: int = 0
    score: Points | None = None
    pending_review: int = 0


class ExamCourse(BaseModel):
    id: UUID
    code: str
    name: str


class ExamSummary(BaseModel):
    id: UUID
    question_set: QuestionSetRef | None = None
    title: str
    exam_type: ExamType
    academic_year: int
    term: Term
    nature: ExamNature
    starts_at: datetime | None = None
    ends_at: datetime | None = None
    duration_minutes: int
    question_count: int
    total_points: Points
    classes: list[ExamClassOut]
    status: ExamStatus
    show_answer_key: bool
    attempt_count: int
    created_at: datetime
    updated_at: datetime


class UpcomingExam(ExamSummary):
    course: ExamCourse


class ExamOut(ExamSummary):
    course: ExamCourse
    lecturer_name: str
    instructions: str | None = None
    questions: list[ExamQuestionOut]


class AnswerInput(BaseModel):
    selected_position: int | None = Field(default=None, ge=1, le=10)
    answer_text: str | None = Field(default=None, max_length=10000)


class ExamPublish(BaseModel):
    show_answer_key: bool


class AnswerGrade(BaseModel):
    score: Points = Field(ge=0, le=999, decimal_places=2)
    feedback: str | None = Field(default=None, max_length=2000)

    _feedback = field_validator("feedback")(blank_to_none)


class StudentAttempt(BaseModel):
    state: AttemptState
    started_at: datetime | None = None
    deadline_at: datetime | None = None
    submitted_at: datetime | None = None
    score: Points | None = None


class StudentExamSummary(BaseModel):
    id: UUID
    title: str
    exam_type: ExamType
    nature: ExamNature
    course: ExamCourse
    lecturer_name: str
    class_names: list[str]
    starts_at: datetime
    ends_at: datetime
    duration_minutes: int
    question_count: int
    total_points: Points
    results_published: bool
    show_answer_key: bool
    answer_key_available: bool
    attempt: StudentAttempt


class StudentExamOut(StudentExamSummary):
    instructions: str | None = None


class AttemptQuestion(BaseModel):
    id: UUID
    position: int
    points: Points
    question_type: QuestionType
    question_text: str
    options: list[str] = []
    selected_position: int | None = None
    answer_text: str | None = None


class AttemptOut(BaseModel):
    id: UUID
    exam_id: UUID
    exam_title: str
    course_name: str
    nature: ExamNature
    deadline_at: datetime
    server_time: datetime
    violation_count: int
    questions: list[AttemptQuestion]


class ViolationCount(BaseModel):
    violation_count: int


class AiGrading(BaseModel):
    suggested_score: Points | None = None
    llm_score: int | None = None
    keyword_score: Points | None = None
    matched_keywords: list[str] = []
    reason: str | None = None
    error_message: str | None = None


class AnsweredQuestion(BaseModel):
    id: UUID
    question: ExamQuestionOut
    selected_position: int | None = None
    answer_text: str | None = None
    status: AnswerStatus
    method: GradingMethod | None = None
    score: Points | None = None
    feedback: str | None = None
    ai: AiGrading | None = None


class ParticipantRef(BaseModel):
    id: UUID
    name: str
    nrp: str | None = None


class AttemptReview(BaseModel):
    id: UUID
    exam_id: UUID
    student: ParticipantRef
    started_at: datetime
    deadline_at: datetime
    submitted_at: datetime | None = None
    violation_count: int
    score: Points | None = None
    total_points: Points
    answers: list[AnsweredQuestion]


class ResultAnswer(BaseModel):
    id: UUID
    position: int
    points: Points
    question_type: QuestionType
    question_text: str
    options: list[str] = []
    selected_position: int | None = None
    answer_text: str | None = None


class ExamResult(BaseModel):
    exam_id: UUID
    title: str
    course: ExamCourse
    starts_at: datetime
    ends_at: datetime
    submitted_at: datetime
    score: Points
    total_points: Points
    show_answer_key: bool
    answer_key_available: bool
    answers: list[ResultAnswer]
    answer_key: list[AnsweredQuestion] = []
