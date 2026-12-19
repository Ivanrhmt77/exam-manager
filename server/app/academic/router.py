from datetime import timedelta
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session, selectinload

from app.academic.models import (
    AcademicPeriodStart,
    Class,
    ClassStudent,
    Course,
    CourseCategory,
    CourseDeliveryType,
    Term,
    UserCourse,
)
from app.academic.period import (
    TERMS,
    Schedule,
    current_period,
    default_start,
    period_index,
    shift,
    today,
    with_status,
)
from app.academic.schemas import (
    AcademicYearCalendar,
    AdminSummary,
    ClassCreate,
    ClassOut,
    ClassStudentOut,
    ClassStudentsAdd,
    ClassStudentsAddResult,
    ClassUpdate,
    CourseImportRequest,
    CourseImportResult,
    CourseCreate,
    CourseOut,
    CourseUpdate,
    CurrentPeriodOut,
    MyCourseOut,
    UserCourseCreate,
    UserCourseOut,
    YearStartsSet,
)
from app.database import commit_or_409, get_db, get_or_404
from app.deps import get_current_user, require_course_access, require_role
from app.users.models import User, UserRole

router = APIRouter(tags=["academic"], dependencies=[Depends(require_role(UserRole.ADMIN))])
me_router = APIRouter(prefix="/me", tags=["me"])
period_router = APIRouter(tags=["academic"])

CLASS_LOAD = selectinload(Class.user_course).selectinload(UserCourse.course)
CLASS_LECTURER_LOAD = selectinload(Class.user_course).selectinload(UserCourse.user)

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


@router.post("/courses/import", response_model=CourseImportResult)
def import_courses(payload: CourseImportRequest, db: Session = Depends(get_db)):
    codes = [row.code.strip() for row in payload.rows if row.code.strip()]
    taken = set(db.scalars(select(Course.code).where(Course.code.in_(codes))))
    categories = {item.value for item in CourseCategory}
    delivery_types = {item.value for item in CourseDeliveryType}

    seen, created, skipped = set(), [], []
    for row in payload.rows:
        code, name = row.code.strip(), row.name.strip()
        credits = row.credits.strip()
        category = row.category.strip().upper()
        delivery_type = row.delivery_type.strip().lower()
        if not code:
            reason = "missing_code"
        elif not name:
            reason = "missing_name"
        elif not (credits.isdigit() and len(credits) <= 2):
            reason = "invalid_credits"
        elif category not in categories:
            reason = "invalid_category"
        elif delivery_type not in delivery_types:
            reason = "invalid_delivery_type"
        elif code in seen:
            reason = "duplicate_in_file"
        elif code in taken:
            reason = "code_exists"
        else:
            reason = None
        if code:
            seen.add(code)
        if reason:
            skipped.append({"line": row.line, "reason": reason})
            continue
        course = Course(
            code=code,
            name=name,
            description=row.description.strip() or None,
            credits=int(credits),
            category=category,
            delivery_type=delivery_type,
        )
        db.add(course)
        created.append(course)

    commit_or_409(db, "Course code already registered")
    for course in created:
        db.refresh(course)
    return {"created": created, "skipped": skipped}


@router.get("/courses", response_model=list[CourseOut])
def list_courses(db: Session = Depends(get_db)):
    query = select(Course).options(selectinload(Course.lecturers)).order_by(Course.code)
    return db.scalars(query).all()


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
    course = db.get(Course, payload.course_id)
    if course is None:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "course_id must reference an existing course")
    lecturer = db.get(User, payload.lecturer_id)
    if lecturer is None or lecturer.role != UserRole.LECTURER:
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST, "lecturer_id must belong to an existing lecturer"
        )

    user_course = db.scalar(
        select(UserCourse).where(
            UserCourse.course_id == course.id, UserCourse.user_id == lecturer.id
        )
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
    query = (
        select(Class)
        .options(CLASS_LOAD, CLASS_LECTURER_LOAD)
        .order_by(Class.academic_year.desc(), Class.term, Class.name)
    )
    if user_course_id is not None:
        query = query.where(Class.user_course_id == user_course_id)
    return with_status(db, db.scalars(query).all())


@router.get("/classes/{class_id}", response_model=ClassOut)
def get_class(class_id: UUID, db: Session = Depends(get_db)):
    return with_status(db, [get_or_404(db, Class, class_id, "Class not found")])[0]


@router.patch("/classes/{class_id}", response_model=ClassOut)
def update_class(class_id: UUID, payload: ClassUpdate, db: Session = Depends(get_db)):
    cls = get_or_404(db, Class, class_id, "Class not found")
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(cls, field, value)
    commit_or_409(db, DUPLICATE_CLASS)
    db.refresh(cls)
    return with_status(db, [cls])[0]


@router.delete("/classes/{class_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_class(class_id: UUID, db: Session = Depends(get_db)):
    cls = get_or_404(db, Class, class_id, "Class not found")
    db.delete(cls)
    db.commit()


def _class_students(db: Session, class_id: UUID) -> list[ClassStudent]:
    query = (
        select(ClassStudent)
        .join(User, ClassStudent.user_id == User.id)
        .where(ClassStudent.class_id == class_id)
        .options(selectinload(ClassStudent.user))
        .order_by(User.nrp)
    )
    return list(db.scalars(query).all())


@router.get("/classes/{class_id}/students", response_model=list[ClassStudentOut])
def list_class_students(class_id: UUID, db: Session = Depends(get_db)):
    get_or_404(db, Class, class_id, "Class not found")
    return _class_students(db, class_id)


@router.post("/classes/{class_id}/students", response_model=ClassStudentsAddResult)
def add_class_students(class_id: UUID, payload: ClassStudentsAdd, db: Session = Depends(get_db)):
    get_or_404(db, Class, class_id, "Class not found")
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
    get_or_404(db, Class, class_id, "Class not found")
    entry = db.scalar(
        select(ClassStudent).where(
            ClassStudent.class_id == class_id, ClassStudent.user_id == user_id
        )
    )
    if entry is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Student is not enrolled in this class")
    db.delete(entry)
    db.commit()


@router.get("/admin/summary", response_model=AdminSummary)
def admin_summary(db: Session = Depends(get_db)):
    def count(query) -> int:
        return db.scalar(query) or 0

    academic_year, term = current_period(db)
    return {
        "lecturers": count(select(func.count(User.id)).where(User.role == UserRole.LECTURER)),
        "students": count(select(func.count(User.id)).where(User.role == UserRole.STUDENT)),
        "courses": count(select(func.count(Course.id))),
        "classes": count(select(func.count(Class.id))),
        "active_classes": count(
            select(func.count(Class.id)).where(
                Class.academic_year == academic_year, Class.term == term
            )
        ),
    }


def _year_calendar(db: Session, academic_year: int) -> dict:
    schedule = Schedule(db)
    current = schedule.current(today())
    first = (academic_year, Term.ODD)
    return {
        "academic_year": academic_year,
        "current_academic_year": current[0],
        "earliest_start": schedule.start(shift(first, -1)) + timedelta(days=1),
        "next_year_start": schedule.start(shift(first, len(TERMS))),
        "periods": [
            {
                "term": term,
                "start_date": schedule.start((academic_year, term)),
                "default_start_date": default_start((academic_year, term)),
                "custom": (academic_year, term) in schedule.custom,
                "current": (academic_year, term) == current,
            }
            for term in TERMS
        ],
    }


@router.get("/admin/academic-calendar", response_model=AcademicYearCalendar)
def get_academic_calendar(academic_year: int | None = None, db: Session = Depends(get_db)):
    if academic_year is None:
        academic_year = current_period(db)[0]
    return _year_calendar(db, academic_year)


@router.put("/admin/academic-calendar/{academic_year}", response_model=AcademicYearCalendar)
def set_academic_calendar(academic_year: int, payload: YearStartsSet, db: Session = Depends(get_db)):
    calendar = _year_calendar(db, academic_year)
    starts = [getattr(payload, term.value) for term in TERMS]
    in_order = all(earlier < later for earlier, later in zip(starts, starts[1:]))
    if not in_order or starts[0] < calendar["earliest_start"] or starts[-1] >= calendar["next_year_start"]:
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_CONTENT, "Start dates must be in semester order within the academic year"
        )
    schedule = Schedule(db)
    current = period_index(schedule.current(today()))
    for term, start_date in zip(TERMS, starts):
        period = (academic_year, term)
        if period_index(period) < current and start_date != schedule.start(period):
            raise HTTPException(
                status.HTTP_422_UNPROCESSABLE_CONTENT, "Completed periods cannot be rescheduled"
            )
    rows = {
        Term(row.term): row
        for row in db.scalars(
            select(AcademicPeriodStart).where(AcademicPeriodStart.academic_year == academic_year)
        )
    }
    for term, start_date in zip(TERMS, starts):
        row = rows.get(term)
        if start_date == default_start((academic_year, term)):
            if row is not None:
                db.delete(row)
        elif row is None:
            db.add(AcademicPeriodStart(academic_year=academic_year, term=term, start_date=start_date))
        else:
            row.start_date = start_date
    db.commit()
    return _year_calendar(db, academic_year)


@period_router.get("/academic-period", response_model=CurrentPeriodOut)
def get_current_academic_period(
    user: User = Depends(get_current_user), db: Session = Depends(get_db)
):
    schedule = Schedule(db)
    current = schedule.current(today())
    following = shift(current, 1)
    return {
        "academic_year": current[0],
        "term": current[1],
        "start_date": schedule.start(current),
        "next_academic_year": following[0],
        "next_term": following[1],
        "next_start_date": schedule.start(following),
    }


def _my_classes(user: User):
    return (
        select(Class)
        .join(UserCourse, Class.user_course_id == UserCourse.id)
        .where(UserCourse.user_id == user.id)
        .options(CLASS_LOAD, CLASS_LECTURER_LOAD)
    )


def _get_my_class(db: Session, user: User, class_id: UUID) -> Class:
    cls = db.scalar(_my_classes(user).where(Class.id == class_id))
    if cls is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Class not found")
    return cls


@me_router.get("/courses", response_model=list[MyCourseOut])
def my_courses(
    user: User = Depends(require_role(UserRole.LECTURER)), db: Session = Depends(get_db)
):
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


@me_router.get("/courses/{course_id}", response_model=CourseOut)
def my_course(course: Course = Depends(require_course_access)):
    return course


@me_router.get("/classes", response_model=list[ClassOut])
def my_classes(
    user: User = Depends(require_role(UserRole.LECTURER)), db: Session = Depends(get_db)
):
    query = _my_classes(user).order_by(Class.academic_year.desc(), Class.term, Class.name)
    return with_status(db, db.scalars(query).all())


@me_router.get("/classes/{class_id}", response_model=ClassOut)
def my_class(
    class_id: UUID,
    user: User = Depends(require_role(UserRole.LECTURER)),
    db: Session = Depends(get_db),
):
    return with_status(db, [_get_my_class(db, user, class_id)])[0]


@me_router.get("/classes/{class_id}/students", response_model=list[ClassStudentOut])
def my_class_students(
    class_id: UUID,
    user: User = Depends(require_role(UserRole.LECTURER)),
    db: Session = Depends(get_db),
):
    _get_my_class(db, user, class_id)
    return _class_students(db, class_id)
