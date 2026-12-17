import pytest

from app import llm
from app.materials import cli, figures
from app.materials.extract import extract, preprocess
from app.materials.figures import Figure, FigureList
from app.materials.segment import Topic, TopicList
from material_docs import make_docx, make_pdf, make_pptx


@pytest.fixture
def fake_llm(monkeypatch):
    calls = []

    def generate_json(prompt, schema, *, parts=None, temperature=0.0, check=None):
        calls.append({"prompt": prompt, "schema": schema, "parts": parts or []})
        if schema is FigureList:
            count = int(prompt.split("berisi ")[1].split(" ")[0])
            return FigureList(figures=[
                Figure(index=k, has_figure=k == 1, content=f"Isi gambar {k}.", steps=["Langkah satu", " "], meaning="Makna gambar.")
                for k in range(1, count + 1)])
        return TopicList(topics=[Topic(name="Topologi", description="Topologi jaringan.", start=0, end=99)])

    monkeypatch.setattr(llm, "generate_json", generate_json)
    return calls


def test_figure_text_joins_content_steps_and_meaning():
    figure = Figure(index=1, has_figure=True, content=" Diagram  A ", steps=["Masuk", "", "Keluar"], meaning="Makna.")
    assert figures.figure_text(figure) == "Diagram A (1) Masuk (3) Keluar Makna."


def test_prompt_versions_and_rules():
    pdf_prompt = figures.prompt_figures(3)
    assert "Lampiran PDF berisi 3 halaman materi." in pdf_prompt
    assert "11. index adalah urutan halaman di dalam lampiran (1 sampai 3)" in pdf_prompt
    assert "Lampiran berisi 2 bagian materi." in figures.prompt_figures(2, images=True)


def test_pptx_figures_inserted_after_page_text(tmp_path, fake_llm):
    path = make_pptx(tmp_path / "a.pptx")
    raw = extract(path)
    clean, removed = preprocess(raw)
    units = figures.figure_candidates(raw, clean, removed)
    assert units == [3]
    descriptions, stats = figures.describe_figures(path, raw, units)
    assert stats == {"llm_calls": 1, "unsupported_images": 0}
    parts = fake_llm[0]["parts"]
    assert parts[0].startswith("BAGIAN 1\nTeks di sekitar gambar:\nTopologi Star")
    assert parts[1][1] == "image/png"
    assert descriptions == {3: "Isi gambar 1. (1) Langkah satu Makna gambar."}
    variant = figures.with_figures(raw, descriptions)
    assert variant["elements"][-1] == {"i": 6, "type": "text", "text": "[Deskripsi gambar] Isi gambar 1. (1) Langkah satu Makna gambar.",
                                       "page": 3, "top": 0.5, "bottom": 0.5, "figure": True}


def test_pdf_figures_sent_as_page_batches(tmp_path, fake_llm):
    pages = [[("Halaman", 20, 760, True), (f"Isi halaman {k} yang menjelaskan materi.", 12, 700, False)] for k in range(7)]
    path = make_pdf(tmp_path / "a.pdf", pages)
    raw = extract(path)
    descriptions, stats = figures.describe_figures(path, raw, [1, 2, 3, 4, 5, 6, 7])
    assert stats["llm_calls"] == 2
    assert [len(c["parts"]) for c in fake_llm] == [1, 1]
    assert fake_llm[0]["parts"][0][1] == "application/pdf"
    assert "Lampiran PDF berisi 5 halaman" in fake_llm[0]["prompt"]
    assert "Lampiran PDF berisi 2 halaman" in fake_llm[1]["prompt"]
    assert sorted(descriptions) == [1, 6]


def test_docx_figure_replaces_reference(tmp_path, fake_llm):
    path = make_docx(tmp_path / "a.docx")
    raw = extract(path)
    clean, removed = preprocess(raw)
    units = figures.figure_candidates(raw, clean, removed)
    assert units == [1]
    descriptions, _ = figures.describe_figures(path, raw, units)
    variant = figures.with_figures(raw, descriptions)
    figure = next(e for e in variant["elements"] if e.get("figure"))
    assert figure["figure_ref"] == 1
    assert figure["text"].startswith("[Deskripsi gambar] Isi gambar 1.")
    described, _ = preprocess(variant)
    assert any(e["text"].count("[Deskripsi gambar]") == 1 for e in described["elements"])


def test_process_pipeline_with_figures(tmp_path, fake_llm):
    result = cli.process(make_pptx(tmp_path / "a.pptx"))
    seg = result["segmentation"]
    assert seg["mode"] == "full_llm"
    assert seg["figures"] == {"candidates": [3], "described": [3], "llm_calls": 1}
    assert seg["segments"][0]["end_element_index"] == len(result["clean"]["elements"]) - 1
    assert any("[Deskripsi gambar]" in c["content"] for c in result["chunks"])


def test_process_keeps_text_when_figures_fail(tmp_path, monkeypatch):
    def generate_json(prompt, schema, **kwargs):
        if schema is FigureList:
            raise llm.LLMError("generate_json: 503")
        return TopicList(topics=[Topic(name="Topologi", description="d", start=0, end=3)])

    monkeypatch.setattr(llm, "generate_json", generate_json)
    result = cli.process(make_pptx(tmp_path / "a.pptx"))
    assert result["segmentation"]["warnings"] == ["deskripsi gambar dilewati: generate_json: 503"]
    assert all("[Deskripsi gambar]" not in c["content"] for c in result["chunks"])


def test_process_without_llm_for_numbered_txt(tmp_path, monkeypatch):
    monkeypatch.setattr(llm, "generate_json", lambda *a, **k: pytest.fail("LLM tidak boleh dipanggil"))
    path = tmp_path / "a.txt"
    path.write_text("1. Pendahuluan\nIsi satu.\n\n2. Isi Utama\nIsi dua.\n\n3. Contoh\nIsi tiga.", encoding="utf-8")
    result = cli.process(path)
    assert result["segmentation"]["mode"] == "numbering"
    assert [c["segment_position"] for c in result["chunks"]] == [1, 2, 3]


def test_cli_writes_outputs(tmp_path, monkeypatch, capsys):
    path = tmp_path / "a.txt"
    path.write_text("1. Satu\nIsi.\n\n2. Dua\nIsi.\n\n3. Tiga\nIsi.", encoding="utf-8")
    cli.main([str(path), "--out", str(tmp_path / "out")])
    assert sorted(p.name for p in (tmp_path / "out").iterdir()) == ["chunks.json", "elements.json", "segments.json"]
    assert "mode: numbering | topik: 3" in capsys.readouterr().out
