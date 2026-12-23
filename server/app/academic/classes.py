from datetime import time
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app import limits
from app.academic.models import Class, ClassStudent, Course, Term, UserCourse, class_label
from app.academic.period import current_period, with_class_info
from app.academic.schemas import (
    ClassCreate,
    ClassImportRequest,
    ClassImportResult,
    ClassImportRow,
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
TERMS = {term.value for term in Term}
DAYS = ("Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu")


def class_students(db: Session, class_id: UUID) -> list[ClassStudent]:
    query = (
        select(ClassStudent)
        .join(User, ClassStudent.user_id == User.id)
        .where(ClassStudent.class_id == class_id)
        .options(selectinload(ClassStudent.user))
        .order_by(User.nrp)
    )
    return list(db.scalars(query).all())


def add_class(db: Session, user_course: UserCourse, academic_year: int, term: Term, **schedule) -> Class:
    used = set(
        db.scalars(
            select(Class.class_index).where(
                Class.user_course_id == user_course.id,
                Class.academic_year == academic_year,
                Class.term == term,
            )
        )
    )
    class_index = next(index for index in range(len(used) + 1) if index not in used)
    cls = Class(
        **schedule,
        academic_year=academic_year,
        term=term,
        user_course_id=user_course.id,
        class_index=class_index,
        name=f"{user_course.course.name} - Class {class_label(class_index)}",
    )
    db.add(cls)
    db.flush()
    return cls


@router.post("/classes", response_model=ClassOut, status_code=status.HTTP_201_CREATED)
def create_class(payload: ClassCreate, db: Session = Depends(get_db)):
    user_course = db.scalar(
        select(UserCourse).where(
            UserCourse.course_id == payload.course_id, UserCourse.user_id == payload.lecturer_id
        )
    )
    if user_course is None:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Lecturer is not assigned to this course")
    cls = add_class(db, user_course, **payload.model_dump(exclude={"course_id", "lecturer_id"}))
    commit_or_409(db, DUPLICATE_CLASS)
    db.refresh(cls)
    return with_class_info(db, [cls])[0]


def parse_times(row: ClassImportRow) -> tuple[time | None, time | None] | None:
    try:
        return tuple(
            time.fromisoformat(value.strip()) if value.strip() else None
            for value in (row.schedule_start_time, row.schedule_end_time)
        )
    except ValueError:
        return None


def import_reason(row: ClassImportRow, course: Course | None, lecturer: User | None) -> str | None:
    year, term, day = row.academic_year.strip(), row.term.strip(), row.schedule_day.strip()
    times = parse_times(row)
    if not row.course_code.strip():
        return "missing_course_code"
    if course is None:
        return "course_not_found"
    if not row.nip.strip():
        return "missing_nip"
    if lecturer is None:
        return "lecturer_not_found"
    if not lecturer.is_active:
        return "lecturer_inactive"
    if bool(year) != bool(term):
        return "incomplete_period"
    if year and not (year.isdigit() and 2000 <= int(year) <= 2100):
        return "invalid_year"
    if term and term not in TERMS:
        return "invalid_term"
    if day and day not in DAYS:
        return "invalid_day"
    if times is None:
        return "invalid_time"
    if times[0] and times[1] and times[1] <= times[0]:
        return "invalid_time_range"
    if len(row.room.strip()) > limits.ROOM:
        return "too_long"
    return None


@router.post("/classes/import", response_model=ClassImportResult)
def import_classes(payload: ClassImportRequest, db: Session = Depends(get_db)):
    codes = {row.course_code.strip() for row in payload.rows}
    nips = {row.nip.strip() for row in payload.rows}
    courses = {course.code: course for course in db.scalars(select(Course).where(Course.code.in_(codes)))}
    lecturers = {
        user.nip: user
        for user in db.scalars(select(User).where(User.role == UserRole.LECTURER, User.nip.in_(nips)))
    }
    assignments = {
        (item.course_id, item.user_id): item
        for item in db.scalars(
            select(UserCourse)
            .where(UserCourse.course_id.in_([course.id for course in courses.values()]))
            .options(selectinload(UserCourse.course))
        )
    }
    current_year, current_term = current_period(db)

    created, skipped = [], []
    for row in payload.rows:
        course, lecturer = courses.get(row.course_code.strip()), lecturers.get(row.nip.strip())
        reason = import_reason(row, course, lecturer)
        if reason:
            skipped.append({"line": row.line, "reason": reason})
            continue
        user_course = assignments.get((course.id, lecturer.id))
        if user_course is None:
            user_course = UserCourse(course=course, user=lecturer)
            db.add(user_course)
            db.flush()
            assignments[(course.id, lecturer.id)] = user_course
        start, end = parse_times(row)
        created.append(
            add_class(
                db,
                user_course,
                int(row.academic_year.strip() or current_year),
                Term(row.term.strip() or current_term),
                schedule_day=row.schedule_day.strip() or None,
                schedule_start_time=start,
                schedule_end_time=end,
                room=row.room.strip() or None,
            )
        )

    commit_or_409(db, DUPLICATE_CLASS)
    for cls in created:
        db.refresh(cls)
    return {"created": with_class_info(db, created), "skipped": skipped}


@router.get("/classes", response_model=list[ClassOut])
def list_classes(user_course_id: UUID | None = None, db: Session = Depends(get_db)):
    query = select(Class).options(*CLASS_OPTIONS).order_by(*CLASS_ORDER)
    if user_course_id is not None:
        query = query.where(Class.user_course_id == user_course_id)
    return with_class_info(db, db.scalars(query).all())


@router.get("/classes/{class_id}", response_model=ClassOut)
def get_class(class_id: UUID, db: Session = Depends(get_db)):
    return with_class_info(db, [get_or_404(db, Class, class_id, CLASS_NOT_FOUND)])[0]


@router.patch("/classes/{class_id}", response_model=ClassOut)
def update_class(class_id: UUID, payload: ClassUpdate, db: Session = Depends(get_db)):
    cls = get_or_404(db, Class, class_id, CLASS_NOT_FOUND)
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(cls, field, value)
    commit_or_409(db, DUPLICATE_CLASS)
    db.refresh(cls)
    return with_class_info(db, [cls])[0]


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
