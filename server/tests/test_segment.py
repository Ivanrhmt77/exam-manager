import pytest

from app import llm
from app.materials import segment as seg


def el(i, kind, text, page=None):
    return {"i": i, "type": kind, "text": text, "page": page}


def clean_of(elements, overview=None):
    return {"layout": "document", "n_pages": None, "overview": overview, "low_text_pages": [], "elements": elements}


def plain_elements(n):
    return [el(i, "title" if i % 3 == 0 else "text", f"Bagian materi {i}", i // 3 + 1) for i in range(n)]


@pytest.fixture
def fake_llm(monkeypatch):
    calls = []
    answers = []

    def generate_json(prompt, schema, *, parts=None, temperature=0.0, check=None):
        calls.append(prompt)
        answer = answers.pop(0)
        if isinstance(answer, Exception):
            raise answer
        result = schema.model_validate({"topics": answer})
        if check:
            try:
                check(result)
            except ValueError as exc:
                raise llm.LLMInvalidOutput(str(exc)) from exc
        return result

    monkeypatch.setattr(llm, "generate_json", generate_json)
    return calls, answers


def topic(name, start, end):
    return {"name": name, "description": f"Tentang {name}.", "start": start, "end": end}


def manual(name, start, end, found=True, evidence=None):
    quote = f"Bagian materi {start}" if evidence is None else evidence
    return dict(topic(name, start, end), found=found, evidence=quote if found else "")


def test_numbering_mode_without_llm(fake_llm):
    calls, _ = fake_llm
    elements = [
        el(0, "title", "1. Pendahuluan"), el(1, "text", "isi"),
        el(2, "title", "1.1 Latar"), el(3, "text", "isi"),
        el(4, "title", "2. Model Data"), el(5, "text", "isi"),
        el(6, "title", "3. Normalisasi"), el(7, "text", "isi"),
    ]
    result = seg.segment(clean_of(elements))
    assert result["mode"] == "numbering"
    assert [(s["topic_name"], s["start_element_index"], s["end_element_index"]) for s in result["segments"]] == [
        ("Pendahuluan", 0, 3), ("Model Data", 4, 5), ("Normalisasi", 6, 7)]
    assert calls == []


def test_detect_structure_ratio():
    elements = [el(0, "title", "1. A"), el(1, "title", "Tanpa nomor"), el(2, "title", "2. B"), el(3, "title", "3. C")]
    structure = seg.detect_structure(clean_of(elements))
    assert structure["numbering_ratio"] == 0.75
    assert structure["numbering_ok"] is True
    assert structure["numbering_levels"] == {1: 3}


def test_repair_fixes_overlap_gap_and_bounds():
    ranges = [topic("B", 4, 7), topic("A", -2, 5), topic("C", 9, 30)]
    fixed, repairs = seg.repair(ranges, 12)
    assert [(r["name"], r["start"], r["end"]) for r in fixed] == [("A", 0, 5), ("B", 6, 8), ("C", 9, 11)]
    assert repairs > 0


def test_overview_mode_uses_list(fake_llm):
    calls, answers = fake_llm
    answers.append([topic("Pengertian", 0, 4), topic("Model", 5, 9)])
    overview = {"page": 2, "title": "Outline", "items": ["Pengertian", "Model"]}
    result = seg.segment(clean_of(plain_elements(10), overview))
    assert result["mode"] == "overview"
    assert result["notes"] == ["numbering: dilewati"]
    assert "1. Pengertian\n2. Model" in calls[0]
    assert [s["topic_name"] for s in result["segments"]] == ["Pengertian", "Model"]
    assert result["segments"][1]["start_page"] == 2


def test_overview_failure_falls_back_to_full_llm(fake_llm):
    calls, answers = fake_llm
    answers += [llm.LLMInvalidOutput("rusak"), [topic("Satu", 0, 9)]]
    result = seg.segment(clean_of(plain_elements(10), {"page": 1, "title": "Agenda", "items": ["X", "Y"]}))
    assert result["mode"] == "full_llm"
    assert result["notes"][1].startswith("overview: rusak")
    assert "Tugas: bagi elemen [0] sampai [9] menjadi topik pembelajaran." in calls[1]


def test_all_modes_fail(fake_llm):
    _, answers = fake_llm
    answers.append(llm.LLMError("503"))
    with pytest.raises(seg.SegmentationError, match="semua metode"):
        seg.segment(clean_of(plain_elements(6)))


def test_empty_topics_rejected_by_check(fake_llm):
    _, answers = fake_llm
    answers.append([])
    with pytest.raises(seg.SegmentationError):
        seg.segment(clean_of(plain_elements(6)))


def test_long_document_uses_windows_and_joins_same_topic(fake_llm):
    calls, answers = fake_llm
    answers += [[topic("Awal", 0, 149), topic("Lanjut", 150, 299)], [topic("lanjut", 300, 330), topic("Akhir", 331, 349)]]
    result = seg.segment(clean_of(plain_elements(350)))
    assert len(calls) == 2
    assert "Tugas: bagi elemen [300] sampai [349]" in calls[1]
    assert [(s["topic_name"], s["start_element_index"], s["end_element_index"]) for s in result["segments"]] == [
        ("Awal", 0, 149), ("Lanjut", 150, 330), ("Akhir", 331, 349)]


def test_llm_ranges_clamped_to_window(fake_llm):
    _, answers = fake_llm
    answers.append([topic("A", 0, 3), topic("B", 4, 99)])
    result = seg.segment(clean_of(plain_elements(8)))
    assert result["segments"][-1]["end_element_index"] == 7


def test_manual_mode_keeps_list_names(fake_llm):
    calls, answers = fake_llm
    answers.append([manual("normalisasi", 0, 3), manual("Topik Karangan", 4, 5), manual("Model Relasional", 6, 9)])
    result = seg.segment(clean_of(plain_elements(10)), ["Model Relasional", "Normalisasi", "SQL Lanjut"])
    assert result["mode"] == "manual"
    assert "Dosen menetapkan daftar topik berikut untuk materi ini:\n1. Model Relasional\n2. Normalisasi\n3. SQL Lanjut" in calls[0]
    assert [(s["topic_name"], s["start_element_index"], s["end_element_index"]) for s in result["segments"]] == [
        ("Normalisasi", 0, 5), ("Model Relasional", 6, 9)]
    assert result["skipped"] == ["SQL Lanjut"]


def test_manual_mode_drops_names_without_evidence(fake_llm):
    _, answers = fake_llm
    answers.append([
        manual("Pendahuluan", 0, 2),
        manual("iehvjofiahifohea", 3, 5, found=False),
        manual("Resep Rendang", 6, 7, evidence="rendang dimasak dengan santan"),
        manual("Penutup Materi", 8, 9, evidence="Bagian materi 2"),
        manual("Model Data", 10, 11, evidence="  “bagian   MATERI 11…” "),
    ])
    names = ["Pendahuluan", "iehvjofiahifohea", "Resep Rendang", "Penutup Materi", "Model Data"]
    result = seg.segment(clean_of(plain_elements(12)), names)
    assert [(s["topic_name"], s["start_element_index"], s["end_element_index"]) for s in result["segments"]] == [
        ("Pendahuluan", 0, 9), ("Model Data", 10, 11)]
    assert result["skipped"] == ["iehvjofiahifohea", "Resep Rendang", "Penutup Materi"]


def test_manual_mode_skips_numbering(fake_llm):
    calls, answers = fake_llm
    answers.append([manual("Semua", 0, 3, evidence="2. B 3. C isi")])
    elements = [el(0, "title", "1. A"), el(1, "title", "2. B"), el(2, "title", "3. C"), el(3, "text", "isi")]
    assert seg.segment(clean_of(elements), ["Semua"])["mode"] == "manual"
    assert len(calls) == 1


def test_manual_mode_failure(fake_llm):
    _, answers = fake_llm
    answers.append([manual("Topik Dosen", -1, -1, found=False)])
    with pytest.raises(seg.SegmentationError, match="manual"):
        seg.segment(clean_of(plain_elements(4)), ["Topik Dosen"])


def test_prompt_lines_truncate_text_and_hide_figures():
    elements = [el(0, "title", "Judul", 1), el(1, "text", "x" * 200, 1), el(2, "text", "[Deskripsi gambar] panjang sekali", 2)]
    lines = seg.element_lines(elements, 0, 2).split("\n")
    assert lines[0] == "[0] h1 JUDUL: Judul"
    assert lines[1] == "[1] h1 teks: " + "x" * 160 + "…"
    assert lines[2] == "[2] h2 teks: [gambar]"


def test_align_segments_to_figure_variant():
    source = [el(0, "title", "A", 1), el(1, "text", "isi a", 1), el(2, "title", "B", 2), el(3, "text", "isi b", 2)]
    target = source[:2] + [el(2, "text", "[Deskripsi gambar] g", 1)] + [dict(e, i=e["i"] + 1) for e in source[2:]]
    segments = seg.make_segments(source, [topic("A", 0, 1), topic("B", 2, 3)])
    aligned = seg.align_segments(segments, source, target)
    assert [(s["start_element_index"], s["end_element_index"]) for s in aligned] == [(0, 2), (3, 4)]


def test_manual_evidence_tolerates_small_quote_changes():
    elements = [el(0, "title", "Pengkodean Karakter"), el(1, "text", 'Karakter "dikodekan" (atau "diwakili") menggunakan skema pengkodean.')]
    item = {"start": 0, "end": 1}
    check = lambda evidence: seg.evidence_found(elements, seg.ManualTopic(**manual("x", 0, 1, evidence=evidence)), item)
    assert check("Karakter dikodekan menggunakan skema pengkodean")
    assert not check("Karakter disimpan dalam tabel relasional")
    assert check("skema pengkodean")
    assert not check("pengkodean")
