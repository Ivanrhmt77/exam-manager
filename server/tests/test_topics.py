from datetime import datetime, timedelta, timezone

import pytest

from app.academic.models import Course, CourseCategory, CourseDeliveryType, UserCourse
from app.materials import pipeline
from app.materials.models import Material, MaterialChunk, MaterialSegment, MaterialStatus
from app.topics.models import Topic
from app.users.models import UserRole


@pytest.fixture
def course(db):
    return make_course(db, "IF-301")


def make_course(db, code):
    course = Course(
        code=code,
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


def add_topic(db, course, owner, name):
    topic = Topic(course_id=course.id, created_by_user_id=owner.id, name=name)
    db.add(topic)
    db.flush()
    return topic


def add_material(db, course, owner, title, topics, chunks_per_segment=2):
    created = datetime(2026, 12, 1, tzinfo=timezone.utc) + timedelta(minutes=db.query(Material).count())
    material = Material(
        created_at=created,
        course_id=course.id,
        uploaded_by_user_id=owner.id,
        title=title,
        original_filename="m.pdf",
        file_type="pdf",
        file_size_bytes=1,
        status=MaterialStatus.READY,
    )
    db.add(material)
    db.flush()
    segments = []
    for position, topic in enumerate(topics, 1):
        segment = MaterialSegment(
            material_id=material.id,
            topic_id=topic.id,
            position=position,
            start_element_index=position * 10,
            end_element_index=position * 10 + 9,
        )
        db.add(segment)
        db.flush()
        for n in range(1, chunks_per_segment + 1):
            db.add(MaterialChunk(
                material_segment_id=segment.id,
                position=n,
                content=f"isi {n}",
                token_count=10,
                page_number=position * 2 + n - 1,
            ))
        segments.append(segment)
    db.flush()
    return material, segments


@pytest.fixture
def sample(db, course, lecturer):
    intro = add_topic(db, course, lecturer, "Pendahuluan")
    model = add_topic(db, course, lecturer, "Model Relasional")
    empty = add_topic(db, course, lecturer, "Aljabar Relasional")
    first, first_segments = add_material(db, course, lecturer, "Pertemuan 1", [intro, model, model])
    second, second_segments = add_material(db, course, lecturer, "Pertemuan 2", [model])
    return {
        "intro": intro, "model": model, "empty": empty,
        "first": first, "second": second, "segments": first_segments + second_segments,
    }


def topics_url(course):
    return f"/api/v1/courses/{course.id}/topics"


def names(client, course, headers):
    return [t["name"] for t in client.get(topics_url(course), headers=headers).json()]


def test_list_topics_grouped_by_material(client, db, course, headers, sample):
    body = client.get(topics_url(course), headers=headers).json()
    assert [t["name"] for t in body] == ["Pendahuluan", "Model Relasional", "Aljabar Relasional"]
    model = body[1]
    assert (model["material_count"], model["chunk_count"]) == (2, 6)
    assert [(m["material_title"], m["chunk_count"], m["start_page"], m["end_page"]) for m in model["materials"]] == [
        ("Pertemuan 1", 4, 4, 7), ("Pertemuan 2", 2, 2, 3)]
    assert body[2]["materials"] == []
    assert body[2]["material_count"] == 0


def test_list_topics_is_private(client, db, auth, make_user, course, headers, sample):
    colleague = make_user(UserRole.LECTURER)
    db.add(UserCourse(user_id=colleague.id, course_id=course.id))
    db.flush()
    assert client.get(topics_url(course), headers=auth(colleague)).json() == []
    assert client.get(topics_url(course), headers=auth(make_user(UserRole.LECTURER))).status_code == 404
    for role in (UserRole.ADMIN, UserRole.STUDENT):
        assert client.get(topics_url(course), headers=auth(make_user(role))).status_code == 403


def test_rename_topic(client, db, headers, sample):
    url = f"/api/v1/topics/{sample['intro'].id}"
    res = client.patch(url, headers=headers, json={"name": " Pengantar ", "description": "Ringkasan"})
    assert res.status_code == 200
    assert (res.json()["name"], res.json()["description"]) == ("Pengantar", "Ringkasan")
    res = client.patch(url, headers=headers, json={"name": "MODEL RELASIONAL"})
    assert res.status_code == 409
    for payload in ({"name": None}, {"name": "  "}):
        assert client.patch(url, headers=headers, json=payload).status_code == 422
    assert client.patch(url, headers=headers, json={"name": "pengantar"}).status_code == 200


def test_delete_topic_removes_it_from_every_material(client, db, course, headers, sample):
    assert client.delete(f"/api/v1/topics/{sample['model'].id}", headers=headers).status_code == 204
    assert names(client, course, headers) == ["Pendahuluan", "Aljabar Relasional"]
    assert db.query(MaterialSegment).count() == 1
    assert db.query(MaterialChunk).count() == 2
    assert db.get(Material, sample["second"].id) is not None


def test_bulk_delete_topics(client, db, course, headers, sample):
    url = f"{topics_url(course)}/bulk-delete"
    ids = [str(sample["intro"].id), str(sample["empty"].id)]
    res = client.post(url, headers=headers, json={"topic_ids": ids})
    assert res.status_code == 200
    assert res.json() == {"deleted": 2}
    assert names(client, course, headers) == ["Model Relasional"]
    assert db.query(MaterialSegment).count() == 3
    assert client.post(url, headers=headers, json={"topic_ids": []}).status_code == 422


def test_bulk_delete_rejects_foreign_topics_atomically(client, db, auth, make_user, course, lecturer, headers, sample):
    colleague = make_user(UserRole.LECTURER)
    db.add(UserCourse(user_id=colleague.id, course_id=course.id))
    foreign = add_topic(db, course, colleague, "Milik Rekan")
    other = make_course(db, "IF-304")
    db.add(UserCourse(user_id=lecturer.id, course_id=other.id))
    elsewhere = add_topic(db, other, lecturer, "Topik Lain")
    url = f"{topics_url(course)}/bulk-delete"
    for stranger in (foreign, elsewhere):
        res = client.post(url, headers=headers, json={"topic_ids": [str(sample["empty"].id), str(stranger.id)]})
        assert res.status_code == 404
    assert "Aljabar Relasional" in names(client, course, headers)
    assert db.get(Topic, foreign.id) is not None


def test_merge_topic_moves_materials_and_deletes_source(client, db, course, headers, sample):
    url = f"/api/v1/topics/{sample['model'].id}/merge"
    res = client.post(url, headers=headers, json={"target_topic_id": str(sample["intro"].id)})
    assert res.status_code == 204
    body = client.get(topics_url(course), headers=headers).json()
    assert [t["name"] for t in body] == ["Pendahuluan", "Aljabar Relasional"]
    assert [m["material_title"] for m in body[0]["materials"]] == ["Pertemuan 1", "Pertemuan 2"]
    assert body[0]["chunk_count"] == 8
    assert body[0]["merged"] == [{"id": str(sample["model"].id), "name": "Model Relasional", "material_titles": ["Pertemuan 1", "Pertemuan 2"]}]
    assert db.get(Topic, sample["model"].id).merged_into_topic_id == sample["intro"].id
    assert db.query(MaterialChunk).count() == 8
    assert client.get(f"/api/v1/topics/{sample['model'].id}/chunks", headers=headers).status_code == 404
    assert client.patch(f"/api/v1/topics/{sample['model'].id}", headers=headers, json={"name": "x"}).status_code == 404


def test_merge_rejects_self_and_foreign_topics(client, db, auth, make_user, course, lecturer, headers, sample):
    url = f"/api/v1/topics/{sample['model'].id}/merge"
    res = client.post(url, headers=headers, json={"target_topic_id": str(sample["model"].id)})
    assert res.status_code == 422
    assert res.json()["detail"] == "Cannot merge a topic into itself"

    colleague = make_user(UserRole.LECTURER)
    db.add(UserCourse(user_id=colleague.id, course_id=course.id))
    foreign = add_topic(db, course, colleague, "Milik Rekan")
    res = client.post(url, headers=headers, json={"target_topic_id": str(foreign.id)})
    assert res.status_code == 404

    other = make_course(db, "IF-303")
    db.add(UserCourse(user_id=lecturer.id, course_id=other.id))
    elsewhere = add_topic(db, other, lecturer, "Topik Lain")
    res = client.post(url, headers=headers, json={"target_topic_id": str(elsewhere.id)})
    assert res.status_code == 422
    assert db.get(Topic, sample["model"].id) is not None


def test_topic_create_and_segment_endpoints_removed(client, course, headers, sample):
    assert client.post(topics_url(course), headers=headers, json={"name": "Indeks"}).status_code == 405
    res = client.patch(f"/api/v1/segments/{sample['segments'][0].id}", headers=headers, json={"topic_id": str(sample["empty"].id)})
    assert res.status_code == 404


def test_merge_with_new_or_source_name(client, db, course, headers, sample):
    res = client.post(
        f"/api/v1/topics/{sample['intro'].id}/merge",
        headers=headers,
        json={"target_topic_id": str(sample["model"].id), "name": " Dasar Basis Data "},
    )
    assert res.status_code == 204
    body = client.get(topics_url(course), headers=headers).json()
    assert [t["name"] for t in body] == ["Dasar Basis Data", "Aljabar Relasional"]
    assert body[0]["id"] == str(sample["model"].id)
    res = client.post(
        f"/api/v1/topics/{sample['empty'].id}/merge",
        headers=headers,
        json={"target_topic_id": str(sample["model"].id), "name": "aljabar relasional"},
    )
    assert res.status_code == 204
    assert names(client, course, headers) == ["aljabar relasional"]


def test_merge_rejects_taken_or_blank_name(client, db, course, headers, sample):
    db.commit()
    url = f"/api/v1/topics/{sample['empty'].id}/merge"
    target = str(sample["model"].id)
    res = client.post(url, headers=headers, json={"target_topic_id": target, "name": "PENDAHULUAN"})
    assert res.status_code == 409
    assert res.json()["detail"] == "Topic name already exists"
    assert db.get(Topic, sample["empty"].id).merged_into_topic_id is None
    for name in ("  ", "", "x" * 256):
        assert client.post(url, headers=headers, json={"target_topic_id": target, "name": name}).status_code == 422


def merge(client, headers, source, target, **extra):
    res = client.post(f"/api/v1/topics/{source.id}/merge", headers=headers, json={"target_topic_id": str(target.id), **extra})
    assert res.status_code == 204


def test_merge_flattens_history_and_split_restores(client, db, course, headers, sample):
    merge(client, headers, sample["model"], sample["intro"])
    merge(client, headers, sample["intro"], sample["empty"], name="Dasar")
    body = client.get(topics_url(course), headers=headers).json()
    assert [t["name"] for t in body] == ["Dasar"]
    assert sorted(m["name"] for m in body[0]["merged"]) == ["Model Relasional", "Pendahuluan"]
    assert (body[0]["material_count"], body[0]["chunk_count"]) == (2, 8)

    res = client.post(f"/api/v1/topics/{sample['empty'].id}/split", headers=headers, json={"merged_topic_id": str(sample["model"].id), "name": " Model "})
    assert res.status_code == 200
    assert res.json()["name"] == "Model"
    body = {t["name"]: t for t in client.get(topics_url(course), headers=headers).json()}
    assert [m["material_title"] for m in body["Model"]["materials"]] == ["Pertemuan 1", "Pertemuan 2"]
    assert body["Model"]["chunk_count"] == 6
    assert [m["name"] for m in body["Dasar"]["merged"]] == ["Pendahuluan"]
    assert body["Dasar"]["chunk_count"] == 2


def test_merge_can_take_source_name_and_split_needs_free_name(client, db, course, headers, sample):
    db.commit()
    merge(client, headers, sample["intro"], sample["model"], name="Pendahuluan")
    assert names(client, course, headers) == ["Pendahuluan", "Aljabar Relasional"]
    url = f"/api/v1/topics/{sample['model'].id}/split"
    res = client.post(url, headers=headers, json={"merged_topic_id": str(sample["intro"].id), "name": "pendahuluan"})
    assert res.status_code == 409
    assert db.get(Topic, sample["intro"].id).merged_into_topic_id == sample["model"].id
    res = client.post(url, headers=headers, json={"merged_topic_id": str(sample["empty"].id), "name": "Baru"})
    assert res.status_code == 422
    assert res.json()["detail"] == "merged_topic_id must reference a topic merged into this topic"
    for payload in ({"merged_topic_id": str(sample["intro"].id), "name": " "}, {"merged_topic_id": str(sample["intro"].id)}):
        assert client.post(url, headers=headers, json=payload).status_code == 422
    assert client.post(url, headers=headers, json={"merged_topic_id": str(sample["intro"].id), "name": "Pengantar"}).status_code == 200


def test_delete_merged_topic_removes_history_and_parts(client, db, course, headers, sample):
    merge(client, headers, sample["model"], sample["intro"])
    url = f"{topics_url(course)}/bulk-delete"
    assert client.post(url, headers=headers, json={"topic_ids": [str(sample["model"].id)]}).status_code == 404
    assert client.post(url, headers=headers, json={"topic_ids": [str(sample["intro"].id)]}).json() == {"deleted": 1}
    assert db.query(Topic).count() == 1
    assert db.query(MaterialSegment).count() == 0


def test_material_parts_show_merged_topic(client, db, headers, sample):
    merge(client, headers, sample["model"], sample["intro"])
    res = client.get(f"/api/v1/materials/{sample['first'].id}/segments", headers=headers)
    assert [s["topic"]["name"] for s in res.json()] == ["Pendahuluan"] * 3
    assert {s["topic"]["id"] for s in res.json()} == {str(sample["intro"].id)}


def test_topic_chunks_grouped_by_material(client, db, headers, sample):
    res = client.get(f"/api/v1/topics/{sample['model'].id}/chunks", headers=headers)
    assert res.status_code == 200
    body = res.json()
    assert [(m["material_title"], len(m["chunks"])) for m in body] == [("Pertemuan 1", 4), ("Pertemuan 2", 2)]
    assert [c["page_number"] for c in body[0]["chunks"]] == [4, 5, 6, 7]
    assert client.get(f"/api/v1/topics/{sample['empty'].id}/chunks", headers=headers).json() == []
    merge(client, headers, sample["intro"], sample["model"])
    body = client.get(f"/api/v1/topics/{sample['model'].id}/chunks", headers=headers).json()
    assert [(m["material_title"], len(m["chunks"])) for m in body] == [("Pertemuan 1", 6), ("Pertemuan 2", 2)]


def test_topic_endpoints_hidden_from_other_lecturers(client, db, auth, make_user, course, sample):
    colleague = make_user(UserRole.LECTURER)
    db.add(UserCourse(user_id=colleague.id, course_id=course.id))
    db.flush()
    other = auth(colleague)
    topic_id = sample["intro"].id
    assert client.patch(f"/api/v1/topics/{topic_id}", headers=other, json={"name": "x"}).status_code == 404
    assert client.delete(f"/api/v1/topics/{topic_id}", headers=other).status_code == 404
    res = client.post(f"/api/v1/topics/{topic_id}/merge", headers=other, json={"target_topic_id": str(sample["model"].id)})
    assert res.status_code == 404
    res = client.post(f"{topics_url(course)}/bulk-delete", headers=other, json={"topic_ids": [str(topic_id)]})
    assert res.status_code == 404
    assert client.get(f"/api/v1/topics/{topic_id}/chunks", headers=other).status_code == 404
    res = client.post(f"/api/v1/topics/{sample['model'].id}/split", headers=other, json={"merged_topic_id": str(sample["intro"].id), "name": "x"})
    assert res.status_code == 404


def test_unassigned_lecturer_loses_topic_access(client, db, course, lecturer, headers, sample):
    db.query(UserCourse).filter_by(user_id=lecturer.id).delete()
    db.flush()
    assert client.get(topics_url(course), headers=headers).status_code == 404
    assert client.delete(f"/api/v1/topics/{sample['intro'].id}", headers=headers).status_code == 404
    res = client.post(f"/api/v1/topics/{sample['model'].id}/split", headers=headers, json={"merged_topic_id": str(sample["intro"].id), "name": "Baru"})
    assert res.status_code == 404


def test_lecturer_with_topics_cannot_be_deleted(client, db, course, lecturer, admin_headers):
    add_topic(db, course, lecturer, "Pendahuluan")
    res = client.delete(f"/api/v1/users/{lecturer.id}", headers=admin_headers)
    assert res.status_code == 409


def test_new_material_reuses_merged_topic_name(client, db, course, lecturer, headers, sample):
    merge(client, headers, sample["model"], sample["intro"])
    third, _ = add_material(db, course, lecturer, "Pertemuan 3", [])
    segments = [
        {"topic_name": "model relasional", "description": None, "position": 1},
        {"topic_name": "Indeks", "description": "Baru", "position": 2},
    ]
    ids = pipeline._topic_ids(db, third, segments)
    assert ids["model relasional"] == sample["model"].id
    assert db.get(Topic, ids["indeks"]).merged_into_topic_id is None
