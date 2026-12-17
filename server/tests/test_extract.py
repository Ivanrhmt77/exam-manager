import pytest

from app.materials.extract import ExtractionError, extract, preprocess
from material_docs import make_docx, make_pdf, make_pptx

DOC_PAGES = [
    [("Pengantar Basis Data", 24, 760, True), ("Dosen Pengampu", 12, 700, False)],
    [("1. Pendahuluan", 20, 760, True), ("Basis data adalah kumpulan data yang terstruktur.", 12, 720, False),
     ("Data disimpan dalam tabel.", 12, 705, False), ("2", 10, 30, False)],
    [("2. Model Relasional", 20, 760, True), ("Model relasional memakai tabel dengan baris dan kolom.", 12, 720, False),
     ("3", 10, 30, False)],
]


def element(i, kind, text, page, top=0.3, bottom=0.35):
    return {"i": i, "type": kind, "text": text, "page": page, "top": top, "bottom": bottom}


def raw_doc(elements, n_pages, layout="slides"):
    return {"format": "pdf", "n_pages": n_pages, "layout": layout, "figure_pages": [], "elements": elements}


def test_pdf_document_titles_and_text(tmp_path):
    raw = extract(make_pdf(tmp_path / "a.pdf", DOC_PAGES))
    assert raw["format"] == "pdf"
    assert raw["layout"] == "document"
    assert raw["n_pages"] == 3
    assert raw["body_size"] == 12.0
    titles = [e["text"] for e in raw["elements"] if e["type"] == "title"]
    assert titles == ["Pengantar Basis Data", "1. Pendahuluan", "2. Model Relasional"]
    body = next(e for e in raw["elements"] if e["text"].startswith("Basis data"))
    assert body == {**body, "type": "text", "page": 2, "text": "Basis data adalah kumpulan data yang terstruktur.\nData disimpan dalam tabel."}
    assert [e["i"] for e in raw["elements"]] == list(range(len(raw["elements"])))


def test_pdf_preprocess_drops_cover_and_page_numbers(tmp_path):
    clean, removed = preprocess(extract(make_pdf(tmp_path / "a.pdf", DOC_PAGES)))
    assert [(e["type"], e["page"]) for e in clean["elements"]] == [("title", 2), ("text", 2), ("title", 3), ("text", 3)]
    assert [r["reason"] for r in removed] == ["sampul", "sampul", "nomor_halaman", "nomor_halaman"]
    assert clean["low_text_pages"] == []


def test_pdf_landscape_is_slides(tmp_path):
    pages = [[("Judul Slide", 28, 540, True), ("Isi slide pertama yang cukup panjang.", 14, 450, False)]] * 2
    raw = extract(make_pdf(tmp_path / "s.pdf", pages, landscape=True))
    assert raw["layout"] == "slides"
    assert [e["type"] for e in raw["elements"]] == ["title", "text", "title", "text"]


def test_docx_headings_table_and_figure(tmp_path):
    raw = extract(make_docx(tmp_path / "a.docx"))
    assert raw["format"] == "docx"
    assert raw["n_pages"] is None
    assert raw["figure_pages"] == [1]
    assert [e["text"] for e in raw["elements"] if e["type"] == "title"] == ["1. Pendahuluan", "2. Model Relasional"]
    assert any(e["text"] == "Kolom | Arti\nNIM | Nomor induk" for e in raw["elements"])
    assert any(e.get("figure_ref") == 1 and e["text"] == "" for e in raw["elements"])
    clean, removed = preprocess(raw)
    assert [r["reason"] for r in removed] == ["gambar"]
    assert all("figure_ref" not in e for e in clean["elements"])


def test_pptx_titles_pages_and_figures(tmp_path):
    raw = extract(make_pptx(tmp_path / "a.pptx"))
    assert raw["layout"] == "slides"
    assert raw["n_pages"] == 3
    assert raw["figure_pages"] == [3]
    assert [(e["type"], e["page"]) for e in raw["elements"]] == [
        ("title", 1), ("text", 1), ("title", 2), ("text", 2), ("title", 3), ("text", 3)]


def test_txt_titles(tmp_path):
    path = tmp_path / "a.txt"
    path.write_text("1. PENDAHULUAN\nIsi pendahuluan.\n\nPENUTUP MATERI\n\nparagraf biasa\nbaris dua", encoding="utf-8")
    raw = extract(path)
    assert [(e["type"], e["text"]) for e in raw["elements"]] == [
        ("title", "1. PENDAHULUAN"), ("text", "Isi pendahuluan."), ("title", "PENUTUP MATERI"), ("text", "paragraf biasa\nbaris dua")]


def test_unreadable_and_unsupported(tmp_path):
    empty = tmp_path / "kosong.txt"
    empty.write_text("123\n\n---", encoding="utf-8")
    with pytest.raises(ExtractionError, match="tidak berisi teks"):
        extract(empty)
    other = tmp_path / "a.xlsx"
    other.write_bytes(b"x")
    with pytest.raises(ExtractionError, match="tidak didukung"):
        extract(other)


def test_preprocess_header_footer_links_and_exclusions():
    elements = []
    for page in range(1, 5):
        elements += [
            element(len(elements), "title", f"Topik {page}", page, 0.15, 0.2),
            element(len(elements) + 1, "text", f"Penjelasan halaman {page} yang cukup panjang untuk isi materi kuliah.\nhttps://contoh.ac.id", page),
            element(len(elements) + 2, "text", "Politeknik Contoh 2026", page, 0.95, 0.97),
        ]
    elements += [
        element(len(elements), "title", "Latihan", 5, 0.15, 0.2),
        element(len(elements) + 1, "text", "Kerjakan soal berikut dengan teliti dan lengkap.", 5),
        element(len(elements) + 2, "title", "Topik Akhir", 6, 0.15, 0.2),
        element(len(elements) + 3, "text", "Isi akhir materi yang tetap dipakai sebagai bahan.", 6),
    ]
    clean, removed = preprocess(raw_doc(elements, 6))
    reasons = [r["reason"] for r in removed]
    assert reasons.count("header_footer") == 4
    assert reasons.count("link") == 4
    assert reasons.count("dikecualikan:latihan") == 2
    texts = [e["text"] for e in clean["elements"]]
    assert "Topik Akhir" in texts
    assert not any("Latihan" in t or "Politeknik" in t or "https" in t for t in texts)


def test_preprocess_overview_items_removed_and_recorded():
    elements = [
        element(0, "title", "Outline", 2, 0.15, 0.2),
        element(1, "text", "• Pengertian Basis Data\n• Model Relasional\n• Normalisasi", 2),
        element(2, "title", "Pengertian Basis Data", 3, 0.15, 0.2),
        element(3, "text", "Basis data adalah kumpulan data terstruktur yang cukup panjang untuk materi.", 3),
    ]
    clean, removed = preprocess(raw_doc(elements, 3))
    assert clean["overview"] == {"page": 2, "title": "Outline", "items": ["Pengertian Basis Data", "Model Relasional", "Normalisasi"]}
    assert [r["reason"] for r in removed] == ["overview", "overview"]
    assert clean["elements"][0]["text"] == "Pengertian Basis Data"


def test_preprocess_merges_text_on_same_page():
    elements = [
        element(0, "title", "Judul", 1, 0.1, 0.15),
        element(1, "text", "Kalimat pertama materi.", 1),
        element(2, "text", "Kalimat kedua materi.", 1),
    ]
    clean, _ = preprocess(raw_doc(elements, 1))
    assert [e["text"] for e in clean["elements"]] == ["Judul", "Kalimat pertama materi.\nKalimat kedua materi."]
