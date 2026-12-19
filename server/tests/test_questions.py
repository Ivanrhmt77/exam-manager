import pytest
from sqlalchemy import func, select, text
from sqlalchemy.exc import IntegrityError

from app.academic.models import UserCourse
from app.materials.models import MaterialSegment
from app.questions.models import Question, QuestionOption
from app.users.models import UserRole
from test_topics import add_material, add_topic, make_course


@pytest.fixture
def course(db):
    return make_course(db, "IF-401")


@pytest.fixture
def lecturer(db, make_user, course):
    user = make_user(UserRole.LECTURER)
    db.add(UserCourse(user_id=user.id, course_id=course.id))
    db.flush()
    return user


@pytest.fixture
def headers(auth, lecturer):
    return auth(lecturer)


def list_url(course):
    return f"/api/v1/courses/{course.id}/questions"


def mc(**overrides):
    return {
        "question_type": "multiple_choice",
        "difficulty": "easy",
        "question_text": "Kunci utama tabel disebut?",
        "options": [
            {"content": "Primary key", "is_correct": True},
            {"content": "Foreign key"},
            {"content": "Index"},
        ],
        **overrides,
    }


PAYLOADS = {
    "multiple_choice": mc(),
    "true_false": {
        "question_type": "true_false",
        "difficulty": "medium",
        "question_text": "Foreign key boleh bernilai NULL.",
        "answer_key": "true",
        "explanation": "Kecuali dinyatakan NOT NULL.",
    },
    "short_answer": {
        "question_type": "short_answer",
        "difficulty": "hard",
        "bloom_level": "remember",
        "question_text": "Perintah SQL untuk menghapus tabel?",
        "answer_key": "DROP TABLE",
    },
    "essay": {
        "question_type": "essay",
        "difficulty": "hard",
        "bloom_level": "evaluate",
        "question_text": "Bandingkan normalisasi 2NF dan 3NF.",
        "answer_key": "3NF menghilangkan dependensi transitif.",
        "rubric": "Menyebut definisi (2), contoh (3).",
    },
}


def create(client, course, headers, payload):
    response = client.post(list_url(course), json=payload, headers=headers)
    assert response.status_code == 201, response.text
    return response.json()


@pytest.mark.parametrize("kind", PAYLOADS)
def test_create_each_question_type(client, course, headers, kind):
    body = create(client, course, headers, PAYLOADS[kind])
    assert body["question_type"] == kind
    assert body["source"] == "manual"
    assert body["topic"] is None and body["material"] is None
    fetched = client.get(f"/api/v1/questions/{body['id']}", headers=headers).json()
    assert fetched == body


def test_multiple_choice_options_are_ordered(client, course, headers):
    body = create(client, course, headers, mc())
    assert [(o["position"], o["content"], o["is_correct"]) for o in body["options"]] == [
        (1, "Primary key", True), (2, "Foreign key", False), (3, "Index", False)]
    assert body["answer_key"] is None


@pytest.mark.parametrize("payload", [
    mc(options=[{"content": "Satu", "is_correct": True}]),
    mc(options=[{"content": "A"}, {"content": "B"}]),
    mc(options=[{"content": "A", "is_correct": True}, {"content": "B", "is_correct": True}]),
    mc(options=[{"content": "Sama", "is_correct": True}, {"content": "sama "}]),
    mc(options=[{"content": "A", "is_correct": True}, {"content": "  "}]),
    mc(answer_key="A"),
    mc(rubric="Rubrik"),
    mc(question_text="   "),
    mc(difficulty="extreme"),
    mc(bloom_level="memorize"),
    {**PAYLOADS["true_false"], "answer_key": "ya"},
    {**PAYLOADS["true_false"], "answer_key": None},
    {**PAYLOADS["short_answer"], "answer_key": "  "},
    {**PAYLOADS["short_answer"], "answer_key": "x" * 256},
    {**PAYLOADS["short_answer"], "options": [{"content": "A", "is_correct": True}, {"content": "B"}]},
    {**PAYLOADS["essay"], "options": [{"content": "A", "is_correct": True}, {"content": "B"}]},
    {**PAYLOADS["true_false"], "rubric": "Rubrik"},
    {**PAYLOADS["essay"], "question_type": "matching"},
])
def test_create_rejects_invalid_question(client, db, course, headers, payload):
    response = client.post(list_url(course), json=payload, headers=headers)
    assert response.status_code == 422
    assert db.scalar(select(Question.id)) is None


def test_essay_answer_and_rubric_are_optional(client, course, headers):
    body = create(client, course, headers, {**PAYLOADS["essay"], "answer_key": " ", "rubric": None})
    assert (body["answer_key"], body["rubric"]) == (None, None)


def test_topic_and_material_must_belong_to_lecturer_and_course(client, db, make_user, course, lecturer, headers):
    other_course = make_course(db, "IF-402")
    db.add(UserCourse(user_id=lecturer.id, course_id=other_course.id))
    colleague = make_user(UserRole.LECTURER)
    db.add(UserCourse(user_id=colleague.id, course_id=course.id))
    db.flush()
    foreign_topics = [add_topic(db, other_course, lecturer, "Lain"), add_topic(db, course, colleague, "Milik rekan")]
    foreign_material, _ = add_material(db, course, colleague, "Materi rekan", [])
    own = add_topic(db, course, lecturer, "Induk")
    merged = add_topic(db, course, lecturer, "Anak")
    merged.merged_into_topic_id = own.id
    db.flush()
    for topic in [*foreign_topics, merged]:
        response = client.post(list_url(course), json=mc(topic_id=str(topic.id)), headers=headers)
        assert response.status_code == 422
        assert response.json()["detail"] == "topic_id must reference one of your topics in this course"
    response = client.post(list_url(course), json=mc(material_id=str(foreign_material.id)), headers=headers)
    assert response.status_code == 422


def test_create_with_topic_and_material(client, db, course, lecturer, headers):
    topic = add_topic(db, course, lecturer, "Normalisasi")
    material, _ = add_material(db, course, lecturer, "Pertemuan 3", [topic])
    body = create(client, course, headers, mc(topic_id=str(topic.id), material_id=str(material.id)))
    assert body["topic"] == {"id": str(topic.id), "name": "Normalisasi", "in_materials": True}
    assert body["material"] == {"id": str(material.id), "title": "Pertemuan 3"}


def test_list_filters_and_pagination(client, db, course, lecturer, headers):
    topic = add_topic(db, course, lecturer, "SQL")
    child = add_topic(db, course, lecturer, "DDL")
    material, _ = add_material(db, course, lecturer, "Pertemuan 4", [topic])
    create(client, course, headers, mc(topic_id=str(topic.id)))
    create(client, course, headers, {**PAYLOADS["true_false"], "material_id": str(material.id)})
    create(client, course, headers, {**PAYLOADS["short_answer"], "topic_id": str(child.id)})
    create(client, course, headers, {**PAYLOADS["essay"], "question_text": "Jelaskan 100%_benar"})
    db.execute(text("UPDATE questions SET source = 'ai' WHERE question_type = 'essay'"))
    child.merged_into_topic_id = topic.id
    db.flush()

    def types(**params):
        body = client.get(list_url(course), params=params, headers=headers).json()
        return sorted(item["question_type"] for item in body["items"])

    assert types() == ["essay", "multiple_choice", "short_answer", "true_false"]
    assert types(question_type="true_false") == ["true_false"]
    assert types(difficulty="hard") == ["essay", "short_answer"]
    assert types(source="ai") == ["essay"]
    assert types(source="manual", difficulty="hard") == ["short_answer"]
    assert types(topic_id=str(topic.id)) == ["multiple_choice", "short_answer"]
    assert types(material_id=str(material.id)) == ["true_false"]
    assert types(q="kunci UTAMA") == ["multiple_choice"]
    assert types(q="100%_") == ["essay"]
    assert types(q="%") == ["essay"]
    assert client.get(list_url(course), params={"question_type": "matching"}, headers=headers).status_code == 422

    first = client.get(list_url(course), params={"page_size": 3}, headers=headers).json()
    second = client.get(list_url(course), params={"page_size": 3, "page": 2}, headers=headers).json()
    assert (first["total"], len(first["items"]), len(second["items"])) == (4, 3, 1)
    assert {i["id"] for i in first["items"]}.isdisjoint({i["id"] for i in second["items"]})
    assert client.get(list_url(course), params={"page_size": 101}, headers=headers).status_code == 422


def test_questions_are_private(client, db, auth, make_user, course, headers):
    body = create(client, course, headers, mc())
    colleague = make_user(UserRole.LECTURER)
    db.add(UserCourse(user_id=colleague.id, course_id=course.id))
    db.flush()
    other = auth(colleague)
    assert client.get(list_url(course), headers=other).json()["total"] == 0
    url = f"/api/v1/questions/{body['id']}"
    assert client.get(url, headers=other).status_code == 404
    assert client.put(url, json=mc(), headers=other).status_code == 404
    assert client.delete(url, headers=other).status_code == 404
    outsider = auth(make_user(UserRole.LECTURER))
    assert client.get(list_url(course), headers=outsider).status_code == 404
    assert client.post(list_url(course), json=mc(), headers=outsider).status_code == 404
    assert client.get(list_url(course), headers=auth(make_user(UserRole.STUDENT))).status_code == 403


def test_unassigned_lecturer_loses_access(client, db, course, lecturer, headers):
    body = create(client, course, headers, mc())
    db.query(UserCourse).filter_by(user_id=lecturer.id).delete()
    db.flush()
    assert client.get(f"/api/v1/questions/{body['id']}", headers=headers).status_code == 404


def test_update_replaces_content_and_keeps_source(client, db, course, headers):
    body = create(client, course, headers, mc())
    db.execute(text("UPDATE questions SET source = 'ai'"))
    url = f"/api/v1/questions/{body['id']}"
    changed = mc(options=[{"content": "Tuple"}, {"content": "Atribut", "is_correct": True}], difficulty="hard")
    updated = client.put(url, json=changed, headers=headers).json()
    assert [(o["content"], o["is_correct"]) for o in updated["options"]] == [("Tuple", False), ("Atribut", True)]
    assert (updated["difficulty"], updated["source"]) == ("hard", "ai")

    response = client.put(url, json=PAYLOADS["true_false"], headers=headers)
    assert response.status_code == 200
    assert (response.json()["question_type"], response.json()["options"]) == ("true_false", [])
    assert db.scalar(select(QuestionOption.id)) is None


def test_update_rejects_invalid_payload(client, course, headers):
    body = create(client, course, headers, mc())
    response = client.put(f"/api/v1/questions/{body['id']}", json=mc(options=[]), headers=headers)
    assert response.status_code == 422
    assert len(client.get(f"/api/v1/questions/{body['id']}", headers=headers).json()["options"]) == 3


def test_delete_question_removes_options(client, db, course, headers):
    body = create(client, course, headers, mc())
    assert client.delete(f"/api/v1/questions/{body['id']}", headers=headers).status_code == 204
    assert client.get(f"/api/v1/questions/{body['id']}", headers=headers).status_code == 404
    assert db.scalar(select(QuestionOption.id)) is None


def test_bulk_delete_questions(client, db, course, headers):
    ids = [create(client, course, headers, mc())["id"] for _ in range(3)]
    url = f"{list_url(course)}/bulk-delete"
    response = client.post(url, json={"question_ids": ids[:2]}, headers=headers)
    assert response.status_code == 200
    assert response.json() == {"deleted": 2}
    assert [q["id"] for q in client.get(list_url(course), headers=headers).json()["items"]] == [ids[2]]
    assert db.scalar(select(func.count()).select_from(QuestionOption)) == 3


def test_bulk_delete_rejects_foreign_or_empty_selection(client, db, auth, make_user, course, headers):
    mine = create(client, course, headers, mc())["id"]
    colleague = make_user(UserRole.LECTURER)
    db.add(UserCourse(user_id=colleague.id, course_id=course.id))
    db.flush()
    theirs = create(client, course, auth(colleague), mc())["id"]
    url = f"{list_url(course)}/bulk-delete"
    assert client.post(url, json={"question_ids": [mine, theirs]}, headers=headers).status_code == 404
    assert client.post(url, json={"question_ids": []}, headers=headers).status_code == 422
    other_course = make_course(db, "IF-402")
    db.add(UserCourse(user_id=colleague.id, course_id=other_course.id))
    db.flush()
    elsewhere = f"/api/v1/courses/{other_course.id}/questions/bulk-delete"
    assert client.post(elsewhere, json={"question_ids": [theirs]}, headers=auth(colleague)).status_code == 404
    assert client.get(list_url(course), headers=headers).json()["total"] == 1


def test_deleting_material_keeps_question_with_snapshot(client, db, course, lecturer, headers):
    topic = add_topic(db, course, lecturer, "Transaksi")
    material, _ = add_material(db, course, lecturer, "Pertemuan 5", [topic])
    other, _ = add_material(db, course, lecturer, "Pertemuan 6", [topic])
    body = create(client, course, headers, mc(material_id=str(material.id), topic_id=str(topic.id)))
    untouched = create(client, course, headers, mc(material_id=str(other.id)))
    assert client.delete(f"/api/v1/materials/{material.id}", headers=headers).status_code == 204
    after = client.get(f"/api/v1/questions/{body['id']}", headers=headers).json()
    assert (after["material"], after["material_title_snapshot"]) == (None, "Pertemuan 5")
    assert after["topic"]["name"] == "Transaksi"
    kept = client.get(f"/api/v1/questions/{untouched['id']}", headers=headers).json()
    assert (kept["material"]["title"], kept["material_title_snapshot"]) == ("Pertemuan 6", None)


def test_bulk_deleting_materials_snapshots_titles(client, db, course, lecturer, headers):
    first, _ = add_material(db, course, lecturer, "Bab 1", [])
    second, _ = add_material(db, course, lecturer, "Bab 2", [])
    a = create(client, course, headers, mc(material_id=str(first.id)))
    b = create(client, course, headers, mc(material_id=str(second.id)))
    response = client.post(
        f"/api/v1/courses/{course.id}/materials/bulk-delete",
        json={"material_ids": [str(first.id), str(second.id)]},
        headers=headers,
    )
    assert response.status_code == 200
    snapshots = [client.get(f"/api/v1/questions/{q['id']}", headers=headers).json()["material_title_snapshot"] for q in (a, b)]
    assert snapshots == ["Bab 1", "Bab 2"]


def test_deleting_topic_keeps_question_with_snapshot(client, db, course, lecturer, headers):
    topic = add_topic(db, course, lecturer, "Indeks")
    body = create(client, course, headers, mc(topic_id=str(topic.id)))
    assert client.delete(f"/api/v1/topics/{topic.id}", headers=headers).status_code == 204
    after = client.get(f"/api/v1/questions/{body['id']}", headers=headers).json()
    assert (after["topic"], after["topic_name_snapshot"]) == (None, "Indeks")


def test_bulk_deleting_merged_topic_snapshots_effective_name(client, db, course, lecturer, headers):
    parent = add_topic(db, course, lecturer, "Gabungan")
    child = add_topic(db, course, lecturer, "Asal")
    on_child = create(client, course, headers, mc(topic_id=str(child.id)))
    on_parent = create(client, course, headers, mc(topic_id=str(parent.id)))
    child.merged_into_topic_id = parent.id
    db.flush()
    response = client.post(
        f"/api/v1/courses/{course.id}/topics/bulk-delete", json={"topic_ids": [str(parent.id)]}, headers=headers
    )
    assert response.status_code == 200
    for question in (on_child, on_parent):
        after = client.get(f"/api/v1/questions/{question['id']}", headers=headers).json()
        assert (after["topic"], after["topic_name_snapshot"]) == (None, "Gabungan")


def test_choosing_new_source_clears_snapshot(client, db, course, lecturer, headers):
    topic = add_topic(db, course, lecturer, "Lama")
    material, _ = add_material(db, course, lecturer, "Materi lama", [])
    body = create(client, course, headers, mc(topic_id=str(topic.id), material_id=str(material.id)))
    client.delete(f"/api/v1/topics/{topic.id}", headers=headers)
    client.delete(f"/api/v1/materials/{material.id}", headers=headers)
    url = f"/api/v1/questions/{body['id']}"
    kept = client.put(url, json=mc(difficulty="medium"), headers=headers).json()
    assert (kept["topic_name_snapshot"], kept["material_title_snapshot"]) == ("Lama", "Materi lama")
    new_topic = add_topic(db, course, lecturer, "Baru")
    new_material, _ = add_material(db, course, lecturer, "Materi baru", [])
    moved = client.put(
        url, json=mc(topic_id=str(new_topic.id), material_id=str(new_material.id)), headers=headers
    ).json()
    assert (moved["topic"]["name"], moved["topic_name_snapshot"]) == ("Baru", None)
    assert (moved["material"]["title"], moved["material_title_snapshot"]) == ("Materi baru", None)


def test_topic_without_segments_is_flagged(client, db, course, lecturer, headers):
    topic = add_topic(db, course, lecturer, "Kosong")
    material, _ = add_material(db, course, lecturer, "Materi", [topic])
    body = create(client, course, headers, mc(topic_id=str(topic.id)))
    assert body["topic"]["in_materials"] is True
    db.query(MaterialSegment).filter_by(material_id=material.id).delete()
    db.flush()
    after = client.get(f"/api/v1/questions/{body['id']}", headers=headers).json()
    assert after["topic"] == {"id": str(topic.id), "name": "Kosong", "in_materials": False}


def test_question_on_merged_topic_follows_merge_and_split(client, db, course, lecturer, headers):
    parent = add_topic(db, course, lecturer, "Tujuan")
    child = add_topic(db, course, lecturer, "Sumber")
    add_material(db, course, lecturer, "Materi", [child])
    body = create(client, course, headers, mc(topic_id=str(child.id)))
    assert client.post(
        f"/api/v1/topics/{child.id}/merge", json={"target_topic_id": str(parent.id)}, headers=headers
    ).status_code == 204
    url = f"/api/v1/questions/{body['id']}"
    merged = client.get(url, headers=headers).json()
    assert merged["topic"] == {"id": str(parent.id), "name": "Tujuan", "in_materials": True}
    saved = client.put(url, json=mc(topic_id=str(parent.id), difficulty="hard"), headers=headers).json()
    assert saved["topic"]["id"] == str(parent.id)
    assert db.get(Question, body["id"]).topic_id == child.id
    client.post(f"/api/v1/topics/{parent.id}/split", json={"merged_topic_id": str(child.id), "name": "Sumber"}, headers=headers)
    assert client.get(url, headers=headers).json()["topic"]["id"] == str(child.id)


def test_topic_list_counts_questions(client, db, course, lecturer, headers):
    parent = add_topic(db, course, lecturer, "Utama")
    child = add_topic(db, course, lecturer, "Cabang")
    create(client, course, headers, mc(topic_id=str(parent.id)))
    create(client, course, headers, mc(topic_id=str(child.id)))
    create(client, course, headers, mc())
    child.merged_into_topic_id = parent.id
    db.flush()
    topics = client.get(f"/api/v1/courses/{course.id}/topics", headers=headers).json()
    assert [(t["name"], t["question_count"]) for t in topics] == [("Utama", 2)]


def test_course_with_questions_cannot_be_deleted(client, course, headers, admin_headers):
    create(client, course, headers, mc())
    response = client.delete(f"/api/v1/courses/{course.id}", headers=admin_headers)
    assert response.status_code == 409


def test_lecturer_with_questions_cannot_be_deleted(client, db, course, lecturer, headers, admin_headers):
    create(client, course, headers, mc())
    db.query(UserCourse).filter_by(user_id=lecturer.id).delete()
    db.flush()
    assert client.delete(f"/api/v1/users/{lecturer.id}", headers=admin_headers).status_code == 409


def _insert_question(db, course, owner, **values):
    defaults = {
        "id": "00000000-0000-0000-0000-000000000001",
        "course": str(course.id),
        "owner": str(owner.id),
        "type": "short_answer",
        "key": "x",
        "rubric": None,
    }
    params = {**defaults, **values}
    db.execute(
        text(
            "INSERT INTO questions (id, course_id, created_by_user_id, question_type, difficulty, "
            "question_text, answer_key, rubric, source) "
            "VALUES (:id, :course, :owner, :type, 'easy', 'Soal', :key, :rubric, 'manual')"
        ),
        params,
    )
    return params["id"]


@pytest.mark.parametrize("values", [
    {"type": "multiple_choice", "key": "A"},
    {"type": "true_false", "key": "benar"},
    {"type": "short_answer", "key": None},
    {"type": "true_false", "key": "true", "rubric": "r"},
])
def test_database_enforces_answer_key_rules(db, course, lecturer, values):
    with pytest.raises(IntegrityError):
        with db.begin_nested():
            _insert_question(db, course, lecturer, **values)


def test_database_allows_only_one_correct_option(db, course, lecturer):
    question_id = _insert_question(db, course, lecturer, type="multiple_choice", key=None)
    db.add(QuestionOption(question_id=question_id, position=1, content="A", is_correct=True))
    db.flush()
    with pytest.raises(IntegrityError):
        with db.begin_nested():
            db.add(QuestionOption(question_id=question_id, position=2, content="B", is_correct=True))
            db.flush()
