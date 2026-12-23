from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app import limits
from app.academic.models import Course, CourseCategory, CourseDeliveryType
from app.academic.schemas import (
    CourseCreate,
    CourseImportRequest,
    CourseImportResult,
    CourseOut,
    CourseUpdate,
)
from app.database import commit_or_409, get_db, get_or_404
from app.deps import require_role
from app.users.models import UserRole

router = APIRouter(tags=["academic"], dependencies=[Depends(require_role(UserRole.ADMIN))])

COURSE_NOT_FOUND = "Course not found"
DUPLICATE_CODE = "Course code already registered"


@router.post("/courses", response_model=CourseOut, status_code=status.HTTP_201_CREATED)
def create_course(payload: CourseCreate, db: Session = Depends(get_db)):
    if db.scalar(select(Course.id).where(Course.code == payload.code)):
        raise HTTPException(status.HTTP_409_CONFLICT, DUPLICATE_CODE)
    course = Course(**payload.model_dump())
    db.add(course)
    commit_or_409(db, DUPLICATE_CODE)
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
        elif len(code) > limits.CODE or len(name) > limits.NAME or len(row.description.strip()) > limits.DESCRIPTION:
            reason = "too_long"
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

    commit_or_409(db, DUPLICATE_CODE)
    for course in created:
        db.refresh(course)
    return {"created": created, "skipped": skipped}


@router.get("/courses", response_model=list[CourseOut])
def list_courses(db: Session = Depends(get_db)):
    query = select(Course).options(selectinload(Course.lecturers)).order_by(Course.code)
    return db.scalars(query).all()


@router.get("/courses/{course_id}", response_model=CourseOut)
def get_course(course_id: UUID, db: Session = Depends(get_db)):
    return get_or_404(db, Course, course_id, COURSE_NOT_FOUND)


@router.patch("/courses/{course_id}", response_model=CourseOut)
def update_course(course_id: UUID, payload: CourseUpdate, db: Session = Depends(get_db)):
    course = get_or_404(db, Course, course_id, COURSE_NOT_FOUND)
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(course, field, value)
    commit_or_409(db, DUPLICATE_CODE)
    db.refresh(course)
    return course


@router.delete("/courses/{course_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_course(course_id: UUID, db: Session = Depends(get_db)):
    course = get_or_404(db, Course, course_id, COURSE_NOT_FOUND)
    db.delete(course)
    commit_or_409(db, "Course still has materials or questions")
