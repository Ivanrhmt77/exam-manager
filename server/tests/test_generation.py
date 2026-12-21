import re
from uuid import UUID

import pytest
from sqlalchemy import select, text, update
from sqlalchemy.exc import IntegrityError

from app.academic.models import UserCourse
from app.generation import retrieval, rules, run
from app.generation.prompts import GenerationOutput
from app.generation.models import GeneratedQuestion, GenerationStatus, QuestionGeneration, ReviewStatus
from app.llm import LLMError
from app.materials.models import MaterialChunk
from app.questions.models import Question, QuestionType
from app.users.models import UserRole
from test_topics import add_material, add_topic, make_course


@pytest.fixture
def course(db):
    return make_course(db, "IF-501")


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
def topic(db, course, lecturer):
    return add_topic(db, course, lecturer, "Normalisasi")


@pytest.fixture
def material(db, course, lecturer, topic):
    return add_material(db, course, lecturer, "Pertemuan 3", [topic], chunks_per_segment=6)[0]


def url(course):
    return f"/api/v1/courses/{course.id}/generations"


QUESTIONS = [
    "Bentuk normal manakah yang menghilangkan ketergantungan parsial?",
    "Apa tujuan utama dekomposisi tabel dalam perancangan basis data?",
    "Anomali apa yang muncul ketika menghapus satu baris menghilangkan data lain?",
    "Mengapa ketergantungan transitif perlu dihilangkan pada tahap 3NF?",
    "Kunci kandidat manakah yang dipilih menjadi primary key sebuah relasi?",
    "Kapan sebuah relasi dikatakan memenuhi Boyce-Codd Normal Form?",
    "Apa akibat redundansi data terhadap proses pembaruan nilai atribut?",
    "Atribut seperti apa yang disebut atribut bernilai banyak pada 1NF?",
    "Bagaimana cara menguji dekomposisi bersifat lossless join?",
    "Apa yang dimaksud dengan dependensi fungsional antara dua atribut?",
]


def mc_item(n, **overrides):
    item = {
        "question_text": QUESTIONS[n - 1],
        "options": [
            {"position": 1, "content": f"Bentuk normal pertama {n}", "is_correct": False},
            {"position": 2, "content": f"Bentuk normal kedua {n}", "is_correct": True},
            {"position": 3, "content": f"Bentuk normal ketiga {n}", "is_correct": False},
            {"position": 4, "content": f"Bentuk normal Boyce {n}", "is_correct": False},
        ],
        "explanation": "Bentuk normal kedua menghilangkan ketergantungan parsial.",
        "bloom_level": "understand",
        "source_chunk": 1,
        "source_quote": "isi",
    }
    item.update(overrides)
    return item


def output(*items, notes=None):
    return {"questions": list(items), "notes": notes}


def payload(material, topics=(), **overrides):
    data = {
        "material_id": str(material.id),
        "topic_ids": [str(topic.id) for topic in topics],
        "question_type": "multiple_choice",
        "difficulty": "medium",
        "question_count": 2,
    }
    data.update(overrides)
    return data


def generate(client, course, headers, body):
    response = client.post(url(course), json=body, headers=headers)
    assert response.status_code == 202, response.text
    return client.get(f"/api/v1/generations/{response.json()['id']}", headers=headers).json()


def test_generation_creates_candidates_in_batches(client, db, course, headers, topic, material, llm_stub):
    llm_stub.generations = [output(*[mc_item(n) for n in range(1, 6)]), output(mc_item(6), mc_item(7))]
    body = generate(client, course, headers, payload(material, question_count=7))
    assert body["status"] == "completed"
    assert body["error_message"] is None
    assert [c["position"] for c in body["candidates"]] == list(range(1, 8))
    assert body["candidate_count"] == 7
    assert body["material"] == {"id": str(material.id), "name": "Pertemuan 3"}
    assert body["topics"] == []
    first = body["candidates"][0]
    assert first["review_status"] == "pending"
    assert first["topic"]["id"] == str(topic.id)
    assert first["source_chunk"]["material"]["name"] == "Pertemuan 3"
    assert [o["is_correct"] for o in first["options"]] == [False, True, False, False]
    prompts = [prompt for name, prompt in llm_stub.calls if name == "GenerationOutput"]
    assert len(prompts) == 2
    assert "Buat tepat 5 soal pilihan ganda" in prompts[0] and "Buat tepat 2 soal" in prompts[1]
    assert '"Pertemuan 3" (topik: Normalisasi)' in prompts[0] and "Basis Data" in prompts[0]
    assert "SOAL YANG SUDAH ADA" not in prompts[0]
    existing = prompts[1].split("SOAL YANG SUDAH ADA")[1].split("KONTEKS")[0]
    assert all(QUESTIONS[n] in existing for n in range(5))
    generation = db.get(QuestionGeneration, body["id"])
    assert generation.prompt_version == "gen-C-v9"
    assert generation.started_at <= generation.completed_at
    batches = [item["batch"] for item in generation.context]
    assert batches.count(1) == 5 and batches.count(2) == 5
    assert len({item["chunk_id"] for item in generation.context}) == 6


def test_discarded_candidates_are_replaced_until_count_is_met(client, course, headers, topic, material, llm_stub):
    llm_stub.generations = [
        output(mc_item(1), mc_item(2, question_text="Perhatikan gambar berikut, manakah bentuk normal yang benar?"), mc_item(3)),
        output(mc_item(1)),
        output(mc_item(4)),
    ]
    body = generate(client, course, headers, payload(material, question_count=3))
    assert body["status"] == "completed" and body["error_message"] is None
    assert [c["question_text"] for c in body["candidates"]] == [QUESTIONS[0], QUESTIONS[2], QUESTIONS[3]]
    prompts = [prompt for name, prompt in llm_stub.calls if name == "GenerationOutput"]
    assert len(prompts) == 3 and all("Buat tepat 1 soal" in prompt for prompt in prompts[1:])


def test_replacement_rounds_are_limited(client, course, headers, topic, material, llm_stub):
    llm_stub.generations = [output(mc_item(1))]
    body = generate(client, course, headers, payload(material, question_count=2))
    assert len(body["candidates"]) == 1 and "1 dari 2 soal dibuat" in body["error_message"]
    assert len([name for name, _ in llm_stub.calls if name == "GenerationOutput"]) == 1 + run.EXTRA_ROUNDS


def test_invalid_candidates_are_discarded_with_note(client, course, headers, topic, material, llm_stub):
    llm_stub.generations = [
        output(
            mc_item(1),
            mc_item(2, question_text="Perhatikan gambar berikut, manakah bentuk normal yang benar?"),
            mc_item(3, options=[{"position": 1, "content": "A", "is_correct": True}]),
            mc_item(4, question_text="What is the normal form that is used for this table?"),
            notes="Konteks terbatas",
        )
    ]
    body = generate(client, course, headers, payload(material, question_count=4))
    assert body["status"] == "completed"
    assert len(body["candidates"]) == 1
    note = body["error_message"]
    assert "1 dari 4 soal dibuat" in note and "kandidat dibuang" in note
    assert "merujuk gambar atau tabel" in note and "bukan bahasa Indonesia" in note
    assert "Catatan AI: Konteks terbatas" in note


def test_short_answer_rules(client, course, headers, topic, material, llm_stub):
    item = {"explanation": "-", "source_chunk": 1, "source_quote": "isi"}
    llm_stub.generations = [
        output(
            {**item, "question_text": "Operator apa yang menambah nilai x dengan dua?", "answer_key": "x = x + 2"},
            {**item, "question_text": "Apa nama bentuk normal kedua dalam singkatan?", "answer_key": "bentuk normal kedua lengkap"},
            {**item, "question_text": "Apa singkatan dari bentuk normal kedua?", "answer_key": ""},
        )
    ]
    body = generate(client, course, headers, payload(material, question_type="short_answer", question_count=3))
    assert [c["answer_key"] for c in body["candidates"]] == ["x = x + 2"]
    assert "jawaban lebih dari 3 kata" in body["error_message"] and "kunci kosong" in body["error_message"]


def test_short_answer_numbers_and_units(client, db, course, headers, topic, material, llm_stub):
    item = {"explanation": "-", "source_chunk": 1, "source_quote": "isi"}
    llm_stub.generations = [
        output(
            {**item, "question_text": "Berapakah nilai akar waktu t yang dipilih?", "answer_key": "positif"},
            {**item, "question_text": "Berapa tinggi maksimum bola? (tulis beserta satuannya)", "answer_key": "20"},
            {**item, "question_text": "Berapa waktu bola mencapai titik tertinggi?", "answer_key": "3 s"},
            {**item, "question_text": "Berapa jarak tempuh bola?", "answer_key": "24", "unit": "m"},
        ),
        output(
            {**item, "question_text": "Berapa percepatan bola?", "answer_key": "9,8", "unit": "m/s^2"},
            {**item, "question_text": "Berapa jumlah bit pada satu byte?", "answer_key": "8"},
        )
    ]
    body = generate(client, course, headers, payload(material, question_type="short_answer", question_count=4))
    assert [(c["question_text"], c["answer_key"]) for c in body["candidates"]] == [
        ("Berapa waktu bola mencapai titik tertinggi? (tulis beserta satuannya)", "3 s"),
        ("Berapa jarak tempuh bola? (tulis beserta satuannya)", "24 m"),
        ("Berapa percepatan bola? (dalam m/s^2)", "9,8"),
        ("Berapa jumlah bit pada satu byte?", "8"),
    ]
    assert body["error_message"] is None
    raw = db.get(QuestionGeneration, body["id"]).raw_output
    assert "positif" in raw and '"answer_key": "20"' in raw


def test_llm_failure_marks_generation_failed(client, course, headers, topic, material, llm_stub):
    llm_stub.generations = [LLMError("generate_json: 503")]
    body = generate(client, course, headers, payload(material))
    assert body["status"] == "failed"
    assert "Layanan AI tidak merespons" in body["error_message"]
    assert body["candidates"] == []


def test_failure_in_later_batch_keeps_earlier_candidates(client, course, headers, topic, material, llm_stub):
    llm_stub.generations = [output(*[mc_item(n) for n in range(1, 6)]), LLMError("x"), LLMError("x")]
    body = generate(client, course, headers, payload(material, question_count=10))
    assert body["status"] == "completed"
    assert len(body["candidates"]) == 5
    assert "5 dari 10 soal dibuat" in body["error_message"]
    assert "terhenti" in body["error_message"]


def test_no_valid_candidate_fails(client, course, headers, topic, material, llm_stub):
    llm_stub.generations = [output(mc_item(1, source_chunk=9))]
    body = generate(client, course, headers, payload(material, question_count=1))
    assert body["status"] == "failed"
    assert "Tidak ada soal yang lolos validasi" in body["error_message"]
    assert "sumber di luar konteks" in body["error_message"]


def test_create_validation(client, db, make_user, course, lecturer, headers, topic, material):
    elsewhere = add_topic(db, course, lecturer, "Transaksi")
    add_material(db, course, lecturer, "Pertemuan 4", [elsewhere])
    empty = add_material(db, course, lecturer, "Kosong", [add_topic(db, course, lecturer, "Kosong")], 0)[0]
    stranger = make_user(UserRole.LECTURER)
    foreign = add_material(db, course, stranger, "Milik lain", [add_topic(db, course, stranger, "Lain")])[0]
    db.flush()
    cases = [
        (payload(material, [elsewhere]), 422),
        (payload(foreign), 422),
        (payload(empty), 422),
        ({**payload(material), "material_id": "bukan-uuid"}, 422),
        (payload(material, question_count=0), 422),
        (payload(material, question_count=11), 422),
        (payload(material, question_type="matching"), 422),
    ]
    for body, expected in cases:
        assert client.post(url(course), json=body, headers=headers).status_code == expected
    assert db.scalar(select(QuestionGeneration.id)) is None


def test_generations_are_private(client, db, auth, make_user, course, headers, topic, material, llm_stub):
    llm_stub.generations = [output(mc_item(1))]
    body = generate(client, course, headers, payload(material, question_count=1))
    colleague = make_user(UserRole.LECTURER)
    db.add(UserCourse(user_id=colleague.id, course_id=course.id))
    db.flush()
    other = auth(colleague)
    candidate = body["candidates"][0]["id"]
    assert client.get(url(course), headers=other).json() == []
    assert client.get(f"/api/v1/generations/{body['id']}", headers=other).status_code == 404
    assert client.post(f"/api/v1/generations/{body['id']}/accept-all", headers=other).status_code == 404
    assert client.post(f"/api/v1/generated-questions/{candidate}/accept", headers=other).status_code == 404
    assert client.post(f"/api/v1/generated-questions/{candidate}/reject", headers=other).status_code == 404
    assert client.put(f"/api/v1/generated-questions/{candidate}", json={"question_text": "x"}, headers=other).status_code == 404
    assert client.post(url(course), json=payload(material), headers=other).status_code == 422
    assert client.get(url(course), headers=auth(make_user(UserRole.STUDENT))).status_code == 403


def test_list_shows_history_with_counts(client, course, headers, topic, material, llm_stub):
    llm_stub.generations = [output(mc_item(1), mc_item(2))]
    body = generate(client, course, headers, payload(material))
    first, second = body["candidates"]
    client.post(f"/api/v1/generated-questions/{first['id']}/accept", headers=headers)
    client.post(f"/api/v1/generated-questions/{second['id']}/reject", headers=headers)
    history = client.get(url(course), headers=headers).json()
    assert len(history) == 1
    item = history[0]
    assert (item["candidate_count"], item["accepted_count"], item["rejected_count"]) == (2, 1, 1)
    assert "candidates" not in item


def test_accept_copies_candidate_to_bank(client, db, course, lecturer, headers, topic, material, llm_stub):
    llm_stub.generations = [output(mc_item(1, source_chunk=2))]
    body = generate(client, course, headers, payload(material, question_count=1, bloom_level="apply"))
    candidate = body["candidates"][0]
    chunk_id = candidate["source_chunk"]["id"]
    response = client.post(f"/api/v1/generated-questions/{candidate['id']}/accept", headers=headers)
    assert response.status_code == 200
    accepted = response.json()
    assert accepted["review_status"] == "accepted" and accepted["question_id"]
    question = client.get(f"/api/v1/questions/{accepted['question_id']}", headers=headers).json()
    assert question["source"] == "ai"
    assert (question["question_type"], question["difficulty"], question["bloom_level"]) == (
        "multiple_choice",
        "medium",
        "apply",
    )
    assert question["topic"]["id"] == str(topic.id)
    assert question["material"]["title"] == "Pertemuan 3"
    assert [o["content"] for o in question["options"]] == [o["content"] for o in candidate["options"]]
    chunk = db.get(MaterialChunk, chunk_id)
    db.refresh(chunk)
    assert chunk.used_count == 1 and chunk.last_used_at is not None
    row = db.get(GeneratedQuestion, candidate["id"])
    assert row.reviewed_by_user_id == lecturer.id and row.reviewed_at is not None

    again = client.post(f"/api/v1/generated-questions/{candidate['id']}/accept", headers=headers)
    assert again.status_code == 409
    assert client.post(f"/api/v1/generated-questions/{candidate['id']}/reject", headers=headers).status_code == 409
    edit = client.put(f"/api/v1/generated-questions/{candidate['id']}", json={"question_text": "x"}, headers=headers)
    assert edit.status_code == 409


def test_edit_validates_and_marks_edited(client, db, course, headers, topic, material, llm_stub):
    llm_stub.generations = [output(mc_item(1))]
    candidate = generate(client, course, headers, payload(material, question_count=1))["candidates"][0]
    path = f"/api/v1/generated-questions/{candidate['id']}"
    same = {
        "question_text": candidate["question_text"],
        "explanation": candidate["explanation"],
        "options": [{"content": o["content"], "is_correct": o["is_correct"]} for o in candidate["options"]],
    }
    assert client.put(path, json=same, headers=headers).json()["is_edited"] is False
    invalid = {**same, "options": [{"content": "A"}, {"content": "B"}]}
    assert client.put(path, json=invalid, headers=headers).status_code == 422
    changed = {**same, "options": [{"content": "2NF", "is_correct": True}, {"content": "3NF"}]}
    updated = client.put(path, json=changed, headers=headers).json()
    assert updated["is_edited"] is True
    assert updated["options"] == [
        {"position": 1, "content": "2NF", "is_correct": True},
        {"position": 2, "content": "3NF", "is_correct": False},
    ]
    accepted = client.post(f"{path}/accept", headers=headers).json()
    question = db.get(Question, accepted["question_id"])
    assert [o.content for o in question.options] == ["2NF", "3NF"]


def test_edit_true_false_requires_valid_key(client, course, headers, topic, material, llm_stub):
    item = {"question_text": "Bentuk normal kedua menghilangkan ketergantungan parsial.", "answer_key": "TRUE",
            "explanation": "-", "source_chunk": 1, "source_quote": "isi"}
    llm_stub.generations = [output(item)]
    candidate = generate(client, course, headers, payload(material, question_type="true_false", question_count=1))[
        "candidates"
    ][0]
    assert candidate["answer_key"] == "true"
    path = f"/api/v1/generated-questions/{candidate['id']}"
    assert client.put(path, json={"question_text": item["question_text"], "answer_key": "ya"}, headers=headers).status_code == 422
    body = {"question_text": item["question_text"], "answer_key": "false"}
    assert client.put(path, json=body, headers=headers).json()["answer_key"] == "false"


def test_reject_and_accept_all(client, db, course, headers, topic, material, llm_stub):
    llm_stub.generations = [output(mc_item(1), mc_item(2), mc_item(3))]
    body = generate(client, course, headers, payload(material, question_count=3))
    first = body["candidates"][0]["id"]
    rejected = client.post(f"/api/v1/generated-questions/{first}/reject", headers=headers).json()
    assert rejected["review_status"] == "rejected" and rejected["question_id"] is None
    result = client.post(f"/api/v1/generations/{body['id']}/accept-all", headers=headers)
    assert result.json() == {"accepted": 2}
    statuses = [c["review_status"] for c in client.get(f"/api/v1/generations/{body['id']}", headers=headers).json()["candidates"]]
    assert statuses == ["rejected", "accepted", "accepted"]
    assert db.query(Question).count() == 2
    assert client.post(f"/api/v1/generations/{body['id']}/accept-all", headers=headers).json() == {"accepted": 0}


def test_review_warnings(client, course, headers, topic, material, llm_stub):
    long_key = mc_item(
        1,
        options=[
            {"position": 1, "content": "1NF", "is_correct": False},
            {"position": 2, "content": "Bentuk normal kedua tanpa ketergantungan parsial", "is_correct": True},
            {"position": 3, "content": "3NF", "is_correct": False},
            {"position": 4, "content": "BCNF", "is_correct": False},
        ],
    )
    numbers = mc_item(
        2,
        question_text="Berapa jumlah bentuk normal yang dibahas menurut materi ini?",
        options=[
            {"position": 1, "content": "3", "is_correct": True},
            {"position": 2, "content": "1", "is_correct": False},
            {"position": 3, "content": "4", "is_correct": False},
            {"position": 4, "content": "2", "is_correct": False},
        ],
        source_quote="kalimat yang sama sekali tidak ada di konteks mana pun",
    )
    llm_stub.generations = [output(long_key, numbers, mc_item(3), mc_item(4))]
    body = generate(client, course, headers, payload(material, question_count=4))
    candidates = body["candidates"]
    path = f"/api/v1/generated-questions/{candidates[3]['id']}"
    options = [{"content": o["content"], "is_correct": o["is_correct"]} for o in candidates[2]["options"]]
    copy = {"question_text": QUESTIONS[2], "options": options}
    client.put(path, json=copy, headers=headers)
    candidates = client.get(f"/api/v1/generations/{body['id']}", headers=headers).json()["candidates"]
    assert candidates[0]["warnings"] == ["Kunci jawaban satu-satunya pilihan terpanjang"]
    assert set(candidates[1]["warnings"]) == {
        "Soal merujuk materi, konteks, atau slide",
        "Pilihan angka tidak berurutan",
        "Kutipan sumber tidak ditemukan di materi",
    }
    assert candidates[2]["warnings"] == []
    assert candidates[3]["warnings"] == ["Mirip dengan soal nomor 3"]
    client.post(f"/api/v1/generated-questions/{candidates[2]['id']}/reject", headers=headers)
    refreshed = client.get(f"/api/v1/generations/{body['id']}", headers=headers).json()
    assert refreshed["candidates"][3]["warnings"] == []


def test_duplicates_of_existing_questions_are_discarded(client, db, course, lecturer, headers, topic, material, llm_stub):
    other = add_topic(db, course, lecturer, "Indeks")
    add_material(db, course, lecturer, "Pertemuan 9", [other])
    bank = {"question_type": "short_answer", "difficulty": "easy", "question_text": QUESTIONS[0], "answer_key": "2NF"}
    client.post(f"/api/v1/courses/{course.id}/questions", json={**bank, "topic_id": str(topic.id)}, headers=headers)
    unrelated = {**bank, "question_text": QUESTIONS[9], "topic_id": str(other.id)}
    client.post(f"/api/v1/courses/{course.id}/questions", json=unrelated, headers=headers)
    llm_stub.generations = [output(mc_item(2), mc_item(3))]
    first = generate(client, course, headers, payload(material))
    assert len(first["candidates"]) == 2
    rephrased = mc_item(1, question_text=QUESTIONS[0].replace("manakah", "mana"))
    llm_stub.generations = [output(rephrased, mc_item(2, question_text=QUESTIONS[1] + " "), mc_item(4), mc_item(4))]
    body = generate(client, course, headers, payload(material, question_count=4))
    assert [c["question_text"] for c in body["candidates"]] == [QUESTIONS[3]]
    assert "kandidat dibuang: mirip soal yang sudah ada" in body["error_message"]
    prompt = [p for name, p in llm_stub.calls if name == "GenerationOutput"][-1]
    existing = prompt.split("SOAL YANG SUDAH ADA")[1].split("KONTEKS")[0]
    assert f"{QUESTIONS[0]} (jawaban: 2NF)" in existing
    assert QUESTIONS[1] in existing and QUESTIONS[2] in existing
    assert QUESTIONS[9] not in existing


def test_reject_all(client, db, course, headers, topic, material, llm_stub):
    llm_stub.generations = [output(mc_item(1), mc_item(2), mc_item(3))]
    body = generate(client, course, headers, payload(material, question_count=3))
    first = body["candidates"][0]["id"]
    client.post(f"/api/v1/generated-questions/{first}/accept", headers=headers)
    result = client.post(f"/api/v1/generations/{body['id']}/reject-all", headers=headers)
    assert result.json() == {"rejected": 2}
    detail = client.get(f"/api/v1/generations/{body['id']}", headers=headers).json()
    assert [c["review_status"] for c in detail["candidates"]] == ["accepted", "rejected", "rejected"]
    assert db.query(Question).count() == 1
    assert client.post(f"/api/v1/generations/{body['id']}/reject-all", headers=headers).json() == {"rejected": 0}


def test_true_false_and_short_answer_warnings(client, course, headers, topic, material, llm_stub):
    item = {"explanation": "-", "source_chunk": 1, "source_quote": "isi"}
    llm_stub.generations = [output({**item, "question_text": "Relasi selalu memiliki kunci primer tunggal.", "answer_key": "false"})]
    tf = generate(client, course, headers, payload(material, question_type="true_false", question_count=1))
    assert tf["candidates"][0]["warnings"] == ["Pernyataan memakai kata mutlak"]
    llm_stub.generations = [output({**item, "question_text": "Singkatan bentuk normal kedua adalah 2NF, benar?", "answer_key": "2NF"})]
    sa = generate(client, course, headers, payload(material, question_type="short_answer", question_count=1))
    assert sa["candidates"][0]["warnings"] == ["Jawaban tertulis di soal"]


def _running(db, course, lecturer, material, status=GenerationStatus.PENDING):
    generation = QuestionGeneration(
        course_id=course.id,
        requested_by_user_id=lecturer.id,
        question_type="essay",
        difficulty="easy",
        question_count=1,
        params={"material_id": str(material.id), "topic_ids": []},
        status=status,
    )
    db.add(generation)
    db.flush()
    return generation


def test_material_changes_blocked_while_generating(client, db, course, lecturer, headers, topic):
    material = add_material(db, course, lecturer, "Pertemuan 5", [topic])[0]
    other_topic = add_topic(db, course, lecturer, "Transaksi")
    unrelated = add_material(db, course, lecturer, "Pertemuan 6", [other_topic])[0]
    generation = _running(db, course, lecturer, material, GenerationStatus.PROCESSING)
    base = "/api/v1/materials"
    assert client.delete(f"{base}/{material.id}", headers=headers).status_code == 409
    assert client.post(f"{base}/{material.id}/reprocess", headers=headers).status_code == 409
    bulk = f"/api/v1/courses/{course.id}/materials/bulk-delete"
    both = {"material_ids": [str(material.id), str(unrelated.id)]}
    assert client.post(bulk, json=both, headers=headers).status_code == 409
    assert client.delete(f"{base}/{unrelated.id}", headers=headers).status_code == 204
    generation.status = GenerationStatus.COMPLETED
    db.flush()
    assert client.delete(f"{base}/{material.id}", headers=headers).status_code == 204


def test_interrupted_generations_fail_on_startup(db, course, lecturer, topic, material, monkeypatch):
    pending = _running(db, course, lecturer, material)
    processing = _running(db, course, lecturer, material, GenerationStatus.PROCESSING)
    done = _running(db, course, lecturer, material, GenerationStatus.COMPLETED)
    monkeypatch.setattr(db, "close", lambda: None)
    monkeypatch.setattr(run, "SessionLocal", lambda: db)
    run.fail_interrupted()
    for generation in (pending, processing, done):
        db.refresh(generation)
    assert pending.status == processing.status == GenerationStatus.FAILED
    assert "server restart" in pending.error_message
    assert done.status == GenerationStatus.COMPLETED


def test_retrieval_is_random_and_avoids_chunks_used_in_generation(db, course, lecturer, topic, material):
    first = retrieval.select_chunks(db, material.id, [], set())
    assert len(first) == 5 and {c["topic_id"] for c in first} == {topic.id}
    second = retrieval.select_chunks(db, material.id, [], {c["chunk_id"] for c in first})
    assert second[0]["chunk_id"] not in {c["chunk_id"] for c in first}
    orders = {tuple(c["chunk_id"] for c in retrieval.select_chunks(db, material.id, [], set())) for _ in range(10)}
    assert len(orders) > 1


def test_generation_can_target_several_topics_of_a_material(client, db, course, lecturer, headers, llm_stub):
    topics = [add_topic(db, course, lecturer, name) for name in ("Kinematika", "Dinamika", "Energi")]
    merged = add_topic(db, course, lecturer, "Gerak lurus")
    material = add_material(db, course, lecturer, "Mekanika", [*topics, merged], chunks_per_segment=3)[0]
    merged.merged_into_topic_id = topics[0].id
    db.flush()
    assert retrieval.material_topics(db, material.id) == {topic.id for topic in topics}
    chunks = retrieval.select_chunks(db, material.id, [topics[0].id, topics[2].id], set())
    assert {c["topic_id"] for c in chunks} <= {topics[0].id, topics[2].id}
    llm_stub.generations = [output(mc_item(1))]
    body = generate(client, course, headers, payload(material, [topics[2], topics[0]], question_count=1))
    assert sorted(t["name"] for t in body["topics"]) == ["Energi", "Kinematika"]
    assert body["candidates"][0]["topic"]["id"] in {str(topics[0].id), str(topics[2].id)}
    prompt = next(prompt for name, prompt in llm_stub.calls if name == "GenerationOutput")
    assert '"Mekanika" (topik: Energi; Kinematika)' in prompt


def test_batches():
    assert run.batches(1) == [1]
    assert run.batches(5) == [5]
    assert run.batches(12) == [5, 5, 2]


def test_deleting_bank_question_keeps_candidate(client, db, course, headers, topic, material, llm_stub):
    llm_stub.generations = [output(mc_item(1))]
    candidate = generate(client, course, headers, payload(material, question_count=1))["candidates"][0]
    accepted = client.post(f"/api/v1/generated-questions/{candidate['id']}/accept", headers=headers).json()
    assert client.delete(f"/api/v1/questions/{accepted['question_id']}", headers=headers).status_code == 204
    row = db.get(GeneratedQuestion, candidate["id"])
    db.refresh(row)
    assert row.question_id is None and row.review_status == ReviewStatus.ACCEPTED


def test_deleting_topic_and_material_keeps_candidates(client, db, course, headers, topic, material, llm_stub):
    llm_stub.generations = [output(mc_item(1))]
    body = generate(client, course, headers, payload(material, question_count=1))
    material_id = body["candidates"][0]["source_chunk"]["material"]["id"]
    assert client.delete(f"/api/v1/materials/{material_id}", headers=headers).status_code == 204
    assert client.delete(f"/api/v1/topics/{topic.id}", headers=headers).status_code == 204
    detail = client.get(f"/api/v1/generations/{body['id']}", headers=headers).json()
    assert detail["material"] is None and detail["topics"] == []
    candidate = detail["candidates"][0]
    assert candidate["source_chunk"] is None and candidate["topic"] is None
    assert candidate["source_quote"] == "isi"
    assert candidate["warnings"] == []


def test_delete_generation_keeps_accepted_questions(client, db, course, headers, topic, material, llm_stub):
    llm_stub.generations = [output(mc_item(1), mc_item(2))]
    body = generate(client, course, headers, payload(material))
    accepted = client.post(f"/api/v1/generated-questions/{body['candidates'][0]['id']}/accept", headers=headers).json()
    path = f"/api/v1/generations/{body['id']}"
    assert client.delete(path, headers=headers).status_code == 204
    assert client.get(path, headers=headers).status_code == 404
    assert db.scalar(select(GeneratedQuestion.id)) is None
    assert client.get(f"/api/v1/questions/{accepted['question_id']}", headers=headers).status_code == 200
    assert client.get(url(course), headers=headers).json() == []


def test_delete_generation_rules(client, db, auth, make_user, course, lecturer, headers, topic, material):
    running = _running(db, course, lecturer, topic, GenerationStatus.PROCESSING)
    path = f"/api/v1/generations/{running.id}"
    assert client.delete(path, headers=headers).status_code == 409
    colleague = make_user(UserRole.LECTURER)
    db.add(UserCourse(user_id=colleague.id, course_id=course.id))
    running.status = GenerationStatus.FAILED
    db.flush()
    assert client.delete(path, headers=auth(colleague)).status_code == 404
    assert client.delete(path, headers=headers).status_code == 204


def test_lecturer_with_generations_cannot_be_deleted(client, db, course, lecturer, topic, material, admin_headers):
    _running(db, course, lecturer, topic, GenerationStatus.COMPLETED)
    db.query(UserCourse).filter_by(user_id=lecturer.id).delete()
    db.flush()
    assert client.delete(f"/api/v1/users/{lecturer.id}", headers=admin_headers).status_code == 409


def test_database_rules(db, course, lecturer, topic, material):
    generation = _running(db, course, lecturer, topic)
    with pytest.raises(IntegrityError):
        with db.begin_nested():
            db.execute(update(QuestionGeneration).where(QuestionGeneration.id == generation.id).values(question_count=21))
    db.add(GeneratedQuestion(question_generation_id=generation.id, position=1, question_text="a"))
    db.flush()
    with pytest.raises(IntegrityError):
        with db.begin_nested():
            db.add(GeneratedQuestion(question_generation_id=generation.id, position=1, question_text="b"))
            db.flush()
    db.execute(text("DELETE FROM question_generations WHERE id = :id"), {"id": str(generation.id)})
    assert db.scalar(select(GeneratedQuestion.id)) is None


def test_short_answer_alternatives_include_long_expansions(client, course, headers, topic, material, llm_stub):
    item = {"explanation": "-", "source_chunk": 1, "source_quote": "isi"}
    llm_stub.generations = [
        output(
            {
                **item,
                "question_text": "Perangkat lunak pengelola basis data disebut apa? Tuliskan singkatannya.",
                "answer_key": "DBMS",
                "accepted_answers": [
                    "Database Management System",
                    "dbms",
                    " Sistem  Manajemen Basis Data ",
                    "database management system",
                    "",
                ],
            }
        )
    ]
    body = generate(client, course, headers, payload(material, question_type="short_answer", question_count=1))
    candidate = body["candidates"][0]
    assert candidate["accepted_answers"] == ["Database Management System", "Sistem Manajemen Basis Data"]
    assert candidate["keywords"] == []
    prompt = next(prompt for name, prompt in llm_stub.calls if name == "GenerationOutput")
    assert "kepanjangannya WAJIB ada" in prompt
    accepted = client.post(f"/api/v1/generated-questions/{candidate['id']}/accept", headers=headers).json()
    question = client.get(f"/api/v1/questions/{accepted['question_id']}", headers=headers).json()
    assert question["accepted_answers"] == ["Database Management System", "Sistem Manajemen Basis Data"]


def test_essay_keywords_are_kept_and_editable(client, course, headers, topic, material, llm_stub):
    llm_stub.generations = [
        output(
            {
                "question_text": "Jelaskan perbedaan 2NF dan 3NF beserta contohnya.",
                "answer_key": "3NF menghilangkan dependensi transitif.",
                "rubric": "Definisi (50), contoh (50).",
                "keywords": [
                    {"keyword": "dependensi transitif", "synonyms": ["transitive dependency", "Dependensi Transitif"]},
                    {"keyword": "3NF", "synonyms": []},
                    {"keyword": "3nf", "synonyms": ["bentuk normal ketiga"]},
                ],
                "explanation": "-",
                "source_chunk": 1,
                "source_quote": "isi",
            }
        )
    ]
    body = generate(client, course, headers, payload(material, question_type="essay", question_count=1))
    candidate = body["candidates"][0]
    assert candidate["keywords"] == [
        {"keyword": "dependensi transitif", "synonyms": ["transitive dependency"]},
        {"keyword": "3NF", "synonyms": []},
    ]
    edited = client.put(
        f"/api/v1/generated-questions/{candidate['id']}",
        json={
            "question_text": candidate["question_text"],
            "answer_key": candidate["answer_key"],
            "rubric": candidate["rubric"],
            "keywords": [{"keyword": "3NF", "synonyms": ["bentuk normal ketiga"]}],
        },
        headers=headers,
    ).json()
    assert edited["is_edited"] is True
    accepted = client.post(f"/api/v1/generated-questions/{candidate['id']}/accept", headers=headers).json()
    question = client.get(f"/api/v1/questions/{accepted['question_id']}", headers=headers).json()
    assert question["keywords"] == [{"keyword": "3NF", "synonyms": ["bentuk normal ketiga"]}]


def test_rejects_numeric_questions_without_numbers_or_required_units():
    item = mc_item(1, options=None, answer_key="positif", question_text="Berapakah nilai akar waktu t yang dipilih?")
    parsed = GenerationOutput.model_validate({"questions": [item]}).questions[0]
    assert rules.rejections(parsed, QuestionType.SHORT_ANSWER, 5) == ['menanyakan "berapa" tetapi kunci bukan angka']
    unit = parsed.model_copy(update={"question_text": "Berapa tingginya? (tulis beserta satuannya)", "answer_key": "20"})
    assert rules.rejections(unit, QuestionType.SHORT_ANSWER, 5) == ["diminta menulis satuan tetapi kunci tanpa satuan"]


def _short(**fields):
    item = {"explanation": "-", "source_chunk": 1, "source_quote": "isi", **fields}
    return GenerationOutput.model_validate({"questions": [item]}).questions[0]


def test_unit_answers_drop_alternatives_without_unit():
    item = rules.apply_unit(_short(question_text="Berapa waktunya?", answer_key="1,2", unit="s", accepted_answers=["1.2", "1,2 detik"]))
    assert (item.answer_key, item.accepted_answers) == ("1,2 s", ["1,2 detik"])


def test_keys_with_formulas_or_symbols_are_rejected():
    for key in ("v0 cos θ", "v0 cos theta", "akar 2", "x^2", "30°", "45 derajat"):
        item = _short(question_text="Apa rumus komponen kecepatan horizontal?", answer_key=key)
        assert rules.rejections(item, QuestionType.SHORT_ANSWER, 5) == ["kunci berupa rumus atau simbol"], key
    assert rules.rejections(_short(question_text="Berapa jaraknya?", answer_key="24 m/s"), QuestionType.SHORT_ANSWER, 5) == []
    assert run._accepted_answers(_short(question_text="x", answer_key="gaya", accepted_answers=["F", "θ"]), QuestionType.SHORT_ANSWER, "gaya") == ["F"]


def test_keys_are_unique_within_a_generation_except_numbers(client, course, headers, topic, material, llm_stub):
    item = {"explanation": "-", "source_chunk": 1, "source_quote": "isi"}
    llm_stub.generations = [
        output(
            {**item, "question_text": "Apa singkatan sistem pengelola basis data?", "answer_key": "DBMS"},
            {**item, "question_text": "Perangkat lunak pengelola data disebut apa?", "answer_key": "dbms"},
            {**item, "question_text": "Berapa jumlah bit dalam satu byte?", "answer_key": "8"},
            {**item, "question_text": "Berapa jumlah planet di tata surya?", "answer_key": "8"},
        ),
        output({**item, "question_text": "Bahasa untuk mengambil data disebut apa?", "answer_key": "SQL"}),
    ]
    body = generate(client, course, headers, payload(material, question_type="short_answer", question_count=4))
    assert [c["answer_key"] for c in body["candidates"]] == ["DBMS", "8", "8", "SQL"]
    assert body["error_message"] is None


def test_short_answers_do_not_ask_how_or_why():
    for text in ("Bagaimana sifat gerak horizontal pada gerak parabola?", "Mengapa waktu negatif ditolak?"):
        item = _short(question_text=text, answer_key="konstan")
        assert rules.rejections(item, QuestionType.SHORT_ANSWER, 5) == ['isian singkat memakai "bagaimana" atau "mengapa"']


def test_chunks_rotate_across_generations(client, db, course, headers, topic, material, llm_stub):
    llm_stub.generations = [output(mc_item(1))]
    first = generate(client, course, headers, payload(material, question_count=1))
    sampled = {UUID(item["chunk_id"]) for item in db.get(QuestionGeneration, first["id"]).context}
    assert len(sampled) == 5
    client.delete(f"/api/v1/generations/{first['id']}", headers=headers)
    fresh = retrieval.select_chunks(db, material.id, [], set())
    assert fresh[0]["chunk_id"] not in sampled


def test_each_question_gets_its_own_context(client, course, headers, topic, material, llm_stub):
    llm_stub.generations = [output(*[mc_item(n) for n in range(1, 6)])]
    generate(client, course, headers, payload(material, question_count=5))
    prompt = next(prompt for name, prompt in llm_stub.calls if name == "GenerationOutput")
    focus = re.findall(r"- Soal \d dibuat dari konteks \[(\d)\]", prompt.split("PEMBAGIAN KONTEKS")[-1])
    assert sorted(focus) == ["1", "2", "3", "4", "5"]
    kinds = re.findall(r"jenis (hitungan|konsep)\.", prompt.split("PEMBAGIAN KONTEKS")[-1])
    assert len(kinds) == 5 and kinds.count("hitungan") in (2, 3)


def test_question_kinds_are_balanced():
    for count in range(1, 11):
        kinds = [kind for _, kind in run._focus(5, count, QuestionType.MULTIPLE_CHOICE)]
        assert abs(kinds.count(run.CALCULATION) - kinds.count(run.CONCEPT)) <= 1
        essays = [kind for _, kind in run._focus(5, count, QuestionType.ESSAY)]
        assert essays == [run.CONCEPT] * count


def essay(question, keyword):
    return GenerationOutput.model_validate({"questions": [{
        "question_text": question,
        "answer_key": "Kecepatan horizontal tetap karena tidak ada percepatan mendatar.",
        "rubric": "Alasan (100).",
        "keywords": [{"keyword": keyword, "synonyms": []}],
        "explanation": "-",
        "source_chunk": 1,
        "source_quote": "isi",
    }]}).questions[0]


def test_essays_must_not_contain_formulas():
    concept = essay("Jelaskan mengapa kecepatan horizontal pada gerak parabola tetap.", "percepatan")
    assert rules.rejections(concept, QuestionType.ESSAY, 5) == []
    for item in (
        essay("Jelaskan arti persamaan h = 20t - 5t^2 pada gerak vertikal.", "ketinggian"),
        essay("Jelaskan mengapa kecepatan horizontal pada gerak parabola tetap.", "v0 cos θ"),
        essay("Jelaskan mengapa kecepatan horizontal pada gerak parabola tetap.", "x = v0 t"),
    ):
        assert "esai memuat rumus atau simbol" in rules.rejections(item, QuestionType.ESSAY, 5)


def test_calculations_must_use_new_numbers():
    source = "Contoh: v0 = 20 m/s, θ = 30°, g = 10 m/s2. Waktu ke puncak t = 1 s dan tinggi maksimum 5 m."
    assert rules.copied_numbers("Bola dilempar dengan v0 = 20 m/s dan θ = 30°. Berapa waktunya?", source)
    assert not rules.copied_numbers("Bola dilempar dengan v0 = 25 m/s dan g = 10 m/s^2. Berapa waktunya?", source)
    assert not rules.copied_numbers("Pada sudut 30° berapa jangkauannya?", source)
    assert not rules.copied_numbers("Jika v0 = 20 m/s dan g = 10 m/s^2, berapa x^2?", "v0 = 20 m/s")
