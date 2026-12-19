from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.academic.courses import get_lecturer
from app.academic.models import Class, ClassStudent, Course, UserCourse, class_label
from app.academic.period import with_status
from app.academic.schemas import (
    ClassCreate,
    ClassOut,
    ClassStudentOut,
    ClassStudentsAdd,
    ClassStudentsAddResult,
    ClassUpdate,
)
from app.database import commit_or_409, get_db, get_or_404
from app.deps import require_role
from app.users.models import User, UserRole

router = APIRouter(tags=["academic"], dependencies=[Depends(require_role(UserRole.ADMIN))])

CLASS_OPTIONS = (
    selectinload(Class.user_course).selectinload(UserCourse.course),
    selectinload(Class.user_course).selectinload(UserCourse.user),
)
CLASS_ORDER = (Class.academic_year.desc(), Class.term, Class.name)
CLASS_NOT_FOUND = "Class not found"
DUPLICATE_CLASS = "class_index already used for this assignment and period"


def class_students(db: Session, class_id: UUID) -> list[ClassStudent]:
    query = (
        select(ClassStudent)
        .join(User, ClassStudent.user_id == User.id)
        .where(ClassStudent.class_id == class_id)
        .options(selectinload(ClassStudent.user))
        .order_by(User.nrp)
    )
    return list(db.scalars(query).all())


@router.post("/classes", response_model=ClassOut, status_code=status.HTTP_201_CREATED)
def create_class(payload: ClassCreate, db: Session = Depends(get_db)):
    course = db.get(Course, payload.course_id)
    if course is None:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "course_id must reference an existing course")
    lecturer = get_lecturer(db, payload.lecturer_id, "lecturer_id must belong to an existing lecturer")

    user_course = db.scalar(
        select(UserCourse).where(UserCourse.course_id == course.id, UserCourse.user_id == lecturer.id)
    )
    if user_course is None:
        user_course = UserCourse(course_id=course.id, user_id=lecturer.id)
        db.add(user_course)
        db.flush()

    used = set(
        db.scalars(
            select(Class.class_index).where(
                Class.user_course_id == user_course.id,
                Class.academic_year == payload.academic_year,
                Class.term == payload.term,
            )
        )
    )
    class_index = next(index for index in range(len(used) + 1) if index not in used)
    cls = Class(
        **payload.model_dump(exclude={"course_id", "lecturer_id"}),
        user_course_id=user_course.id,
        class_index=class_index,
        name=f"{course.name} - Class {class_label(class_index)}",
    )
    db.add(cls)
    commit_or_409(db, DUPLICATE_CLASS)
    db.refresh(cls)
    return with_status(db, [cls])[0]


@router.get("/classes", response_model=list[ClassOut])
def list_classes(user_course_id: UUID | None = None, db: Session = Depends(get_db)):
    query = select(Class).options(*CLASS_OPTIONS).order_by(*CLASS_ORDER)
    if user_course_id is not None:
        query = query.where(Class.user_course_id == user_course_id)
    return with_status(db, db.scalars(query).all())


@router.get("/classes/{class_id}", response_model=ClassOut)
def get_class(class_id: UUID, db: Session = Depends(get_db)):
    return with_status(db, [get_or_404(db, Class, class_id, CLASS_NOT_FOUND)])[0]


@router.patch("/classes/{class_id}", response_model=ClassOut)
def update_class(class_id: UUID, payload: ClassUpdate, db: Session = Depends(get_db)):
    cls = get_or_404(db, Class, class_id, CLASS_NOT_FOUND)
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(cls, field, value)
    commit_or_409(db, DUPLICATE_CLASS)
    db.refresh(cls)
    return with_status(db, [cls])[0]


@router.delete("/classes/{class_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_class(class_id: UUID, db: Session = Depends(get_db)):
    cls = get_or_404(db, Class, class_id, CLASS_NOT_FOUND)
    db.delete(cls)
    db.commit()


@router.get("/classes/{class_id}/students", response_model=list[ClassStudentOut])
def list_class_students(class_id: UUID, db: Session = Depends(get_db)):
    get_or_404(db, Class, class_id, CLASS_NOT_FOUND)
    return class_students(db, class_id)


@router.post("/classes/{class_id}/students", response_model=ClassStudentsAddResult)
def add_class_students(class_id: UUID, payload: ClassStudentsAdd, db: Session = Depends(get_db)):
    get_or_404(db, Class, class_id, CLASS_NOT_FOUND)
    students = {
        user.nrp: user
        for user in db.scalars(
            select(User).where(User.role == UserRole.STUDENT, User.nrp.in_(payload.nrps))
        )
    }
    enrolled = set(
        db.scalars(
            select(ClassStudent.user_id).where(
                ClassStudent.class_id == class_id,
                ClassStudent.user_id.in_([user.id for user in students.values()]),
            )
        )
    )

    added, already_enrolled, not_found = [], [], []
    for nrp in payload.nrps:
        user = students.get(nrp)
        if user is None:
            not_found.append(nrp)
        elif user.id in enrolled:
            already_enrolled.append(nrp)
        else:
            entry = ClassStudent(class_id=class_id, user_id=user.id)
            db.add(entry)
            added.append(entry)
    commit_or_409(db, "Student is already enrolled in this class")
    for entry in added:
        db.refresh(entry)
    return {"added": added, "already_enrolled": already_enrolled, "not_found": not_found}


@router.delete(
    "/classes/{class_id}/students/{user_id}", status_code=status.HTTP_204_NO_CONTENT
)
def remove_class_student(class_id: UUID, user_id: UUID, db: Session = Depends(get_db)):
    get_or_404(db, Class, class_id, CLASS_NOT_FOUND)
    entry = db.scalar(
        select(ClassStudent).where(ClassStudent.class_id == class_id, ClassStudent.user_id == user_id)
    )
    if entry is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Student is not enrolled in this class")
    db.delete(entry)
    db.commit()
