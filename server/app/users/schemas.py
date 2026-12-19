from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator, model_validator

from app.users.models import UserRole
from app.validators import blank_to_none, reject_null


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


class UserCreate(BaseModel):
    email: EmailStr
    name: str
    role: UserRole
    nip: str | None = None
    nrp: str | None = None

    @field_validator("email")
    @classmethod
    def lowercase_email(cls, value: str) -> str:
        return value.lower()

    _identifiers = field_validator("nip", "nrp")(blank_to_none)

    @model_validator(mode="after")
    def validate_identifier(self):
        if self.role == UserRole.ADMIN:
            raise ValueError("Creating admin accounts via this endpoint is not supported")
        if self.role == UserRole.LECTURER and not self.nip:
            raise ValueError("nip is required for lecturer role")
        if self.role == UserRole.STUDENT and not self.nrp:
            raise ValueError("nrp is required for student role")
        return self


class UserUpdate(BaseModel):
    name: str | None = None
    nip: str | None = None
    nrp: str | None = None
    is_active: bool | None = None

    _required_not_null = field_validator("name", "is_active")(reject_null)
    _identifiers = field_validator("nip", "nrp")(blank_to_none)


class UserImportRow(BaseModel):
    line: int
    name: str = ""
    email: str = ""
    number: str = ""


class UserImportRequest(BaseModel):
    role: Literal["lecturer", "student"]
    rows: list[UserImportRow] = Field(min_length=1, max_length=200)


class ImportSkipped(BaseModel):
    line: int
    reason: str


class UserImportResult(BaseModel):
    created: list[UserOut]
    skipped: list[ImportSkipped]
