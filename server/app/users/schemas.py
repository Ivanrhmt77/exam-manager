from uuid import UUID

from pydantic import BaseModel, ConfigDict, EmailStr, field_validator, model_validator

from app.users.models import UserRole


def _blank_to_none(value: str | None) -> str | None:
    if value is None:
        return None
    value = value.strip()
    return value or None


def reject_null(value):
    if value is None:
        raise ValueError("must not be null")
    return value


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

    @field_validator("nip", "nrp")
    @classmethod
    def strip_identifier(cls, value: str | None) -> str | None:
        return _blank_to_none(value)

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

    _name_not_null = field_validator("name")(reject_null)

    @field_validator("nip", "nrp")
    @classmethod
    def strip_identifier(cls, value: str | None) -> str | None:
        return _blank_to_none(value)
