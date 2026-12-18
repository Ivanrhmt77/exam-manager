import json
import logging
import shutil
import subprocess
import tempfile
import time
from datetime import datetime, timezone
from pathlib import Path

from sqlalchemy import func, select, update
from sqlalchemy.dialects.postgresql import insert

from app import storage
from app.database import SessionLocal
from app.materials.chunk import chunk_segments
from app.materials.extract import ExtractionError, extract, preprocess
from app.materials.figures import add_figures
from app.materials.models import (
    FileType,
    Material,
    MaterialChunk,
    MaterialSegment,
    MaterialStatus,
    SegmentationMode,
)
from app.materials.segment import SegmentationError, segment
from app.topics.models import Topic

logger = logging.getLogger(__name__)

UNREADABLE = "File tidak dapat dibaca. Pastikan file tidak rusak dan tidak dikunci kata sandi."
UNEXPECTED = "Terjadi kesalahan saat memproses materi. Coba proses ulang."
INTERRUPTED = "Terhenti karena server restart. Tekan Proses ulang."
NO_CONTENT = (
    "Materi tidak memiliki isi yang dapat dijadikan topik setelah sampul, latihan, referensi, "
    "dan penutup dibuang."
)
SEGMENTATION_FAILED = (
    "Segmentasi topik gagal karena layanan AI tidak merespons atau hasilnya tidak valid. "
    "Coba proses ulang."
)
MANUAL_NOT_FOUND = (
    "Tidak ada nama topik dari daftar yang ditemukan di materi. "
    "Periksa daftar topik lalu atur ulang topik."
)
FIGURES_SKIPPED = (
    "Deskripsi gambar gagal dibuat sehingga chunk hanya berisi teks. "
    "Proses ulang untuk mencoba lagi."
)
TOPICS_SKIPPED = "Nama topik tidak ditemukan di materi sehingga dilewati: {names}."
PROCESSING = (
    MaterialStatus.PENDING,
    MaterialStatus.EXTRACTING,
    MaterialStatus.SEGMENTING,
    MaterialStatus.CHUNKING,
)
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


class MaterialError(Exception):
    pass


def _extract(material: Material) -> dict:
    try:
        return extract(original_path(material))
    except ExtractionError:
        raise
    except Exception as exc:
        raise ExtractionError(UNREADABLE) from exc


def _save_elements(material: Material, raw: dict, clean: dict, removed: list) -> None:
    data = {"format": raw["format"], **clean, "removed": removed}
    storage.save_file(elements_path(material), json.dumps(data, ensure_ascii=False).encode("utf-8"))


def _segment(clean: dict, manual_topics: list[str] | None) -> dict:
    if not clean["elements"]:
        raise MaterialError(NO_CONTENT)
    try:
        return segment(clean, manual_topics)
    except SegmentationError as exc:
        logger.warning("segmentation failed: %s", exc)
        if manual_topics and exc.__cause__ is None:
            raise MaterialError(MANUAL_NOT_FOUND) from exc
        raise MaterialError(SEGMENTATION_FAILED) from exc


def _topic_ids(db, material: Material, segments: list[dict]) -> dict[str, object]:
    owner = (Topic.course_id == material.course_id) & (
        Topic.created_by_user_id == material.uploaded_by_user_id
    )
    ids = {}
    for seg in segments:
        name = seg["topic_name"].strip()[:255] or f"Topik {seg['position']}"
        seg["topic_name"] = name
        key = name.lower()
        if key in ids:
            continue
        same_name = owner & (func.lower(Topic.name) == key)
        found = db.scalar(
            select(Topic.id)
            .where(same_name)
            .order_by(Topic.merged_into_topic_id.is_not(None), Topic.created_at)
            .limit(1)
        )
        if found is None:
            db.execute(
                insert(Topic)
                .values(
                    course_id=material.course_id,
                    created_by_user_id=material.uploaded_by_user_id,
                    name=name,
                    description=(seg["description"] or "").strip() or None,
                )
                .on_conflict_do_nothing(
                    index_elements=[Topic.course_id, Topic.created_by_user_id, func.lower(Topic.name)],
                    index_where=Topic.merged_into_topic_id.is_(None),
                )
            )
            found = db.scalar(select(Topic.id).where(same_name, Topic.merged_into_topic_id.is_(None)))
        ids[key] = found
    return ids


def _save_segments(db, material: Material, segments: list[dict], chunks: list[dict]) -> None:
    topic_ids = _topic_ids(db, material, segments)
    rows = {}
    for seg in segments:
        row = MaterialSegment(
            material_id=material.id,
            topic_id=topic_ids[seg["topic_name"].lower()],
            position=seg["position"],
            start_element_index=seg["start_element_index"],
            end_element_index=seg["end_element_index"],
        )
        db.add(row)
        rows[seg["position"]] = row
    db.flush()
    counters = {}
    for chunk in chunks:
        position = counters[chunk["segment_position"]] = counters.get(chunk["segment_position"], 0) + 1
        db.add(
            MaterialChunk(
                material_segment_id=rows[chunk["segment_position"]].id,
                position=position,
                content=chunk["content"],
                token_count=max(chunk["token_estimate"], 1),
                page_number=chunk["page_number"],
            )
        )


def _set_status(db, material: Material, value: MaterialStatus) -> None:
    material.status = value
    db.commit()


def process_material(material_id) -> None:
    db = SessionLocal()
    started = time.monotonic()
    try:
        material = db.get(Material, material_id)
        if material is None:
            return
        _set_status(db, material, MaterialStatus.EXTRACTING)
        raw = _extract(material)
        clean, removed = preprocess(raw)
        _save_elements(material, raw, clean, removed)
        _make_preview(material)

        _set_status(db, material, MaterialStatus.SEGMENTING)
        result = _segment(clean, material.manual_topics)

        _set_status(db, material, MaterialStatus.CHUNKING)
        elements, segments, _, warnings = add_figures(
            original_path(material), raw, clean, removed, result["segments"]
        )
        if elements is not clean["elements"]:
            _save_elements(material, raw, dict(clean, elements=elements), removed)
        if warnings:
            logger.warning("material %s: %s", material_id, "; ".join(warnings))
        _save_segments(db, material, segments, chunk_segments(elements, segments))
        material.segmentation_mode = SegmentationMode(result["mode"])
        notices = []
        if result.get("skipped"):
            notices.append(TOPICS_SKIPPED.format(names=", ".join(result["skipped"])))
        if warnings:
            notices.append(FIGURES_SKIPPED)
        material.warning = " ".join(notices) or None
        material.status = MaterialStatus.READY
        material.processed_at = datetime.now(timezone.utc)
        db.commit()
        logger.info(
            "material %s ready in %.1fs (%s, %d segments)",
            material_id,
            time.monotonic() - started,
            result["mode"],
            len(segments),
        )
    except Exception as exc:
        db.rollback()
        logger.exception("material %s failed", material_id)
        material = db.get(Material, material_id)
        if material is not None:
            material.status = MaterialStatus.FAILED
            known = isinstance(exc, (ExtractionError, MaterialError))
            material.error_message = str(exc) if known else UNEXPECTED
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
