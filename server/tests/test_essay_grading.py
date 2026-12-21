from decimal import Decimal

import pytest

from app.exams import essay, grading, typos
from app.exams.models import AnswerStatus, ExamAnswer
from app.llm import LLMError
from test_exam_attempts import course, headers, klass, lecturer, save, start, student, student_headers, window
from test_questions import PAYLOADS, create

KEYWORDS = [
    {"keyword": "dependensi transitif", "synonyms": ["transitive dependency"]},
    {"keyword": "3NF", "synonyms": ["bentuk normal ketiga"]},
    {"keyword": "2NF", "synonyms": ["bentuk normal kedua"]},
]


@pytest.mark.parametrize(
    "target, allowed",
    [("ab", 0), ("12,5", 0), ("IPv4", 0), ("nol", 0), ("DBMS", 0), ("index", 1), ("drop table", 2),
     ("normalisasi", 2), ("database management system", 3)],
)
def test_allowed_typos(target, allowed):
    assert typos.allowed_typos(target) == allowed


@pytest.mark.parametrize(
    "given, expected",
    [("drop tabel", 1), ("dorp tabel", 2), ("drop tbl", 2), ("drp tbl", None), ("drop", None), ("dbmz", None),
     ("dbm", None), ("dbmss", None), ("table drop", 1), ("tabel drop", 2)],
)
def test_typo_count(given, expected):
    assert typos.typo_count(given, ["drop table", "dbms"]) == expected


def test_short_words_must_match_and_word_order_counts_as_a_mistake():
    assert typos.typo_count("enol", ["0", "nol"]) is None
    assert typos.typo_count("wan", ["lan"]) is None
    assert typos.typo_count("tinggi sama", ["sama tinggi"]) == 1
    assert typos.typo_count("tinggi same", ["sama tinggi"]) == 2


def test_keyword_score_uses_synonyms_and_whole_words():
    answer = "3NF menghilangkan Transitive-Dependency; bentuk normal kedua tidak."
    assert essay.matched_keywords(answer, KEYWORDS) == ["dependensi transitif", "3NF", "2NF"]
    assert essay.matched_keywords("23NF", KEYWORDS) == []
    assert essay.keyword_score("Pada 3NF tidak ada dependensi transitif.", KEYWORDS) == Decimal("3.33")
    assert essay.keyword_score("jawaban", None) is None
    keywords = [{"keyword": "tidak memengaruhi", "synonyms": []}, {"keyword": "gerak horizontal", "synonyms": []}]
    answer = "Lemparan mendatar tidak mempengaruhi gerak vertikalnya."
    assert essay.matched_keywords(answer, keywords) == ["tidak memengaruhi"]


def exam_with(client, course, headers, klass, short=None, essay_payload=None):
    questions = [
        create(client, course, headers, short or {**PAYLOADS["short_answer"], "accepted_answers": ["drop table nama_tabel"]}),
        create(client, course, headers, essay_payload or {**PAYLOADS["essay"], "keywords": KEYWORDS}),
    ]
    question_set = client.post(
        f"/api/v1/courses/{course.id}/question-sets", json={"title": "Paket"}, headers=headers
    ).json()
    items = [{"question_id": q["id"], "points": points} for q, points in zip(questions, (20, 60))]
    client.put(f"/api/v1/question-sets/{question_set['id']}/items", json={"items": items}, headers=headers)
    exam = client.post(
        f"/api/v1/courses/{course.id}/exams",
        json={
            "title": "Kuis",
            "exam_type": "quiz",
            "academic_year": 2026,
            "term": "odd",
            "nature": "closed",
            "duration_minutes": 60,
            "class_ids": [str(klass.id)],
            "question_set_id": question_set["id"],
            **window(),
        },
        headers=headers,
    ).json()
    return client.post(f"/api/v1/exams/{exam['id']}/publish", json={"show_answer_key": False}, headers=headers).json()


def submit(client, exam, student_headers, short_text, essay_text):
    attempt = start(client, exam, student_headers)
    short_q, essay_q = attempt["questions"]
    save(client, attempt, short_q, student_headers, answer_text=short_text)
    save(client, attempt, essay_q, student_headers, answer_text=essay_text)
    assert client.post(f"/api/v1/student/attempts/{attempt['id']}/submit", headers=student_headers).status_code == 204
    return attempt


def review(client, exam, attempt, headers):
    return client.get(f"/api/v1/exams/{exam['id']}/attempts/{attempt['id']}", headers=headers).json()


def test_exam_copies_keywords(client, course, headers, klass):
    exam = exam_with(client, course, headers, klass)
    assert exam["questions"][1]["keywords"] == KEYWORDS
    assert exam["questions"][0]["keywords"] == []


@pytest.mark.parametrize(
    "short_text, method, score",
    [("drop table", "exact", "20.00"), ("Drop Tabel", "approximate", "15.00"), ("dorp tabel", "approximate", "10.00"),
     ("drop table nama_tabl", "approximate", "15.00"), ("truncate", "exact", "0.00")],
)
def test_short_answer_typos_reduce_score(client, course, headers, klass, student_headers, short_text, method, score):
    exam = exam_with(client, course, headers, klass)
    attempt = submit(client, exam, student_headers, short_text, "3NF menghapus dependensi transitif")
    answer = review(client, exam, attempt, headers)["answers"][0]
    assert (answer["status"], answer["method"], answer["score"]) == ("auto_graded", method, score)


@pytest.mark.parametrize(
    "short_text, method, score",
    [("24 m", "exact", "20.00"), ("24M", "exact", "20.00"), ("24 meter", "alternative", "20.00"),
     ("24", "exact", "0.00"), ("24 s", "exact", "0.00"), ("24,5 m", "exact", "0.00")],
)
def test_numeric_answers_need_their_unit(client, course, headers, klass, student_headers, short_text, method, score):
    short = {**PAYLOADS["short_answer"], "answer_key": "24 m", "accepted_answers": ["24 meter"]}
    exam = exam_with(client, course, headers, klass, short=short)
    attempt = submit(client, exam, student_headers, short_text, "3NF")
    answer = review(client, exam, attempt, headers)["answers"][0]
    assert (answer["method"], answer["score"]) == (method, score)


def test_decimal_comma_and_point_are_equal():
    assert grading.short_answer_form("2,5 m/s") == grading.short_answer_form("2.5m/s") == "2.5m/s"


def test_abbreviation_needs_exact_match(client, course, headers, klass, student_headers):
    short = {**PAYLOADS["short_answer"], "answer_key": "DBMS", "accepted_answers": ["Database Management System"]}
    exam = exam_with(client, course, headers, klass, short=short)
    attempt = submit(client, exam, student_headers, "database managemen sistem", "3NF")
    answer = review(client, exam, attempt, headers)["answers"][0]
    assert (answer["method"], answer["score"]) == ("approximate", "10.00")
    other = exam_with(client, course, headers, klass, short=short)
    attempt = submit(client, other, student_headers, "DBMZ", "3NF")
    assert review(client, other, attempt, headers)["answers"][0]["score"] == "0.00"


def test_essay_is_graded_with_keywords_and_llm(client, course, headers, klass, student_headers, llm_stub):
    exam = exam_with(client, course, headers, klass)
    attempt = submit(client, exam, student_headers, "drop table", "Pada 3NF tidak ada dependensi transitif.")
    answer = review(client, exam, attempt, headers)["answers"][1]
    assert answer["status"] == "needs_review" and answer["score"] is None
    assert answer["ai"] == {
        "suggested_score": "45.59",
        "llm_score": 4,
        "keyword_score": "3.33",
        "matched_keywords": ["dependensi transitif", "3NF"],
        "reason": "Konsep utama benar, contoh kurang.",
        "error_message": None,
    }
    prompt = next(prompt for name, prompt in llm_stub.calls if name == "EssayGrade")
    assert "Ditemukan dalam jawaban: dependensi transitif, 3NF" in prompt and "Tidak ditemukan: 2NF" in prompt
    assert "Pada 3NF tidak ada dependensi transitif." in prompt and "Bandingkan normalisasi 2NF dan 3NF." in prompt
    assert "Knowledge Discovery in Databases" in prompt
    row = client.get(f"/api/v1/student/exams/{exam['id']}/result", headers=student_headers)
    assert row.status_code == 409

    accepted = client.post(f"/api/v1/exams/{exam['id']}/attempts/{attempt['id']}/accept-ai", headers=headers).json()
    essay_answer = accepted["answers"][1]
    assert (essay_answer["status"], essay_answer["method"], essay_answer["score"]) == ("reviewed", "ai", "45.59")
    assert accepted["score"] == "65.59"
    result = client.get(f"/api/v1/student/exams/{exam['id']}/result", headers=student_headers).json()
    assert result["score"] == "65.59"


def test_essay_without_keyword_match_still_uses_llm(client, course, headers, klass, student_headers, llm_stub):
    exam = exam_with(client, course, headers, klass)
    attempt = submit(client, exam, student_headers, "drop table", "Normalisasi membuat tabel rapi.")
    ai = review(client, exam, attempt, headers)["answers"][1]["ai"]
    assert (ai["llm_score"], ai["keyword_score"], ai["suggested_score"]) == (4, "0.00", "33.60")
    assert [name for name, _ in llm_stub.calls if name == "EssayGrade"]


def test_essay_without_keywords_uses_llm_only(client, course, headers, klass, student_headers):
    exam = exam_with(client, course, headers, klass, essay_payload=PAYLOADS["essay"])
    attempt = submit(client, exam, student_headers, "drop table", "Jawaban apa saja")
    ai = review(client, exam, attempt, headers)["answers"][1]["ai"]
    assert (ai["llm_score"], ai["keyword_score"], ai["suggested_score"]) == (4, None, "48.00")


def test_failed_ai_grading_can_be_retried(client, course, headers, klass, student_headers, llm_stub):
    llm_stub.essay_grades = [LLMError("generate_json: 503")]
    exam = exam_with(client, course, headers, klass)
    attempt = submit(client, exam, student_headers, "drop table", "3NF menghapus dependensi transitif")
    answer = review(client, exam, attempt, headers)["answers"][1]
    assert answer["status"] == "failed" and answer["ai"]["error_message"] == essay.LLM_FAILED
    participant = client.get(f"/api/v1/exams/{exam['id']}/participants", headers=headers).json()[0]
    assert participant["pending_review"] == 1
    assert client.get(f"/api/v1/student/exams/{exam['id']}/result", headers=student_headers).status_code == 409

    llm_stub.essay_grades = [{"score": 9, "reason": "x"}]
    retried = client.post(f"/api/v1/exams/{exam['id']}/attempts/{attempt['id']}/ai-grading", headers=headers)
    assert retried.status_code == 200
    assert review(client, exam, attempt, headers)["answers"][1]["status"] == "failed"

    llm_stub.essay_grades = [{"score": 5, "reason": "Lengkap."}]
    client.post(f"/api/v1/exams/{exam['id']}/attempts/{attempt['id']}/ai-grading", headers=headers)
    answer = review(client, exam, attempt, headers)["answers"][1]
    assert answer["status"] == "needs_review" and answer["ai"]["llm_score"] == 5
    assert answer["ai"]["error_message"] is None

    graded = client.put(
        f"/api/v1/exams/{exam['id']}/attempts/{attempt['id']}/answers/{answer['id']}",
        json={"score": 50, "feedback": "Baik"},
        headers=headers,
    ).json()
    assert graded["answers"][1]["method"] == "manual"
    assert client.get(f"/api/v1/student/exams/{exam['id']}/result", headers=student_headers).json()["score"] == "70.00"


def test_manual_grade_is_not_overwritten_by_late_ai(db, client, course, headers, klass, student_headers):
    exam = exam_with(client, course, headers, klass)
    attempt = submit(client, exam, student_headers, "drop table", "3NF menghapus dependensi transitif")
    answer = review(client, exam, attempt, headers)["answers"][1]
    client.put(
        f"/api/v1/exams/{exam['id']}/attempts/{attempt['id']}/answers/{answer['id']}",
        json={"score": 30},
        headers=headers,
    )
    row = db.get(ExamAnswer, answer["id"])
    row.ai_score = None
    db.flush()
    essay.grade_attempt(attempt["id"])
    db.expire_all()
    row = db.get(ExamAnswer, answer["id"])
    assert (row.status, row.score, row.ai_score) == (AnswerStatus.REVIEWED, Decimal("30.00"), None)


def test_interrupted_ai_grading_fails_on_startup(db, client, course, headers, klass, student_headers):
    exam = exam_with(client, course, headers, klass)
    attempt = submit(client, exam, student_headers, "drop table", "3NF menghapus dependensi transitif")
    answer = review(client, exam, attempt, headers)["answers"][1]
    row = db.get(ExamAnswer, answer["id"])
    row.ai_score = None
    db.flush()
    essay.fail_interrupted()
    db.expire_all()
    row = db.get(ExamAnswer, answer["id"])
    assert (row.status, row.error_message) == (AnswerStatus.FAILED, essay.INTERRUPTED)


def test_keywords_are_validated(client, course, headers):
    url = f"/api/v1/courses/{course.id}/questions"
    assert client.post(url, json={**PAYLOADS["short_answer"], "keywords": KEYWORDS}, headers=headers).status_code == 422
    for keywords in (
        [{"keyword": " ", "synonyms": []}],
        [{"keyword": "3NF", "synonyms": ["3nf"]}],
        [{"keyword": "3NF", "synonyms": []}, {"keyword": "3nf", "synonyms": []}],
    ):
        assert client.post(url, json={**PAYLOADS["essay"], "keywords": keywords}, headers=headers).status_code == 422
    created = client.post(
        url, json={**PAYLOADS["essay"], "keywords": [{"keyword": " 3NF ", "synonyms": [" third normal form "]}]},
        headers=headers,
    ).json()
    assert created["keywords"] == [{"keyword": "3NF", "synonyms": ["third normal form"]}]
