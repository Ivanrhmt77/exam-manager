from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.academic.models import Class, Course, UserCourse
from app.academic.schemas import (
    ClassCreate,
    ClassOut,
    ClassUpdate,
    CourseCreate,
    CourseOut,
    CourseUpdate,
    UserCourseCreate,
    UserCourseOut,
)
from app.database import commit_or_409, get_db, get_or_404
from app.deps import require_role
from app.users.models import User, UserRole

router = APIRouter(tags=["academic"], dependencies=[Depends(require_role(UserRole.ADMIN))])

CLASS_LABELS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ"


def class_label(class_index: int) -> str:
    label = ""
    n = class_index + 1
    while n > 0:
        n, rem = divmod(n - 1, 26)
        label = CLASS_LABELS[rem] + label
    return label


@router.post("/courses", response_model=CourseOut, status_code=status.HTTP_201_CREATED)
def create_course(payload: CourseCreate, db: Session = Depends(get_db)):
    if db.scalar(select(Course.id).where(Course.code == payload.code)):
        raise HTTPException(status.HTTP_409_CONFLICT, "Course code already registered")
    course = Course(**payload.model_dump())
    db.add(course)
    commit_or_409(db, "Course code already registered")
    db.refresh(course)
    return course


@router.get("/courses", response_model=list[CourseOut])
def list_courses(db: Session = Depends(get_db)):
    return db.scalars(select(Course).order_by(Course.created_at.desc())).all()


@router.get("/courses/{course_id}", response_model=CourseOut)
def get_course(course_id: UUID, db: Session = Depends(get_db)):
    return get_or_404(db, Course, course_id, "Course not found")


@router.patch("/courses/{course_id}", response_model=CourseOut)
def update_course(course_id: UUID, payload: CourseUpdate, db: Session = Depends(get_db)):
    course = get_or_404(db, Course, course_id, "Course not found")
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(course, field, value)
    commit_or_409(db, "Course code already registered")
    db.refresh(course)
    return course


@router.delete("/courses/{course_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_course(course_id: UUID, db: Session = Depends(get_db)):
    course = get_or_404(db, Course, course_id, "Course not found")
    db.delete(course)
    commit_or_409(db, "Course still has materials or questions")


@router.post(
    "/courses/{course_id}/lecturers",
    response_model=UserCourseOut,
    status_code=status.HTTP_201_CREATED,
)
def assign_lecturer(course_id: UUID, payload: UserCourseCreate, db: Session = Depends(get_db)):
    get_or_404(db, Course, course_id, "Course not found")
    lecturer = db.get(User, payload.user_id)
    if lecturer is None or lecturer.role != UserRole.LECTURER:
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST, "user_id must belong to an existing lecturer"
        )

    assignment = UserCourse(course_id=course_id, user_id=payload.user_id)
    db.add(assignment)
    commit_or_409(db, "Lecturer is already assigned to this course")
    db.refresh(assignment)
    return assignment


@router.get("/courses/{course_id}/lecturers", response_model=list[UserCourseOut])
def list_course_lecturers(course_id: UUID, db: Session = Depends(get_db)):
    get_or_404(db, Course, course_id, "Course not found")
    return db.scalars(select(UserCourse).where(UserCourse.course_id == course_id)).all()


@router.delete(
    "/courses/{course_id}/lecturers/{user_id}", status_code=status.HTTP_204_NO_CONTENT
)
def unassign_lecturer(course_id: UUID, user_id: UUID, db: Session = Depends(get_db)):
    get_or_404(db, Course, course_id, "Course not found")
    assignment = db.scalar(
        select(UserCourse).where(UserCourse.course_id == course_id, UserCourse.user_id == user_id)
    )
    if assignment is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Assignment not found")
    db.delete(assignment)
    db.commit()


DUPLICATE_CLASS = "class_index already used for this assignment and period"


@router.post("/classes", response_model=ClassOut, status_code=status.HTTP_201_CREATED)
def create_class(payload: ClassCreate, db: Session = Depends(get_db)):
    user_course = db.get(UserCourse, payload.user_course_id)
    if user_course is None:
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST,
            "user_course_id must reference an existing lecturer-course assignment",
        )
    cls = Class(
        **payload.model_dump(),
        name=f"{user_course.course.name} - Class {class_label(payload.class_index)}",
    )
    db.add(cls)
    commit_or_409(db, DUPLICATE_CLASS)
    db.refresh(cls)
    return cls


@router.get("/classes", response_model=list[ClassOut])
def list_classes(user_course_id: UUID | None = None, db: Session = Depends(get_db)):
    query = select(Class).order_by(Class.created_at.desc())
    if user_course_id is not None:
        query = query.where(Class.user_course_id == user_course_id)
    return db.scalars(query).all()


@router.get("/classes/{class_id}", response_model=ClassOut)
def get_class(class_id: UUID, db: Session = Depends(get_db)):
    return get_or_404(db, Class, class_id, "Class not found")


@router.patch("/classes/{class_id}", response_model=ClassOut)
def update_class(class_id: UUID, payload: ClassUpdate, db: Session = Depends(get_db)):
    cls = get_or_404(db, Class, class_id, "Class not found")
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(cls, field, value)
    commit_or_409(db, DUPLICATE_CLASS)
    db.refresh(cls)
    return cls


@router.delete("/classes/{class_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_class(class_id: UUID, db: Session = Depends(get_db)):
    cls = get_or_404(db, Class, class_id, "Class not found")
    db.delete(cls)
    db.commit()
