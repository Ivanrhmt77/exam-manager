from datetime import date, datetime, time
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app import limits
from app.academic.models import ClassStatus, CourseCategory, CourseDeliveryType, StudyProgramLevel, Term
from app.users.schemas import DepartmentBrief, ImportSkipped, StudyProgramBrief, UserOut
from app.validators import reject_null, required_text


class LecturerBrief(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    name: str
    nip: str | None = None


class CourseBrief(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    code: str
    name: str


class CourseOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    code: str
    name: str
    description: str | None = None
    credits: int
    category: CourseCategory
    delivery_type: CourseDeliveryType
    lecturers: list[LecturerBrief] = []


class MyCourseOut(CourseOut):
    active_class_count: int


class CourseCreate(BaseModel):
    code: str = Field(max_length=limits.CODE)
    name: str = Field(max_length=limits.NAME)
    description: str | None = Field(default=None, max_length=limits.DESCRIPTION)
    credits: int = Field(ge=0)
    category: CourseCategory
    delivery_type: CourseDeliveryType


class CourseImportRow(BaseModel):
    line: int
    code: str = Field("", max_length=limits.IMPORT_CELL)
    name: str = Field("", max_length=limits.IMPORT_CELL)
    description: str = Field("", max_length=limits.IMPORT_CELL)
    credits: str = Field("", max_length=limits.IMPORT_CELL)
    category: str = Field("", max_length=limits.IMPORT_CELL)
    delivery_type: str = Field("", max_length=limits.IMPORT_CELL)


class CourseImportRequest(BaseModel):
    rows: list[CourseImportRow] = Field(min_length=1, max_length=200)


class CourseImportResult(BaseModel):
    created: list[CourseOut]
    skipped: list[ImportSkipped]


class CourseUpdate(BaseModel):
    code: str | None = Field(default=None, max_length=limits.CODE)
    name: str | None = Field(default=None, max_length=limits.NAME)
    description: str | None = Field(default=None, max_length=limits.DESCRIPTION)
    credits: int | None = Field(default=None, ge=0)
    category: CourseCategory | None = None
    delivery_type: CourseDeliveryType | None = None

    _required_not_null = field_validator("code", "name", "credits", "category", "delivery_type")(
        reject_null
    )


class DepartmentOut(DepartmentBrief):
    study_program_count: int


class DepartmentInput(BaseModel):
    code: str = Field(max_length=20)
    name: str = Field(max_length=255)

    _text = field_validator("code", "name")(required_text)


class StudyProgramOut(StudyProgramBrief):
    student_count: int


class StudyProgramInput(BaseModel):
    department_id: UUID
    level: StudyProgramLevel
    name: str = Field(max_length=255)

    _text = field_validator("name")(required_text)


class StudyProgramImportRow(BaseModel):
    line: int
    department: str = Field("", max_length=limits.IMPORT_CELL)
    level: str = Field("", max_length=limits.IMPORT_CELL)
    name: str = Field("", max_length=limits.IMPORT_CELL)


class StudyProgramImportRequest(BaseModel):
    rows: list[StudyProgramImportRow] = Field(min_length=1, max_length=200)


class StudyProgramImportResult(BaseModel):
    created: list[StudyProgramOut]
    skipped: list[ImportSkipped]


class AssignmentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    course: CourseBrief
    user: UserOut
    class_count: int


class AssignmentCreate(BaseModel):
    course_id: UUID
    user_id: UUID


class ClassOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    user_course_id: UUID
    class_index: int
    name: str
    academic_year: int
    term: Term
    status: ClassStatus
    schedule_day: str | None = None
    schedule_start_time: time | None = None
    schedule_end_time: time | None = None
    room: str | None = Field(default=None, max_length=limits.ROOM)
    study_programs: list[StudyProgramBrief] = []
    course: CourseBrief
    lecturer: LecturerBrief
    student_count: int


class ClassCreate(BaseModel):
    course_id: UUID
    lecturer_id: UUID
    academic_year: int
    term: Term
    schedule_day: str | None = None
    schedule_start_time: time | None = None
    schedule_end_time: time | None = None
    room: str | None = Field(default=None, max_length=limits.ROOM)


class ClassImportRow(BaseModel):
    line: int
    course_code: str = Field("", max_length=limits.IMPORT_CELL)
    nip: str = Field("", max_length=limits.IMPORT_CELL)
    academic_year: str = Field("", max_length=limits.IMPORT_CELL)
    term: str = Field("", max_length=limits.IMPORT_CELL)
    schedule_day: str = Field("", max_length=limits.IMPORT_CELL)
    schedule_start_time: str = Field("", max_length=limits.IMPORT_CELL)
    schedule_end_time: str = Field("", max_length=limits.IMPORT_CELL)
    room: str = Field("", max_length=limits.IMPORT_CELL)


class ClassImportRequest(BaseModel):
    rows: list[ClassImportRow] = Field(min_length=1, max_length=200)


class ClassImportResult(BaseModel):
    created: list[ClassOut]
    skipped: list[ImportSkipped]


class ClassUpdate(BaseModel):
    academic_year: int | None = None
    term: Term | None = None
    schedule_day: str | None = None
    schedule_start_time: time | None = None
    schedule_end_time: time | None = None
    room: str | None = Field(default=None, max_length=limits.ROOM)

    _required_not_null = field_validator("academic_year", "term")(reject_null)


class ClassStudentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    user: UserOut
    created_at: datetime


class ClassStudentsAdd(BaseModel):
    nrps: list[str] = Field(min_length=1, max_length=500)

    @field_validator("nrps")
    @classmethod
    def clean_nrps(cls, values: list[str]) -> list[str]:
        cleaned = list(dict.fromkeys(value.strip() for value in values if value.strip()))
        if not cleaned:
            raise ValueError("at least one NRP is required")
        return cleaned


class ClassStudentsAddResult(BaseModel):
    added: list[ClassStudentOut]
    already_enrolled: list[str]
    not_found: list[str]


class AdminSummary(BaseModel):
    lecturers: int
    students: int
    courses: int
    classes: int
    active_classes: int
    departments: int
    study_programs: int
    inactive_users: int
    password_not_changed: int
    courses_without_lecturer: int
    active_classes_without_students: int
    students_without_active_class: int


class YearStartsSet(BaseModel):
    odd: date
    odd_short: date
    even: date
    even_short: date


class YearPeriod(BaseModel):
    term: Term
    start_date: date
    default_start_date: date
    custom: bool
    current: bool


class AcademicYearCalendar(BaseModel):
    academic_year: int
    current_academic_year: int
    earliest_start: date
    next_year_start: date
    periods: list[YearPeriod]


class CurrentPeriodOut(BaseModel):
    academic_year: int
    term: Term
    start_date: date
    next_academic_year: int
    next_term: Term
    next_start_date: date
