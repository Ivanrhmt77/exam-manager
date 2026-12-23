from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from app.academic.models import LEVEL_LABELS, Department, StudyProgram, StudyProgramLevel
from app.academic.schemas import (
    DepartmentInput,
    DepartmentOut,
    StudyProgramImportRequest,
    StudyProgramImportResult,
    StudyProgramInput,
    StudyProgramOut,
)
from app.database import commit_or_409, get_db, get_or_404
from app.deps import require_role
from app.users.models import User, UserRole

router = APIRouter(tags=["academic"], dependencies=[Depends(require_role(UserRole.ADMIN))])

DEPARTMENT_NOT_FOUND = "Department not found"
STUDY_PROGRAM_NOT_FOUND = "Study program not found"
DUPLICATE_DEPARTMENT = "Department code or name already registered"
DUPLICATE_STUDY_PROGRAM = "Study program already registered"


def normalize(value: str) -> str:
    return " ".join(value.lower().split())


def program_lookup(db: Session) -> dict[str, StudyProgram]:
    programs = db.scalars(select(StudyProgram).options(selectinload(StudyProgram.department)))
    return {normalize(program.label): program for program in programs}


def department_lookup(db: Session) -> dict[str, Department]:
    lookup = {}
    for department in db.scalars(select(Department)):
        lookup[normalize(department.code)] = department
        lookup[normalize(department.name)] = department
    return lookup


def require_study_program(db: Session, program_id: UUID) -> StudyProgram:
    program = db.get(StudyProgram, program_id)
    if program is None:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "study_program_id must reference an existing study program")
    return program


def require_department(db: Session, department_id: UUID) -> Department:
    department = db.get(Department, department_id)
    if department is None:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "department_id must reference an existing department")
    return department


def counts(db: Session, column) -> dict[UUID, int]:
    return dict(db.execute(select(column, func.count()).where(column.is_not(None)).group_by(column)).all())


def with_department_counts(db: Session, departments: list[Department]) -> list[Department]:
    totals = counts(db, StudyProgram.department_id)
    for department in departments:
        department.study_program_count = totals.get(department.id, 0)
    return departments


def with_program_counts(db: Session, programs: list[StudyProgram]) -> list[StudyProgram]:
    students = counts(db, User.study_program_id)
    for program in programs:
        program.student_count = students.get(program.id, 0)
    return programs


@router.get("/departments", response_model=list[DepartmentOut])
def list_departments(db: Session = Depends(get_db)):
    return with_department_counts(db, list(db.scalars(select(Department).order_by(Department.code))))


@router.post("/departments", response_model=DepartmentOut, status_code=status.HTTP_201_CREATED)
def create_department(payload: DepartmentInput, db: Session = Depends(get_db)):
    department = Department(**payload.model_dump())
    db.add(department)
    commit_or_409(db, DUPLICATE_DEPARTMENT)
    db.refresh(department)
    return with_department_counts(db, [department])[0]


@router.put("/departments/{department_id}", response_model=DepartmentOut)
def update_department(department_id: UUID, payload: DepartmentInput, db: Session = Depends(get_db)):
    department = get_or_404(db, Department, department_id, DEPARTMENT_NOT_FOUND)
    for field, value in payload.model_dump().items():
        setattr(department, field, value)
    commit_or_409(db, DUPLICATE_DEPARTMENT)
    db.refresh(department)
    return with_department_counts(db, [department])[0]


@router.delete("/departments/{department_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_department(department_id: UUID, db: Session = Depends(get_db)):
    db.delete(get_or_404(db, Department, department_id, DEPARTMENT_NOT_FOUND))
    commit_or_409(db, "Department still has study programs or lecturers")


@router.get("/study-programs", response_model=list[StudyProgramOut])
def list_study_programs(db: Session = Depends(get_db)):
    query = (
        select(StudyProgram)
        .join(Department, StudyProgram.department_id == Department.id)
        .options(selectinload(StudyProgram.department))
        .order_by(Department.code, StudyProgram.level, StudyProgram.name)
    )
    return with_program_counts(db, list(db.scalars(query)))


@router.post("/study-programs", response_model=StudyProgramOut, status_code=status.HTTP_201_CREATED)
def create_study_program(payload: StudyProgramInput, db: Session = Depends(get_db)):
    require_department(db, payload.department_id)
    program = StudyProgram(**payload.model_dump())
    db.add(program)
    commit_or_409(db, DUPLICATE_STUDY_PROGRAM)
    db.refresh(program)
    return with_program_counts(db, [program])[0]


@router.post("/study-programs/import", response_model=StudyProgramImportResult)
def import_study_programs(payload: StudyProgramImportRequest, db: Session = Depends(get_db)):
    departments = department_lookup(db)
    taken = set(program_lookup(db))
    levels = {item.value: item for item in StudyProgramLevel}

    seen, created, skipped = set(), [], []
    for row in payload.rows:
        department_key, name = normalize(row.department), " ".join(row.name.split())
        level = levels.get(row.level.strip().lower())
        key = normalize(f"{LEVEL_LABELS[level]} {name}") if level and name else None
        if not department_key:
            reason = "missing_department"
        elif department_key not in departments:
            reason = "department_not_found"
        elif level is None:
            reason = "invalid_level"
        elif not name:
            reason = "missing_name"
        elif len(name) > 255:
            reason = "name_too_long"
        elif key in seen:
            reason = "duplicate_in_file"
        elif key in taken:
            reason = "program_exists"
        else:
            reason = None
        if key:
            seen.add(key)
        if reason:
            skipped.append({"line": row.line, "reason": reason})
            continue
        program = StudyProgram(department_id=departments[department_key].id, level=level, name=name)
        db.add(program)
        created.append(program)

    commit_or_409(db, DUPLICATE_STUDY_PROGRAM)
    for program in created:
        db.refresh(program)
    return {"created": with_program_counts(db, created), "skipped": skipped}


@router.put("/study-programs/{program_id}", response_model=StudyProgramOut)
def update_study_program(program_id: UUID, payload: StudyProgramInput, db: Session = Depends(get_db)):
    program = get_or_404(db, StudyProgram, program_id, STUDY_PROGRAM_NOT_FOUND)
    require_department(db, payload.department_id)
    for field, value in payload.model_dump().items():
        setattr(program, field, value)
    commit_or_409(db, DUPLICATE_STUDY_PROGRAM)
    db.refresh(program)
    return with_program_counts(db, [program])[0]


@router.delete("/study-programs/{program_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_study_program(program_id: UUID, db: Session = Depends(get_db)):
    db.delete(get_or_404(db, StudyProgram, program_id, STUDY_PROGRAM_NOT_FOUND))
    commit_or_409(db, "Study program still has students")
