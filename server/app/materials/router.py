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
from sqlalchemy import delete, func, select, update
from sqlalchemy.orm import Session, aliased

from app import storage
from app.academic.models import Course, UserCourse
from app.config import settings
from app.database import get_db
from app.deps import assigned_to, require_course_access, require_lecturer
from app.generation.models import QuestionGeneration
from app.generation.run import RUNNING
from app.materials.models import FileType, Material, MaterialChunk, MaterialSegment, MaterialStatus
from app.materials.pipeline import PROCESSING, process_material
from app.materials.schemas import (
    BulkDeleteResult,
    MaterialBulkDelete,
    MaterialOut,
    MaterialSegmentOut,
    MaterialUpdate,
    ReprocessRequest,
    clean_topic_names,
)
from app.questions.models import Question
from app.topics.models import Topic
from app.users.models import User

router = APIRouter(tags=["materials"])
Parent = aliased(Topic)

LEGACY_FORMATS = {".ppt", ".doc"}
MATERIAL_NOT_FOUND = "Material not found"
MATERIAL_PROCESSING = "Material is still being processed"
MATERIAL_GENERATING = "A question generation is using topics from this material"
FILE_NOT_FOUND = "Material file not found"
PREVIEW_NOT_AVAILABLE = "Preview not available"
MEDIA_TYPES = {
    FileType.PDF: "application/pdf",
    FileType.DOCX: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    FileType.PPTX: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    FileType.TXT: "text/plain; charset=utf-8",
}


def _invalid(detail: str) -> HTTPException:
    return HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, detail)


def _file_type(filename: str) -> FileType:
    suffix = Path(filename).suffix.lower()
    if suffix in LEGACY_FORMATS:
        raise _invalid("Legacy .ppt/.doc format is not supported")
    try:
        return FileType(suffix.removeprefix("."))
    except ValueError:
        raise _invalid("Unsupported file type")


def _read_upload(file: UploadFile) -> bytes:
    limit = settings.MAX_UPLOAD_MB * 1024 * 1024
    data = file.file.read(limit + 1)
    if len(data) > limit:
        raise _invalid("File is too large")
    if not data:
        raise _invalid("File is empty")
    return data


def _topic_names(names: list[str]) -> list[str]:
    try:
        return clean_topic_names(names)
    except ValueError as exc:
        raise _invalid(str(exc))


def _get_material(db: Session, user: User, material_id: UUID) -> Material:
    material = db.scalar(
        select(Material)
        .join(UserCourse, assigned_to(Material.course_id, user))
        .where(Material.id == material_id, Material.uploaded_by_user_id == user.id)
    )
    if material is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, MATERIAL_NOT_FOUND)
    return material


def _snapshot_titles(db: Session, material_ids: set[UUID]) -> None:
    db.execute(
        update(Question)
        .where(Question.material_id == Material.id, Material.id.in_(material_ids))
        .values(material_title_snapshot=Material.title)
    )


def _ensure_idle(material: Material) -> None:
    if material.status in PROCESSING:
        raise HTTPException(status.HTTP_409_CONFLICT, MATERIAL_PROCESSING)


def _ensure_not_generating(db: Session, user: User, material_ids: set[UUID]) -> None:
    running = db.scalars(
        select(QuestionGeneration.params).where(
            QuestionGeneration.requested_by_user_id == user.id,
            QuestionGeneration.status.in_(RUNNING),
        )
    ).all()
    topic_ids = {UUID(topic_id) for params in running for topic_id in params["topic_ids"]}
    if topic_ids and db.scalar(
        select(MaterialSegment.id)
        .join(Topic, Topic.id == MaterialSegment.topic_id)
        .where(
            MaterialSegment.material_id.in_(material_ids),
            func.coalesce(Topic.merged_into_topic_id, Topic.id).in_(topic_ids),
        )
        .limit(1)
    ):
        raise HTTPException(status.HTTP_409_CONFLICT, MATERIAL_GENERATING)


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
    manual_topics: list[str] | None = Form(default=None),
    course: Course = Depends(require_course_access),
    user: User = Depends(require_lecturer),
    db: Session = Depends(get_db),
):
    filename = Path(file.filename or "").name
    if not filename or len(filename) > 255:
        raise _invalid("Invalid file name")
    file_type = _file_type(filename)
    topics = _topic_names(manual_topics) if manual_topics is not None else None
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
        manual_topics=topics,
    )
    storage.save_file(storage.original_path(material), data)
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


@router.get("/materials/{material_id}/segments", response_model=list[MaterialSegmentOut])
def list_material_segments(
    material_id: UUID,
    user: User = Depends(require_lecturer),
    db: Session = Depends(get_db),
):
    material = _get_material(db, user, material_id)
    rows = db.execute(
        select(
            MaterialSegment,
            func.coalesce(Parent.id, Topic.id),
            func.coalesce(Parent.name, Topic.name),
        )
        .join(Topic, Topic.id == MaterialSegment.topic_id)
        .outerjoin(Parent, Parent.id == Topic.merged_into_topic_id)
        .where(MaterialSegment.material_id == material.id)
        .order_by(MaterialSegment.position)
    ).all()
    chunks = db.scalars(
        select(MaterialChunk)
        .join(MaterialSegment, MaterialSegment.id == MaterialChunk.material_segment_id)
        .where(MaterialSegment.material_id == material.id)
        .order_by(MaterialChunk.position)
    ).all()
    by_segment = {}
    for chunk in chunks:
        by_segment.setdefault(chunk.material_segment_id, []).append(chunk)
    result = []
    for segment, topic_id, topic_name in rows:
        own = by_segment.get(segment.id, [])
        pages = [c.page_number for c in own if c.page_number is not None]
        result.append(
            MaterialSegmentOut(
                id=segment.id,
                position=segment.position,
                topic={"id": topic_id, "name": topic_name},
                start_page=min(pages, default=None),
                end_page=max(pages, default=None),
                chunks=own,
            )
        )
    return result


@router.get("/materials/{material_id}/file")
def download_material(
    material_id: UUID,
    user: User = Depends(require_lecturer),
    db: Session = Depends(get_db),
):
    material = _get_material(db, user, material_id)
    path = storage.original_path(material)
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
    path = storage.preview_path(material)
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
    _ensure_not_generating(db, user, {material.id})
    course_id = material.course_id
    _snapshot_titles(db, {material.id})
    db.delete(material)
    db.commit()
    storage.delete_material_dir(course_id, material_id)


@router.post("/courses/{course_id}/materials/bulk-delete", response_model=BulkDeleteResult)
def bulk_delete_materials(
    payload: MaterialBulkDelete,
    course: Course = Depends(require_course_access),
    user: User = Depends(require_lecturer),
    db: Session = Depends(get_db),
):
    ids = set(payload.material_ids)
    materials = db.scalars(
        select(Material).where(
            Material.id.in_(ids),
            Material.course_id == course.id,
            Material.uploaded_by_user_id == user.id,
        )
    ).all()
    if {m.id for m in materials} != ids:
        raise HTTPException(status.HTTP_404_NOT_FOUND, MATERIAL_NOT_FOUND)
    for material in materials:
        _ensure_idle(material)
    _ensure_not_generating(db, user, ids)
    _snapshot_titles(db, ids)
    db.execute(delete(Material).where(Material.id.in_(ids)))
    db.commit()
    for material_id in ids:
        storage.delete_material_dir(course.id, material_id)
    return BulkDeleteResult(deleted=len(ids))


@router.post(
    "/materials/{material_id}/reprocess",
    response_model=MaterialOut,
    status_code=status.HTTP_202_ACCEPTED,
)
def reprocess_material(
    material_id: UUID,
    background_tasks: BackgroundTasks,
    payload: ReprocessRequest | None = None,
    user: User = Depends(require_lecturer),
    db: Session = Depends(get_db),
):
    material = _get_material(db, user, material_id)
    _ensure_idle(material)
    _ensure_not_generating(db, user, {material.id})
    if payload is not None and "manual_topics" in payload.model_fields_set:
        names = payload.manual_topics
        material.manual_topics = _topic_names(names) if names is not None else None
    db.execute(delete(MaterialSegment).where(MaterialSegment.material_id == material.id))
    material.status = MaterialStatus.PENDING
    material.segmentation_mode = None
    material.error_message = None
    material.warning = None
    material.processed_at = None
    db.commit()
    db.refresh(material)
    background_tasks.add_task(process_material, material.id)
    return material
