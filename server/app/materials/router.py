import uuid
from pathlib import Path
from uuid import UUID

from fastapi import (
    APIRouter,
    BackgroundTasks,
    Depends,
    File,
    Form,
    HTTPException,
    UploadFile,
    status,
)
from fastapi.responses import FileResponse
from sqlalchemy import select
from sqlalchemy.orm import Session

from app import storage
from app.academic.models import Course, UserCourse
from app.config import settings
from app.database import get_db
from app.deps import require_course_access, require_lecturer
from app.materials.models import FileType, Material, MaterialStatus
from app.materials.pipeline import PROCESSING, original_path, preview_path, process_material
from app.materials.schemas import MaterialOut, MaterialUpdate
from app.users.models import User

router = APIRouter(tags=["materials"])

LEGACY_FORMATS = {".ppt", ".doc"}
MATERIAL_NOT_FOUND = "Material not found"
MATERIAL_PROCESSING = "Material is still being processed"
FILE_NOT_FOUND = "Material file not found"
PREVIEW_NOT_AVAILABLE = "Preview not available"
MEDIA_TYPES = {
    FileType.PDF: "application/pdf",
    FileType.DOCX: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    FileType.PPTX: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    FileType.TXT: "text/plain; charset=utf-8",
}


def _bad_request(detail: str) -> HTTPException:
    return HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, detail)


def _file_type(filename: str) -> FileType:
    suffix = Path(filename).suffix.lower()
    if suffix in LEGACY_FORMATS:
        raise _bad_request("Legacy .ppt/.doc format is not supported")
    try:
        return FileType(suffix.removeprefix("."))
    except ValueError:
        raise _bad_request("Unsupported file type")


def _read_upload(file: UploadFile) -> bytes:
    limit = settings.MAX_UPLOAD_MB * 1024 * 1024
    data = file.file.read(limit + 1)
    if len(data) > limit:
        raise _bad_request("File is too large")
    if not data:
        raise _bad_request("File is empty")
    return data


def _get_material(db: Session, user: User, material_id: UUID) -> Material:
    material = db.scalar(
        select(Material)
        .join(
            UserCourse,
            (UserCourse.course_id == Material.course_id) & (UserCourse.user_id == user.id),
        )
        .where(Material.id == material_id, Material.uploaded_by_user_id == user.id)
    )
    if material is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, MATERIAL_NOT_FOUND)
    return material


def _ensure_idle(material: Material) -> None:
    if material.status in PROCESSING:
        raise HTTPException(status.HTTP_409_CONFLICT, MATERIAL_PROCESSING)


@router.post(
    "/courses/{course_id}/materials",
    response_model=MaterialOut,
    status_code=status.HTTP_202_ACCEPTED,
)
def upload_material(
    background_tasks: BackgroundTasks,
    file: UploadFile = File(),
    title: str | None = Form(default=None, max_length=255),
    description: str | None = Form(default=None),
    course: Course = Depends(require_course_access),
    user: User = Depends(require_lecturer),
    db: Session = Depends(get_db),
):
    filename = Path(file.filename or "").name
    if not filename or len(filename) > 255:
        raise _bad_request("Invalid file name")
    file_type = _file_type(filename)
    data = _read_upload(file)

    material = Material(
        id=uuid.uuid4(),
        course_id=course.id,
        uploaded_by_user_id=user.id,
        title=(title or "").strip() or Path(filename).stem[:255],
        description=(description or "").strip() or None,
        original_filename=filename,
        file_type=file_type,
        file_size_bytes=len(data),
        status=MaterialStatus.PENDING,
    )
    storage.save_file(original_path(material), data)
    try:
        db.add(material)
        db.commit()
    except Exception:
        db.rollback()
        storage.delete_material_dir(material.course_id, material.id)
        raise
    db.refresh(material)
    background_tasks.add_task(process_material, material.id)
    return material


@router.get("/courses/{course_id}/materials", response_model=list[MaterialOut])
def list_materials(
    course: Course = Depends(require_course_access),
    user: User = Depends(require_lecturer),
    db: Session = Depends(get_db),
):
    query = (
        select(Material)
        .where(Material.course_id == course.id, Material.uploaded_by_user_id == user.id)
        .order_by(Material.created_at.desc())
    )
    return db.scalars(query).all()


@router.get("/materials/{material_id}", response_model=MaterialOut)
def get_material(
    material_id: UUID,
    user: User = Depends(require_lecturer),
    db: Session = Depends(get_db),
):
    return _get_material(db, user, material_id)


@router.get("/materials/{material_id}/file")
def download_material(
    material_id: UUID,
    user: User = Depends(require_lecturer),
    db: Session = Depends(get_db),
):
    material = _get_material(db, user, material_id)
    path = original_path(material)
    if not path.is_file():
        raise HTTPException(status.HTTP_404_NOT_FOUND, FILE_NOT_FOUND)
    return FileResponse(path, media_type=MEDIA_TYPES[material.file_type], filename=material.original_filename)


@router.get("/materials/{material_id}/preview")
def preview_material(
    material_id: UUID,
    user: User = Depends(require_lecturer),
    db: Session = Depends(get_db),
):
    material = _get_material(db, user, material_id)
    path = preview_path(material)
    if material.status != MaterialStatus.READY or not path.is_file():
        raise HTTPException(status.HTTP_404_NOT_FOUND, PREVIEW_NOT_AVAILABLE)
    return FileResponse(path, media_type="application/pdf")


@router.patch("/materials/{material_id}", response_model=MaterialOut)
def update_material(
    material_id: UUID,
    payload: MaterialUpdate,
    user: User = Depends(require_lecturer),
    db: Session = Depends(get_db),
):
    material = _get_material(db, user, material_id)
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(material, field, value)
    db.commit()
    db.refresh(material)
    return material


@router.delete("/materials/{material_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_material(
    material_id: UUID,
    user: User = Depends(require_lecturer),
    db: Session = Depends(get_db),
):
    material = _get_material(db, user, material_id)
    _ensure_idle(material)
    course_id = material.course_id
    db.delete(material)
    db.commit()
    storage.delete_material_dir(course_id, material_id)


@router.post(
    "/materials/{material_id}/reprocess",
    response_model=MaterialOut,
    status_code=status.HTTP_202_ACCEPTED,
)
def reprocess_material(
    material_id: UUID,
    background_tasks: BackgroundTasks,
    user: User = Depends(require_lecturer),
    db: Session = Depends(get_db),
):
    material = _get_material(db, user, material_id)
    _ensure_idle(material)
    material.status = MaterialStatus.PENDING
    material.error_message = None
    material.processed_at = None
    db.commit()
    db.refresh(material)
    background_tasks.add_task(process_material, material.id)
    return material
