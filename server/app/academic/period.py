from datetime import date, datetime, timedelta, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.academic.models import AcademicPeriodStart, Class, ClassStatus, ClassStudent, StudyProgram, Term
from app.users.models import User

WIB = timezone(timedelta(hours=7))
TERMS = [Term.ODD, Term.ODD_SHORT, Term.EVEN, Term.EVEN_SHORT]

Period = tuple[int, Term]


def today() -> date:
    return datetime.now(WIB).date()


def auto_period(day: date) -> Period:
    if day.month >= 8:
        return day.year, Term.ODD
    if day.month == 1:
        return day.year - 1, Term.ODD_SHORT
    if day.month <= 6:
        return day.year - 1, Term.EVEN
    return day.year - 1, Term.EVEN_SHORT


def default_start(period: Period) -> date:
    year, term = period
    return {
        Term.ODD: date(year, 8, 1),
        Term.ODD_SHORT: date(year + 1, 1, 1),
        Term.EVEN: date(year + 1, 2, 1),
        Term.EVEN_SHORT: date(year + 1, 7, 1),
    }[Term(term)]


def period_index(period: Period) -> int:
    return period[0] * len(TERMS) + TERMS.index(Term(period[1]))


def shift(period: Period, steps: int) -> Period:
    year, order = divmod(period_index(period) + steps, len(TERMS))
    return year, TERMS[order]


class Schedule:
    def __init__(self, db: Session):
        self.custom = {
            (row.academic_year, Term(row.term)): row.start_date
            for row in db.scalars(select(AcademicPeriodStart))
        }

    def start(self, period: Period) -> date:
        return self.custom.get((period[0], Term(period[1])), default_start(period))

    def current(self, day: date) -> Period:
        candidates = [shift(auto_period(day), steps) for steps in range(-2, 3)]
        return max((p for p in candidates if self.start(p) <= day), key=self.start)


def current_period(db: Session) -> Period:
    return Schedule(db).current(today())


def class_status(academic_year: int, term: Term, current: Period) -> ClassStatus:
    period, now = period_index((academic_year, term)), period_index(current)
    if period == now:
        return ClassStatus.ACTIVE
    return ClassStatus.COMPLETED if period < now else ClassStatus.UPCOMING


def class_programs(db: Session, class_ids: list) -> dict:
    query = (
        select(ClassStudent.class_id, StudyProgram)
        .join(User, User.id == ClassStudent.user_id)
        .join(StudyProgram, StudyProgram.id == User.study_program_id)
        .where(ClassStudent.class_id.in_(class_ids))
        .options(selectinload(StudyProgram.department))
        .distinct()
    )
    programs = {}
    for class_id, program in db.execute(query):
        programs.setdefault(class_id, []).append(program)
    return {key: sorted(value, key=lambda program: program.label) for key, value in programs.items()}


def with_class_info(db: Session, classes: list[Class]) -> list[Class]:
    current = current_period(db)
    programs = class_programs(db, [cls.id for cls in classes]) if classes else {}
    for cls in classes:
        cls.status = class_status(cls.academic_year, cls.term, current)
        cls.study_programs = programs.get(cls.id, [])
    return classes
