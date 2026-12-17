import json
import logging
import shutil
import subprocess
import tempfile
import time
from datetime import datetime, timezone
from pathlib import Path

from sqlalchemy import update

from app import storage
from app.database import SessionLocal
from app.materials.extract import ExtractionError, extract
from app.materials.models import FileType, Material, MaterialStatus

logger = logging.getLogger(__name__)

UNREADABLE = "File tidak dapat dibaca. Pastikan file tidak rusak dan tidak dikunci kata sandi."
UNEXPECTED = "Terjadi kesalahan saat memproses materi. Coba proses ulang."
INTERRUPTED = "Terhenti karena server restart. Tekan Proses ulang."
PROCESSING = (MaterialStatus.PENDING, MaterialStatus.EXTRACTING)
SOFFICE = "soffice"
CONVERT_TIMEOUT = 180
TXT_FILTER = "--infilter=Text (encoded):UTF8,LF,,,"


def original_path(material: Material):
    return storage.material_dir(material.course_id, material.id) / f"original.{material.file_type.value}"


def elements_path(material: Material):
    return storage.material_dir(material.course_id, material.id) / "elements.json"


def preview_path(material: Material):
    if material.file_type == FileType.PDF:
        return original_path(material)
    return storage.material_dir(material.course_id, material.id) / "preview.pdf"


def convert_to_pdf(source: Path, target: Path) -> None:
    with tempfile.TemporaryDirectory() as tmp:
        tmp = Path(tmp)
        command = [
            SOFFICE,
            f"-env:UserInstallation={(tmp / 'profile').as_uri()}",
            "--headless",
            "--convert-to",
            "pdf",
            "--outdir",
            str(tmp),
        ]
        if source.suffix == ".txt":
            command.append(TXT_FILTER)
        subprocess.run([*command, str(source)], check=True, capture_output=True, timeout=CONVERT_TIMEOUT)
        shutil.move(tmp / f"{source.stem}.pdf", target)


def _make_preview(material: Material) -> None:
    if material.file_type == FileType.PDF:
        return
    target = preview_path(material)
    target.unlink(missing_ok=True)
    try:
        convert_to_pdf(original_path(material), target)
    except Exception:
        logger.exception("material %s preview conversion failed", material.id)


def _extract(material: Material) -> dict:
    try:
        return extract(original_path(material))
    except ExtractionError:
        raise
    except Exception as exc:
        raise ExtractionError(UNREADABLE) from exc


def process_material(material_id) -> None:
    db = SessionLocal()
    started = time.monotonic()
    try:
        material = db.get(Material, material_id)
        if material is None:
            return
        material.status = MaterialStatus.EXTRACTING
        db.commit()

        elements = _extract(material)
        storage.save_file(
            elements_path(material), json.dumps(elements, ensure_ascii=False).encode("utf-8")
        )
        _make_preview(material)
        material.status = MaterialStatus.READY
        material.processed_at = datetime.now(timezone.utc)
        db.commit()
        logger.info("material %s ready in %.1fs", material_id, time.monotonic() - started)
    except Exception as exc:
        db.rollback()
        logger.exception("material %s failed", material_id)
        material = db.get(Material, material_id)
        if material is not None:
            material.status = MaterialStatus.FAILED
            material.error_message = str(exc) if isinstance(exc, ExtractionError) else UNEXPECTED
            db.commit()
    finally:
        db.close()


def fail_interrupted() -> None:
    db = SessionLocal()
    try:
        db.execute(
            update(Material)
            .where(Material.status.in_(PROCESSING))
            .values(status=MaterialStatus.FAILED, error_message=INTERRUPTED)
        )
        db.commit()
    finally:
        db.close()
