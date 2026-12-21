from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from app.academic.classes import CLASS_OPTIONS, CLASS_ORDER, class_students
from app.academic.models import Class, Course, UserCourse
from app.academic.period import current_period, with_class_info
from app.academic.schemas import ClassOut, ClassStudentOut, CourseOut, MyCourseOut
from app.database import get_db
from app.deps import require_course_access, require_lecturer
from app.users.models import User

router = APIRouter(prefix="/me", tags=["me"])


def _my_classes(user: User):
    return (
        select(Class)
        .join(UserCourse, Class.user_course_id == UserCourse.id)
        .where(UserCourse.user_id == user.id)
        .options(*CLASS_OPTIONS)
    )


def _get_my_class(db: Session, user: User, class_id: UUID) -> Class:
    cls = db.scalar(_my_classes(user).where(Class.id == class_id))
    if cls is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Class not found")
    return cls


@router.get("/courses", response_model=list[MyCourseOut])
def my_courses(user: User = Depends(require_lecturer), db: Session = Depends(get_db)):
    query = (
        select(Course)
        .join(UserCourse, UserCourse.course_id == Course.id)
        .where(UserCourse.user_id == user.id)
        .options(selectinload(Course.lecturers))
        .order_by(Course.code)
    )
    courses = db.scalars(query).all()
    academic_year, term = current_period(db)
    counts = dict(
        db.execute(
            select(UserCourse.course_id, func.count(Class.id))
            .join(Class, Class.user_course_id == UserCourse.id)
            .where(
                UserCourse.user_id == user.id,
                Class.academic_year == academic_year,
                Class.term == term,
            )
            .group_by(UserCourse.course_id)
        ).all()
    )
    for course in courses:
        course.active_class_count = counts.get(course.id, 0)
    return courses


@router.get("/courses/{course_id}", response_model=CourseOut)
def my_course(course: Course = Depends(require_course_access)):
    return course


@router.get("/classes", response_model=list[ClassOut])
def my_classes(user: User = Depends(require_lecturer), db: Session = Depends(get_db)):
    query = _my_classes(user).order_by(*CLASS_ORDER)
    return with_class_info(db, db.scalars(query).all())


@router.get("/classes/{class_id}", response_model=ClassOut)
def my_class(class_id: UUID, user: User = Depends(require_lecturer), db: Session = Depends(get_db)):
    return with_class_info(db, [_get_my_class(db, user, class_id)])[0]


@router.get("/classes/{class_id}/students", response_model=list[ClassStudentOut])
def my_class_students(
    class_id: UUID, user: User = Depends(require_lecturer), db: Session = Depends(get_db)
):
    _get_my_class(db, user, class_id)
    return class_students(db, class_id)
