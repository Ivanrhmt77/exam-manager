import shutil
from pathlib import Path

from app.config import settings
from app.materials.models import FileType, Material


def material_dir(course_id, material_id) -> Path:
    return Path(settings.STORAGE_DIR) / "materials" / str(course_id) / str(material_id)


def original_path(material: Material) -> Path:
    return material_dir(material.course_id, material.id) / f"original.{material.file_type.value}"


def elements_path(material: Material) -> Path:
    return material_dir(material.course_id, material.id) / "elements.json"


def preview_path(material: Material) -> Path:
    if material.file_type == FileType.PDF:
        return original_path(material)
    return material_dir(material.course_id, material.id) / "preview.pdf"


def save_file(path: Path, data: bytes) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(data)


def delete_material_dir(course_id, material_id) -> None:
    shutil.rmtree(material_dir(course_id, material_id), ignore_errors=True)
