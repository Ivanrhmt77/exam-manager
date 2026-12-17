import json

import pytest

from app import storage
from app.academic.models import Course, CourseCategory, CourseDeliveryType, UserCourse
from app.config import settings
from app.materials import pipeline
from app.materials.models import Material, MaterialStatus
from app.users.models import UserRole
from conftest import FAKE_PREVIEW
from material_docs import make_docx, make_pdf, make_pptx

PAGES = [
    [("1. Pendahuluan", 20, 760, True), ("Basis data adalah kumpulan data yang terstruktur.", 12, 720, False)],
    [("2. Model Relasional", 20, 760, True), ("Model relasional memakai tabel.", 12, 720, False)],
]


@pytest.fixture
def course(db):
    course = Course(
        code="IF-201",
        name="Basis Data",
        credits=3,
        category=CourseCategory.MPI,
        delivery_type=CourseDeliveryType.THEORETICAL,
    )
    db.add(course)
    db.flush()
    return course


@pytest.fixture
def lecturer(db, make_user, course):
    user = make_user(UserRole.LECTURER)
    db.add(UserCourse(user_id=user.id, course_id=course.id))
    db.flush()
    return user


@pytest.fixture
def headers(auth, lecturer):
    return auth(lecturer)


@pytest.fixture
def pdf_bytes(tmp_path):
    return make_pdf(tmp_path / "materi.pdf", PAGES).read_bytes()


def upload(client, course, headers, name="materi.pdf", data=b"x", **form):
    return client.post(
        f"/api/v1/courses/{course.id}/materials",
        headers=headers,
        files={"file": (name, data)},
        data=form,
    )


def material_path(body, name):
    return storage.material_dir(body["course_id"], body["id"]) / name


def test_upload_pdf_extracts_and_becomes_ready(client, db, course, headers, pdf_bytes):
    res = upload(client, course, headers, data=pdf_bytes, description="  Pertemuan 1 ")
    assert res.status_code == 202
    body = res.json()
    assert body["title"] == "materi"
    assert body["description"] == "Pertemuan 1"
    assert body["file_type"] == "pdf"
    assert body["file_size_bytes"] == len(pdf_bytes)
    assert material_path(body, "original.pdf").read_bytes() == pdf_bytes

    db.expire_all()
    detail = client.get(f"/api/v1/materials/{body['id']}", headers=headers).json()
    assert detail["status"] == "ready"
    assert detail["error_message"] is None
    assert detail["processed_at"] is not None
    elements = json.loads(material_path(body, "elements.json").read_text(encoding="utf-8"))
    assert elements["format"] == "pdf"
    assert elements["n_pages"] == 2
    assert "1. Pendahuluan" in [e["text"] for e in elements["elements"]]


@pytest.mark.parametrize("kind", ["docx", "pptx", "txt"])
def test_upload_other_formats(client, db, course, headers, tmp_path, kind):
    if kind == "docx":
        data = make_docx(tmp_path / "m.docx").read_bytes()
    elif kind == "pptx":
        data = make_pptx(tmp_path / "m.pptx").read_bytes()
    else:
        data = "Pengantar\n\nBasis data menyimpan data terstruktur.".encode("utf-8")
    res = upload(client, course, headers, name=f"Materi.{kind.upper()}", data=data, title="Materi 2")
    assert res.status_code == 202
    assert res.json()["title"] == "Materi 2"
    assert res.json()["file_type"] == kind
    db.expire_all()
    assert client.get(f"/api/v1/materials/{res.json()['id']}", headers=headers).json()["status"] == "ready"
    preview = client.get(f"/api/v1/materials/{res.json()['id']}/preview", headers=headers)
    assert preview.status_code == 200
    assert preview.headers["content-type"] == "application/pdf"
    assert preview.content == FAKE_PREVIEW
    assert material_path(res.json(), "preview.pdf").exists()


def test_pdf_preview_is_original_and_download_keeps_name(client, db, course, headers, pdf_bytes):
    body = upload(client, course, headers, name="Pertemuan 1.pdf", data=pdf_bytes).json()
    db.expire_all()
    preview = client.get(f"/api/v1/materials/{body['id']}/preview", headers=headers)
    assert preview.content == pdf_bytes
    assert not material_path(body, "preview.pdf").exists()

    download = client.get(f"/api/v1/materials/{body['id']}/file", headers=headers)
    assert download.status_code == 200
    assert download.content == pdf_bytes
    assert download.headers["content-type"] == "application/pdf"
    assert "attachment" in download.headers["content-disposition"]
    assert "Pertemuan%201.pdf" in download.headers["content-disposition"]


def test_preview_unavailable_until_ready_or_when_conversion_fails(client, db, course, headers, monkeypatch):
    body = upload(client, course, headers, name="m.txt", data=b"Isi materi").json()
    material = db.get(Material, body["id"])
    material.status = MaterialStatus.EXTRACTING
    db.flush()
    res = client.get(f"/api/v1/materials/{body['id']}/preview", headers=headers)
    assert res.status_code == 404
    assert res.json()["detail"] == "Preview not available"
    assert client.get(f"/api/v1/materials/{body['id']}/file", headers=headers).content == b"Isi materi"

    def broken(source, target):
        raise RuntimeError("soffice tidak ada")

    monkeypatch.setattr(pipeline, "convert_to_pdf", broken)
    material.status = MaterialStatus.FAILED
    db.flush()
    assert client.post(f"/api/v1/materials/{body['id']}/reprocess", headers=headers).status_code == 202
    db.expire_all()
    assert client.get(f"/api/v1/materials/{body['id']}", headers=headers).json()["status"] == "ready"
    assert not material_path(body, "preview.pdf").exists()
    assert client.get(f"/api/v1/materials/{body['id']}/preview", headers=headers).status_code == 404


@pytest.mark.parametrize(
    ("name", "data", "detail"),
    [
        ("slide.ppt", b"x", "Legacy .ppt/.doc format is not supported"),
        ("modul.DOC", b"x", "Legacy .ppt/.doc format is not supported"),
        ("gambar.png", b"x", "Unsupported file type"),
        ("tanpa_ekstensi", b"x", "Unsupported file type"),
        ("kosong.pdf", b"", "File is empty"),
    ],
)
def test_upload_rejects_invalid_files(client, db, course, headers, name, data, detail):
    res = upload(client, course, headers, name=name, data=data)
    assert res.status_code == 422
    assert res.json()["detail"] == detail
    assert db.query(Material).count() == 0


def test_upload_rejects_too_large_file(client, course, headers, monkeypatch):
    monkeypatch.setattr(settings, "MAX_UPLOAD_MB", 1)
    res = upload(client, course, headers, data=b"a" * (1024 * 1024 + 1))
    assert res.status_code == 422
    assert res.json()["detail"] == "File is too large"


@pytest.mark.parametrize(
    ("name", "data", "message"),
    [
        ("rusak.pdf", b"%PDF-1.4 bukan pdf", pipeline.UNREADABLE),
        ("rusak.docx", b"bukan zip", pipeline.UNREADABLE),
        ("kosong.txt", b"   \n\n ", "Dokumen tidak berisi teks yang dapat dibaca"),
    ],
)
def test_unreadable_file_fails_with_message(client, db, course, headers, name, data, message):
    body = upload(client, course, headers, name=name, data=data).json()
    db.expire_all()
    detail = client.get(f"/api/v1/materials/{body['id']}", headers=headers).json()
    assert detail["status"] == "failed"
    assert detail["error_message"] == message
    assert not material_path(body, "elements.json").exists()


def test_unexpected_error_is_recorded(client, db, course, headers, monkeypatch):
    def broken(_):
        raise RuntimeError("disk penuh")

    monkeypatch.setattr(pipeline, "elements_path", broken)
    body = upload(client, course, headers, name="m.txt", data=b"Isi materi").json()
    db.expire_all()
    detail = client.get(f"/api/v1/materials/{body['id']}", headers=headers).json()
    assert detail["status"] == "failed"
    assert detail["error_message"] == pipeline.UNEXPECTED


def test_list_update_and_delete(client, db, course, headers, pdf_bytes):
    first = upload(client, course, headers, name="a.txt", data=b"Materi A").json()
    second = upload(client, course, headers, name="b.txt", data=b"Materi B").json()
    url = f"/api/v1/courses/{course.id}/materials"
    assert [m["id"] for m in client.get(url, headers=headers).json()] == [second["id"], first["id"]]

    res = client.patch(
        f"/api/v1/materials/{first['id']}",
        headers=headers,
        json={"title": "  Materi Baru ", "description": " "},
    )
    assert res.status_code == 200
    assert res.json()["title"] == "Materi Baru"
    assert res.json()["description"] is None
    for payload in ({"title": None}, {"title": "  "}):
        assert client.patch(f"/api/v1/materials/{first['id']}", headers=headers, json=payload).status_code == 422

    folder = storage.material_dir(first["course_id"], first["id"])
    assert folder.exists()
    assert client.delete(f"/api/v1/materials/{first['id']}", headers=headers).status_code == 204
    assert not folder.exists()
    assert client.get(f"/api/v1/materials/{first['id']}", headers=headers).status_code == 404
    assert [m["id"] for m in client.get(url, headers=headers).json()] == [second["id"]]


def test_reprocess_failed_material(client, db, course, headers, monkeypatch):
    original = pipeline.extract

    def failing(_):
        raise pipeline.ExtractionError("Dokumen tidak berisi teks yang dapat dibaca")

    monkeypatch.setattr(pipeline, "extract", failing)
    body = upload(client, course, headers, name="m.txt", data=b"Isi materi").json()
    db.expire_all()
    assert client.get(f"/api/v1/materials/{body['id']}", headers=headers).json()["status"] == "failed"

    monkeypatch.setattr(pipeline, "extract", original)
    res = client.post(f"/api/v1/materials/{body['id']}/reprocess", headers=headers)
    assert res.status_code == 202
    assert res.json()["status"] == "pending"
    assert res.json()["error_message"] is None
    db.expire_all()
    detail = client.get(f"/api/v1/materials/{body['id']}", headers=headers).json()
    assert detail["status"] == "ready"
    assert detail["error_message"] is None


@pytest.mark.parametrize("state", [MaterialStatus.PENDING, MaterialStatus.EXTRACTING])
def test_processing_material_cannot_be_deleted_or_reprocessed(client, db, course, headers, state):
    body = upload(client, course, headers, name="m.txt", data=b"Isi materi").json()
    material = db.get(Material, body["id"])
    material.status = state
    db.flush()
    url = f"/api/v1/materials/{body['id']}"
    for res in (client.delete(url, headers=headers), client.post(f"{url}/reprocess", headers=headers)):
        assert res.status_code == 409
        assert res.json()["detail"] == "Material is still being processed"


def test_startup_marks_interrupted_materials_failed(client, db, course, lecturer):
    rows = {}
    for state in MaterialStatus:
        material = Material(
            course_id=course.id,
            uploaded_by_user_id=lecturer.id,
            title=state.value,
            original_filename="m.txt",
            file_type="txt",
            file_size_bytes=1,
            status=state,
        )
        db.add(material)
        rows[state] = material
    db.flush()
    pipeline.fail_interrupted()
    db.expire_all()
    assert rows[MaterialStatus.PENDING].status == MaterialStatus.FAILED
    assert rows[MaterialStatus.EXTRACTING].status == MaterialStatus.FAILED
    assert rows[MaterialStatus.PENDING].error_message == pipeline.INTERRUPTED
    assert rows[MaterialStatus.READY].status == MaterialStatus.READY
    assert rows[MaterialStatus.FAILED].error_message is None


def test_access_is_limited_to_owner(client, db, auth, make_user, course, headers):
    body = upload(client, course, headers, name="m.txt", data=b"Isi materi").json()
    colleague = make_user(UserRole.LECTURER)
    db.add(UserCourse(user_id=colleague.id, course_id=course.id))
    outsider = make_user(UserRole.LECTURER)
    db.flush()

    for other in (auth(colleague), auth(outsider)):
        assert client.get(f"/api/v1/materials/{body['id']}", headers=other).status_code == 404
        assert client.patch(f"/api/v1/materials/{body['id']}", headers=other, json={"title": "x"}).status_code == 404
        assert client.delete(f"/api/v1/materials/{body['id']}", headers=other).status_code == 404
        assert client.post(f"/api/v1/materials/{body['id']}/reprocess", headers=other).status_code == 404
        assert client.get(f"/api/v1/materials/{body['id']}/file", headers=other).status_code == 404
        assert client.get(f"/api/v1/materials/{body['id']}/preview", headers=other).status_code == 404
    assert client.get(f"/api/v1/courses/{course.id}/materials", headers=auth(colleague)).json() == []
    assert client.get(f"/api/v1/courses/{course.id}/materials", headers=auth(outsider)).status_code == 404
    assert upload(client, course, auth(outsider), name="m.txt", data=b"x").status_code == 404


def test_unassigned_lecturer_loses_access(client, db, course, lecturer, headers):
    body = upload(client, course, headers, name="m.txt", data=b"Isi materi").json()
    db.query(UserCourse).filter_by(user_id=lecturer.id).delete()
    db.flush()
    assert client.get(f"/api/v1/materials/{body['id']}", headers=headers).status_code == 404


@pytest.mark.parametrize("role", [UserRole.ADMIN, UserRole.STUDENT])
def test_other_roles_are_forbidden(client, auth, make_user, course, role):
    other = auth(make_user(role))
    assert client.get(f"/api/v1/courses/{course.id}/materials", headers=other).status_code == 403
    assert upload(client, course, other, name="m.txt", data=b"x").status_code == 403


def test_my_course_detail(client, auth, make_user, course, headers):
    res = client.get(f"/api/v1/me/courses/{course.id}", headers=headers)
    assert res.status_code == 200
    assert res.json()["code"] == "IF-201"
    outsider = auth(make_user(UserRole.LECTURER))
    assert client.get(f"/api/v1/me/courses/{course.id}", headers=outsider).status_code == 404


def test_course_and_owner_with_materials_cannot_be_deleted(
    client, course, lecturer, headers, admin_headers
):
    upload(client, course, headers, name="m.txt", data=b"Isi materi")
    res = client.delete(f"/api/v1/courses/{course.id}", headers=admin_headers)
    assert res.status_code == 409
    assert res.json()["detail"] == "Course still has materials or questions"
    res = client.delete(f"/api/v1/users/{lecturer.id}", headers=admin_headers)
    assert res.status_code == 409
    assert res.json()["detail"] == "User still owns data and cannot be deleted"
