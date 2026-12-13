from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import commit_or_409, get_db, get_or_404
from app.deps import require_role
from app.security import hash_password
from app.users.models import User, UserRole
from app.users.schemas import UserCreate, UserOut, UserUpdate

router = APIRouter(
    prefix="/users",
    tags=["users"],
    dependencies=[Depends(require_role(UserRole.ADMIN))],
)

DUPLICATE_DETAIL = "Email, NIP, or NRP already registered"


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
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=detail)


@router.post("", response_model=UserOut, status_code=status.HTTP_201_CREATED)
def create_user(payload: UserCreate, db: Session = Depends(get_db)):
    _ensure_unique(db, email=payload.email, nip=payload.nip, nrp=payload.nrp)

    initial_password = payload.nip if payload.role == UserRole.LECTURER else payload.nrp
    user = User(
        email=payload.email,
        name=payload.name,
        role=payload.role,
        nip=payload.nip,
        nrp=payload.nrp,
        hashed_password=hash_password(initial_password),
        must_change_password=True,
    )
    db.add(user)
    commit_or_409(db, DUPLICATE_DETAIL)
    db.refresh(user)
    return user


@router.get("", response_model=list[UserOut])
def list_users(role: UserRole | None = None, db: Session = Depends(get_db)):
    query = select(User).order_by(User.created_at.desc())
    if role is not None:
        query = query.where(User.role == role)
    return db.scalars(query).all()


@router.get("/{user_id}", response_model=UserOut)
def get_user(user_id: UUID, db: Session = Depends(get_db)):
    return get_or_404(db, User, user_id, "User not found")


@router.patch("/{user_id}", response_model=UserOut)
def update_user(user_id: UUID, payload: UserUpdate, db: Session = Depends(get_db)):
    user = get_or_404(db, User, user_id, "User not found")
    data = payload.model_dump(exclude_unset=True)
    if user.role == UserRole.LECTURER and not data.get("nip", user.nip):
        raise HTTPException(422, "nip is required for lecturer role")
    if user.role == UserRole.STUDENT and not data.get("nrp", user.nrp):
        raise HTTPException(422, "nrp is required for student role")
    _ensure_unique(db, nip=data.get("nip"), nrp=data.get("nrp"), exclude_id=user.id)

    for field, value in data.items():
        setattr(user, field, value)
    commit_or_409(db, DUPLICATE_DETAIL)
    db.refresh(user)
    return user


@router.delete("/{user_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_user(user_id: UUID, db: Session = Depends(get_db)):
    user = get_or_404(db, User, user_id, "User not found")
    db.delete(user)
    commit_or_409(db, "User still owns data and cannot be deleted")
