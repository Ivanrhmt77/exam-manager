from uuid import UUID

from email_validator import EmailNotValidError, validate_email
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from app import limits
from app.academic.models import StudyProgram
from app.academic.programs import (
    department_lookup,
    normalize,
    program_lookup,
    require_department,
    require_study_program,
)
from app.database import commit_or_409, get_db, get_or_404
from app.deps import require_role
from app.security import hash_password
from app.users.models import User, UserRole
from app.users.schemas import (
    UserCreate,
    UserImportRequest,
    UserImportResult,
    UserOut,
    UserUpdate,
)

router = APIRouter(
    prefix="/users",
    tags=["users"],
    dependencies=[Depends(require_role(UserRole.ADMIN))],
)

DUPLICATE_DETAIL = "Email, NIP, or NRP already registered"
USER_NOT_FOUND = "User not found"


def _initial_password(user: User) -> str:
    return user.nip if user.role == UserRole.LECTURER else user.nrp


def _normalize_email(value: str) -> str | None:
    try:
        return validate_email(value.strip(), check_deliverability=False).normalized.lower()
    except EmailNotValidError:
        return None


def _ensure_unique(db: Session, *, email=None, nip=None, nrp=None, exclude_id=None) -> None:
    for column, value, detail in (
        (User.email, email, "Email already registered"),
        (User.nip, nip, "NIP already registered"),
        (User.nrp, nrp, "NRP already registered"),
    ):
        if value is None:
            continue
        query = select(User.id).where(column == value)
        if exclude_id is not None:
            query = query.where(User.id != exclude_id)
        if db.scalar(query) is not None:
            raise HTTPException(status.HTTP_409_CONFLICT, detail)


@router.post("", response_model=UserOut, status_code=status.HTTP_201_CREATED)
def create_user(payload: UserCreate, db: Session = Depends(get_db)):
    _ensure_unique(db, email=payload.email, nip=payload.nip, nrp=payload.nrp)
    if payload.study_program_id:
        require_study_program(db, payload.study_program_id)
    if payload.department_id:
        require_department(db, payload.department_id)

    user = User(
        email=payload.email,
        name=payload.name,
        role=payload.role,
        nip=payload.nip,
        nrp=payload.nrp,
        study_program_id=payload.study_program_id,
        department_id=payload.department_id,
        must_change_password=True,
    )
    user.hashed_password = hash_password(_initial_password(user))
    db.add(user)
    commit_or_409(db, DUPLICATE_DETAIL)
    db.refresh(user)
    return user


@router.post("/import", response_model=UserImportResult)
def import_users(payload: UserImportRequest, db: Session = Depends(get_db)):
    role = UserRole(payload.role)
    lecturer = role == UserRole.LECTURER
    number_column = User.nip if lecturer else User.nrp
    units = department_lookup(db) if lecturer else program_lookup(db)
    rows = []
    for row in payload.rows:
        name, number = row.name.strip(), row.number.strip()
        email = _normalize_email(row.email) if row.email.strip() else None
        unit_text = (row.department if lecturer else row.study_program).strip()
        rows.append((row.line, name, email, number, unit_text))

    emails = [email for _, _, email, _, _ in rows if email]
    numbers = [number for _, _, _, number, _ in rows if number]
    taken_emails = set(db.scalars(select(func.lower(User.email)).where(func.lower(User.email).in_(emails))))
    taken_numbers = set(db.scalars(select(number_column).where(number_column.in_(numbers))))

    seen_emails, seen_numbers = set(), set()
    created, skipped = [], []
    for line, name, email, number, unit_text in rows:
        unit = units.get(normalize(unit_text))
        if not name:
            reason = "missing_name"
        elif email is None:
            reason = "invalid_email"
        elif not number:
            reason = "missing_number"
        elif len(name) > limits.PERSON_NAME or len(number) > limits.IDENTIFIER:
            reason = "too_long"
        elif not unit_text:
            reason = "missing_department" if lecturer else "missing_study_program"
        elif unit is None:
            reason = "department_not_found" if lecturer else "study_program_not_found"
        elif email in seen_emails or number in seen_numbers:
            reason = "duplicate_in_file"
        elif email in taken_emails:
            reason = "email_exists"
        elif number in taken_numbers:
            reason = "number_exists"
        else:
            reason = None
        if email:
            seen_emails.add(email)
        if number:
            seen_numbers.add(number)
        if reason:
            skipped.append({"line": line, "reason": reason})
            continue
        user = User(
            email=email,
            name=name,
            role=role,
            nip=number if lecturer else None,
            nrp=None if lecturer else number,
            department=unit if lecturer else None,
            study_program=None if lecturer else unit,
            hashed_password=hash_password(number),
            must_change_password=True,
        )
        db.add(user)
        created.append(user)

    commit_or_409(db, DUPLICATE_DETAIL)
    for user in created:
        db.refresh(user)
    return {"created": created, "skipped": skipped}


@router.get("", response_model=list[UserOut])
def list_users(role: UserRole | None = None, db: Session = Depends(get_db)):
    query = (
        select(User)
        .options(
            selectinload(User.department),
            selectinload(User.study_program).selectinload(StudyProgram.department),
        )
        .order_by(User.created_at.desc())
    )
    if role is not None:
        query = query.where(User.role == role)
    return db.scalars(query).all()


def _get_managed_user(db: Session, user_id: UUID) -> User:
    user = get_or_404(db, User, user_id, USER_NOT_FOUND)
    if user.role == UserRole.ADMIN:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Admin accounts cannot be managed via this endpoint")
    return user


@router.get("/{user_id}", response_model=UserOut)
def get_user(user_id: UUID, db: Session = Depends(get_db)):
    return get_or_404(db, User, user_id, USER_NOT_FOUND)


@router.patch("/{user_id}", response_model=UserOut)
def update_user(user_id: UUID, payload: UserUpdate, db: Session = Depends(get_db)):
    user = _get_managed_user(db, user_id)
    data = payload.model_dump(exclude_unset=True)
    if user.role == UserRole.LECTURER and not data.get("nip", user.nip):
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "nip is required for lecturer role")
    if user.role == UserRole.STUDENT and not data.get("nrp", user.nrp):
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "nrp is required for student role")
    _ensure_unique(db, nip=data.get("nip"), nrp=data.get("nrp"), exclude_id=user.id)
    if user.role == UserRole.STUDENT:
        data.pop("department_id", None)
        if "study_program_id" in data:
            require_study_program(db, data["study_program_id"])
    else:
        data.pop("study_program_id", None)
        if "department_id" in data:
            require_department(db, data["department_id"])

    for field, value in data.items():
        setattr(user, field, value)
    commit_or_409(db, DUPLICATE_DETAIL)
    db.refresh(user)
    return user


@router.post("/{user_id}/reset-password", response_model=UserOut)
def reset_password(user_id: UUID, db: Session = Depends(get_db)):
    user = _get_managed_user(db, user_id)
    user.hashed_password = hash_password(_initial_password(user))
    user.must_change_password = True
    db.commit()
    db.refresh(user)
    return user


@router.delete("/{user_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_user(user_id: UUID, db: Session = Depends(get_db)):
    user = _get_managed_user(db, user_id)
    db.delete(user)
    commit_or_409(db, "User still owns data and cannot be deleted")
