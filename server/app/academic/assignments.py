from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.academic.models import Course, UserCourse
from app.academic.schemas import AssignmentCreate, AssignmentOut
from app.database import commit_or_409, get_db, get_or_404
from app.deps import require_role
from app.users.models import User, UserRole

router = APIRouter(tags=["academic"], dependencies=[Depends(require_role(UserRole.ADMIN))])


@router.get("/assignments", response_model=list[AssignmentOut])
def list_assignments(db: Session = Depends(get_db)):
    query = (
        select(UserCourse)
        .join(User, UserCourse.user_id == User.id)
        .join(Course, UserCourse.course_id == Course.id)
        .options(selectinload(UserCourse.user), selectinload(UserCourse.course))
        .order_by(User.name, Course.code)
    )
    return db.scalars(query).all()


@router.post("/assignments", response_model=AssignmentOut, status_code=status.HTTP_201_CREATED)
def create_assignment(payload: AssignmentCreate, db: Session = Depends(get_db)):
    if db.get(Course, payload.course_id) is None:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "course_id must reference an existing course")
    lecturer = db.get(User, payload.user_id)
    if lecturer is None or lecturer.role != UserRole.LECTURER:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "user_id must belong to an existing lecturer")
    assignment = UserCourse(course_id=payload.course_id, user_id=payload.user_id)
    db.add(assignment)
    commit_or_409(db, "Lecturer is already assigned to this course")
    db.refresh(assignment)
    return assignment


@router.delete("/assignments/{assignment_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_assignment(assignment_id: UUID, db: Session = Depends(get_db)):
    db.delete(get_or_404(db, UserCourse, assignment_id, "Assignment not found"))
    db.commit()
