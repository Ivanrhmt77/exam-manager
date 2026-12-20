import uuid

import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.academic.models import Course, UserCourse
from app.database import get_db
from app.security import decode_access_token
from app.users.models import User, UserRole

PASSWORD_CHANGE_REQUIRED = "PASSWORD_CHANGE_REQUIRED"

bearer_scheme = HTTPBearer(auto_error=False)


def _unauthorized(detail: str) -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail=detail,
        headers={"WWW-Authenticate": "Bearer"},
    )


def get_authenticated_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> User:
    if credentials is None:
        raise _unauthorized("Not authenticated")
    try:
        payload = decode_access_token(credentials.credentials)
        user_id = uuid.UUID(payload["sub"])
    except (jwt.PyJWTError, ValueError):
        raise _unauthorized("Invalid token")

    user = db.get(User, user_id)
    if user is None or not user.is_active:
        raise _unauthorized("Invalid token")
    return user


def get_current_user(user: User = Depends(get_authenticated_user)) -> User:
    if user.must_change_password:
        raise HTTPException(status.HTTP_403_FORBIDDEN, PASSWORD_CHANGE_REQUIRED)
    return user


def require_role(*allowed_roles: UserRole):
    def dependency(user: User = Depends(get_current_user)) -> User:
        if user.role not in allowed_roles:
            raise HTTPException(
                status.HTTP_403_FORBIDDEN, "You don't have permission to access this resource"
            )
        return user

    return dependency


require_lecturer = require_role(UserRole.LECTURER)
require_student = require_role(UserRole.STUDENT)


def assigned_to(course_id_column, user: User):
    return (UserCourse.course_id == course_id_column) & (UserCourse.user_id == user.id)


def require_course_access(
    course_id: uuid.UUID,
    user: User = Depends(require_lecturer),
    db: Session = Depends(get_db),
) -> Course:
    course = db.scalar(
        select(Course).join(UserCourse, assigned_to(Course.id, user)).where(Course.id == course_id)
    )
    if course is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Course not found")
    return course
