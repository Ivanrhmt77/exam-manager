from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.academic.classes import CLASS_NOT_FOUND, CLASS_OPTIONS, CLASS_ORDER
from app.academic.models import Class, ClassStudent
from app.academic.period import with_class_info
from app.academic.schemas import ClassOut
from app.database import get_db
from app.deps import require_student
from app.users.models import User

router = APIRouter(prefix="/student", tags=["student"])


def _joined_classes(user: User):
    return (
        select(Class)
        .join(ClassStudent, ClassStudent.class_id == Class.id)
        .where(ClassStudent.user_id == user.id)
        .options(*CLASS_OPTIONS)
    )


@router.get("/classes", response_model=list[ClassOut])
def list_joined_classes(user: User = Depends(require_student), db: Session = Depends(get_db)):
    return with_class_info(db, db.scalars(_joined_classes(user).order_by(*CLASS_ORDER)).all())


@router.get("/classes/{class_id}", response_model=ClassOut)
def get_joined_class(class_id: UUID, user: User = Depends(require_student), db: Session = Depends(get_db)):
    cls = db.scalar(_joined_classes(user).where(Class.id == class_id))
    if cls is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, CLASS_NOT_FOUND)
    return with_class_info(db, [cls])[0]
