from datetime import timedelta

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.academic.models import AcademicPeriodStart, Class, ClassStudent, Course, Department, StudyProgram, Term, UserCourse
from app.academic.period import TERMS, Schedule, current_period, default_start, period_index, shift, today
from app.academic.schemas import AcademicYearCalendar, AdminSummary, CurrentPeriodOut, YearStartsSet
from app.database import get_db
from app.deps import get_current_user, require_role
from app.users.models import User, UserRole

router = APIRouter(tags=["academic"], dependencies=[Depends(require_role(UserRole.ADMIN))])
period_router = APIRouter(tags=["academic"], dependencies=[Depends(get_current_user)])


@router.get("/admin/summary", response_model=AdminSummary)
def admin_summary(db: Session = Depends(get_db)):
    def count(query) -> int:
        return db.scalar(query) or 0

    academic_year, term = current_period(db)
    active = (Class.academic_year == academic_year) & (Class.term == term)
    non_admin = User.role.in_([UserRole.LECTURER, UserRole.STUDENT])
    enrolled = select(ClassStudent.user_id).join(Class, ClassStudent.class_id == Class.id).where(active)
    return {
        "lecturers": count(select(func.count(User.id)).where(User.role == UserRole.LECTURER)),
        "students": count(select(func.count(User.id)).where(User.role == UserRole.STUDENT)),
        "courses": count(select(func.count(Course.id))),
        "classes": count(select(func.count(Class.id))),
        "active_classes": count(select(func.count(Class.id)).where(active)),
        "departments": count(select(func.count(Department.id))),
        "study_programs": count(select(func.count(StudyProgram.id))),
        "inactive_users": count(select(func.count(User.id)).where(non_admin, User.is_active.is_(False))),
        "password_not_changed": count(
            select(func.count(User.id)).where(non_admin, User.is_active.is_(True), User.must_change_password.is_(True))
        ),
        "courses_without_lecturer": count(
            select(func.count(Course.id)).where(~select(UserCourse.id).where(UserCourse.course_id == Course.id).exists())
        ),
        "active_classes_without_students": count(
            select(func.count(Class.id)).where(
                active, ~select(ClassStudent.id).where(ClassStudent.class_id == Class.id).exists()
            )
        ),
        "students_without_active_class": count(
            select(func.count(User.id)).where(
                User.role == UserRole.STUDENT, User.is_active.is_(True), User.id.not_in(enrolled)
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
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Completed periods cannot be rescheduled")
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
def get_current_academic_period(db: Session = Depends(get_db)):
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
