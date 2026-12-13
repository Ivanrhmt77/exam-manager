import enum
import uuid

from sqlalchemy import Boolean, CheckConstraint, Column, DateTime, Index, String, text
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.sql import func

from app.database import Base, enum_check, str_enum


class UserRole(str, enum.Enum):
    ADMIN = "admin"
    LECTURER = "lecturer"
    STUDENT = "student"


class User(Base):
    __tablename__ = "users"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    email = Column(String, nullable=False)
    hashed_password = Column(String, nullable=False)
    name = Column(String, nullable=False)
    role = Column(str_enum(UserRole, 20), nullable=False)
    nip = Column(String, nullable=True)
    nrp = Column(String, nullable=True)
    is_active = Column(Boolean, nullable=False, default=True, server_default=text("true"))
    must_change_password = Column(
        Boolean, nullable=False, default=True, server_default=text("true")
    )
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    updated_at = Column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
        nullable=False,
    )

    __table_args__ = (
        Index("ix_users_email_unique", "email", unique=True),
        Index("ux_users_nip", "nip", unique=True, postgresql_where=text("nip IS NOT NULL")),
        Index("ux_users_nrp", "nrp", unique=True, postgresql_where=text("nrp IS NOT NULL")),
        Index("ix_users_role", "role"),
        enum_check("role", UserRole, "ck_users_role"),
        CheckConstraint("email = lower(email)", name="ck_users_email_lowercase"),
        CheckConstraint("role <> 'lecturer' OR nip IS NOT NULL", name="ck_users_lecturer_nip"),
        CheckConstraint("role <> 'student' OR nrp IS NOT NULL", name="ck_users_student_nrp"),
    )
