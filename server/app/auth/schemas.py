from pydantic import BaseModel, EmailStr, Field, field_validator

from app import limits
from app.users.schemas import UserOut


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(max_length=limits.PASSWORD)

    @field_validator("email")
    @classmethod
    def lowercase_email(cls, value: str) -> str:
        return value.lower()


class ChangePasswordRequest(BaseModel):
    current_password: str = Field(max_length=limits.PASSWORD)
    new_password: str = Field(min_length=8, max_length=limits.PASSWORD)


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    must_change_password: bool
    user: UserOut
