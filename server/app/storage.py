import shutil
from pathlib import Path

from app.config import settings


def material_dir(course_id, material_id) -> Path:
    return Path(settings.STORAGE_DIR) / "materials" / str(course_id) / str(material_id)


def save_file(path: Path, data: bytes) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(data)


def delete_material_dir(course_id, material_id) -> None:
    shutil.rmtree(material_dir(course_id, material_id), ignore_errors=True)
