from datetime import time
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.academic.models import ClassStatus, CourseCategory, CourseDeliveryType, Term
from app.users.schemas import UserOut, reject_null


class CourseOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    code: str
    name: str
    description: str | None = None
    credits: int
    category: CourseCategory
    delivery_type: CourseDeliveryType


class CourseCreate(BaseModel):
    code: str
    name: str
    description: str | None = None
    credits: int = Field(ge=0)
    category: CourseCategory
    delivery_type: CourseDeliveryType


class CourseUpdate(BaseModel):
    code: str | None = None
    name: str | None = None
    description: str | None = None
    credits: int | None = Field(default=None, ge=0)
    category: CourseCategory | None = None
    delivery_type: CourseDeliveryType | None = None

    _required_not_null = field_validator("code", "name", "credits", "category", "delivery_type")(
        reject_null
    )


class UserCourseOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    course_id: UUID
    user: UserOut


class UserCourseCreate(BaseModel):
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
    room: str | None = None


class ClassCreate(BaseModel):
    user_course_id: UUID
    class_index: int = Field(ge=0)
    academic_year: int
    term: Term
    schedule_day: str | None = None
    schedule_start_time: time | None = None
    schedule_end_time: time | None = None
    room: str | None = None


class ClassUpdate(BaseModel):
    academic_year: int | None = None
    term: Term | None = None
    status: ClassStatus | None = None
    schedule_day: str | None = None
    schedule_start_time: time | None = None
    schedule_end_time: time | None = None
    room: str | None = None

    _required_not_null = field_validator("academic_year", "term", "status")(reject_null)
