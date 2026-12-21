import enum
import uuid

from sqlalchemy import Column, Date, ForeignKey, Index, Integer, String, Time, func, select
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import column_property, relationship

from app.database import Base, enum_check, str_enum, timestamps


class CourseCategory(str, enum.Enum):
    MW = "MW"
    MPP = "MPP"
    MPI = "MPI"
    MPK = "MPK"
    MBKM = "MBKM"


class CourseDeliveryType(str, enum.Enum):
    THEORETICAL = "theoretical"
    PRACTICUM = "practicum"
    WORKSHOP = "workshop"


class Term(str, enum.Enum):
    ODD = "odd"
    EVEN = "even"
    ODD_SHORT = "odd_short"
    EVEN_SHORT = "even_short"


def class_label(class_index: int) -> str:
    label = ""
    n = class_index + 1
    while n > 0:
        n, rem = divmod(n - 1, 26)
        label = chr(ord("A") + rem) + label
    return label


class StudyProgramLevel(str, enum.Enum):
    D3 = "d3"
    STR = "str"
    LJ = "lj"


LEVEL_LABELS = {StudyProgramLevel.D3: "D3", StudyProgramLevel.STR: "S.Tr.", StudyProgramLevel.LJ: "LJ"}


class ClassStatus(str, enum.Enum):
    ACTIVE = "active"
    COMPLETED = "completed"
    UPCOMING = "upcoming"


class Department(Base):
    __tablename__ = "departments"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    code = Column(String(20), nullable=False)
    name = Column(String(255), nullable=False)
    created_at, updated_at = timestamps()

    __table_args__ = (
        Index("ux_departments_code", "code", unique=True),
        Index("ux_departments_name", "name", unique=True),
    )


class StudyProgram(Base):
    __tablename__ = "study_programs"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    department_id = Column(
        UUID(as_uuid=True), ForeignKey("departments.id", ondelete="RESTRICT"), nullable=False
    )
    level = Column(str_enum(StudyProgramLevel, 10), nullable=False)
    name = Column(String(255), nullable=False)
    created_at, updated_at = timestamps()

    department = relationship("Department")

    @property
    def label(self) -> str:
        return f"{LEVEL_LABELS[StudyProgramLevel(self.level)]} {self.name}"

    __table_args__ = (
        Index("ux_study_programs_level_name", "level", "name", unique=True),
        Index("ix_study_programs_department_id", "department_id"),
        enum_check("level", StudyProgramLevel, "ck_study_programs_level"),
    )


class Course(Base):
    __tablename__ = "courses"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    code = Column(String, nullable=False)
    name = Column(String, nullable=False)
    description = Column(String, nullable=True)
    credits = Column(Integer, nullable=False)
    category = Column(str_enum(CourseCategory, 10), nullable=False)
    delivery_type = Column(str_enum(CourseDeliveryType, 20), nullable=False)
    created_at, updated_at = timestamps()

    lecturers = relationship(
        "User", secondary="user_courses", viewonly=True, order_by="User.name"
    )

    __table_args__ = (
        Index("ix_courses_code_unique", "code", unique=True),
        enum_check("category", CourseCategory, "ck_courses_category"),
        enum_check("delivery_type", CourseDeliveryType, "ck_courses_delivery_type"),
    )


class UserCourse(Base):
    __tablename__ = "user_courses"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id = Column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    course_id = Column(
        UUID(as_uuid=True), ForeignKey("courses.id", ondelete="CASCADE"), nullable=False
    )
    created_at, updated_at = timestamps()

    course = relationship("Course")
    user = relationship("User")

    __table_args__ = (
        Index("ix_user_courses_user_id_course_id_unique", "user_id", "course_id", unique=True),
        Index("ix_user_courses_course_id", "course_id"),
    )


class Class(Base):
    __tablename__ = "classes"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_course_id = Column(
        UUID(as_uuid=True), ForeignKey("user_courses.id", ondelete="CASCADE"), nullable=False
    )
    class_index = Column(Integer, nullable=False)
    name = Column(String, nullable=False)
    academic_year = Column(Integer, nullable=False)
    term = Column(str_enum(Term, 20), nullable=False)
    schedule_day = Column(String, nullable=True)
    schedule_start_time = Column(Time, nullable=True)
    schedule_end_time = Column(Time, nullable=True)
    room = Column(String, nullable=True)
    created_at, updated_at = timestamps()

    user_course = relationship("UserCourse")
    students = relationship("User", secondary="class_students", viewonly=True)

    @property
    def course(self):
        return self.user_course.course

    @property
    def lecturer(self):
        return self.user_course.user

    __table_args__ = (
        Index(
            "ux_classes_user_course_period_index",
            "user_course_id",
            "academic_year",
            "term",
            "class_index",
            unique=True,
        ),
        Index("ix_classes_academic_year_term", "academic_year", "term"),
        enum_check("term", Term, "ck_classes_term"),
    )


class ClassStudent(Base):
    __tablename__ = "class_students"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    class_id = Column(
        UUID(as_uuid=True), ForeignKey("classes.id", ondelete="CASCADE"), nullable=False
    )
    user_id = Column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    created_at, updated_at = timestamps()

    class_ = relationship("Class")
    user = relationship("User")

    __table_args__ = (
        Index("ix_class_students_class_id_user_id_unique", "class_id", "user_id", unique=True),
        Index("ix_class_students_user_id", "user_id"),
    )


class AcademicPeriodStart(Base):
    __tablename__ = "academic_period_starts"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    academic_year = Column(Integer, nullable=False)
    term = Column(str_enum(Term, 20), nullable=False)
    start_date = Column(Date, nullable=False)
    created_at, updated_at = timestamps()

    __table_args__ = (
        Index("ux_academic_period_starts_period", "academic_year", "term", unique=True),
        enum_check("term", Term, "ck_academic_period_starts_term"),
    )


Class.student_count = column_property(
    select(func.count(ClassStudent.id))
    .where(ClassStudent.class_id == Class.id)
    .correlate_except(ClassStudent)
    .scalar_subquery()
)

UserCourse.class_count = column_property(
    select(func.count(Class.id))
    .where(Class.user_course_id == UserCourse.id)
    .correlate_except(Class)
    .scalar_subquery()
)
