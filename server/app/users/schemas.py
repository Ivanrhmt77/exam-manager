from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator, model_validator

from app import limits
from app.users.models import UserRole
from app.validators import blank_to_none, reject_null


class DepartmentBrief(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    code: str
    name: str


class StudyProgramBrief(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    level: str
    name: str
    label: str
    department: DepartmentBrief


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    email: EmailStr
    name: str
    role: UserRole
    nip: str | None = None
    nrp: str | None = None
    is_active: bool
    must_change_password: bool
    study_program: StudyProgramBrief | None = None
    department: DepartmentBrief | None = None


class UserCreate(BaseModel):
    email: EmailStr
    name: str = Field(max_length=limits.PERSON_NAME)
    role: UserRole
    nip: str | None = Field(default=None, max_length=limits.IDENTIFIER)
    nrp: str | None = Field(default=None, max_length=limits.IDENTIFIER)
    study_program_id: UUID | None = None
    department_id: UUID | None = None

    @field_validator("email")
    @classmethod
    def lowercase_email(cls, value: str) -> str:
        return value.lower()

    _identifiers = field_validator("nip", "nrp")(blank_to_none)

    @model_validator(mode="after")
    def validate_identifier(self):
        if self.role == UserRole.ADMIN:
            raise ValueError("Creating admin accounts via this endpoint is not supported")
        if self.role == UserRole.LECTURER and not (self.nip and self.department_id):
            raise ValueError("nip and department_id are required for lecturer role")
        if self.role == UserRole.STUDENT and not (self.nrp and self.study_program_id):
            raise ValueError("nrp and study_program_id are required for student role")
        if self.role == UserRole.LECTURER:
            self.study_program_id = None
        else:
            self.department_id = None
        return self


class UserUpdate(BaseModel):
    name: str | None = Field(default=None, max_length=limits.PERSON_NAME)
    nip: str | None = Field(default=None, max_length=limits.IDENTIFIER)
    nrp: str | None = Field(default=None, max_length=limits.IDENTIFIER)
    is_active: bool | None = None
    study_program_id: UUID | None = None
    department_id: UUID | None = None

    _required_not_null = field_validator("name", "is_active", "study_program_id", "department_id")(
        reject_null
    )
    _identifiers = field_validator("nip", "nrp")(blank_to_none)


class UserImportRow(BaseModel):
    line: int
    name: str = Field("", max_length=limits.IMPORT_CELL)
    email: str = Field("", max_length=limits.IMPORT_CELL)
    number: str = Field("", max_length=limits.IMPORT_CELL)
    study_program: str = Field("", max_length=limits.IMPORT_CELL)
    department: str = Field("", max_length=limits.IMPORT_CELL)


class UserImportRequest(BaseModel):
    role: Literal["lecturer", "student"]
    rows: list[UserImportRow] = Field(min_length=1, max_length=200)


class ImportSkipped(BaseModel):
    line: int
    reason: str


class UserImportResult(BaseModel):
    created: list[UserOut]
    skipped: list[ImportSkipped]
