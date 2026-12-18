import io
from pathlib import Path

from PIL import Image
from pydantic import BaseModel
from pypdf import PdfReader, PdfWriter

from app import llm
from app.materials.extract import FIGURE_IMAGES, preprocess
from app.materials.segment import SegmentationError, align_segments

FIGURE_PREFIX = "[Deskripsi gambar]"

FIGURE_MAX_PAGES_PER_CALL = 5
FIGURE_CONTEXT_CHARS = 1500


class Figure(BaseModel):
    index: int
    has_figure: bool
    content: str
    steps: list[str]
    meaning: str


class FigureList(BaseModel):
    figures: list[Figure]


def prompt_figures(n, images=False):
    rules = [
        "1. Hanya gambar yang membawa informasi materi yang dideskripsikan: diagram, grafik, tabel, kode program beserta hasilnya, dan ilustrasi konsep. Logo, ikon, lencana, maskot, foto atau ilustrasi dekoratif, gambar sampul atau pembatas bab, header, dan footer tidak dideskripsikan. Bila halaman hanya berisi gambar seperti itu, isi has_figure dengan false dan biarkan field lain kosong. Bila halaman berisi keduanya, deskripsikan yang bermakna saja dan jangan menyebut yang dekoratif.",
        "2. Tulis intinya saja, yaitu informasi yang dapat dijadikan bahan soal ujian: fakta, angka, label, komponen dan hubungannya, urutan, perbandingan, dan hasil. Jangan mendeskripsikan tampilan (warna, bentuk, ukuran, posisi, bingkai, latar, panah penghubung) kecuali tampilan itu sendiri membawa makna, misalnya warna atau bentuk yang menandai anggota kelompok, atau posisi titik pada grafik.",
        "3. Deskripsikan setiap halaman secara mandiri, seolah-olah pembaca hanya menerima deskripsi halaman itu saja. Jangan merujuk halaman lain (misalnya \"sama seperti sebelumnya\"); bila informasi yang sama muncul lagi, tuliskan ulang intinya.",
        "4. content: informasi inti gambar dalam kalimat ringkas. Untuk diagram atau grafik: komponen atau data penting beserta nilainya. Untuk kode program beserta hasilnya: apa yang dilakukan kode (konstruksi, variabel, atau fungsi yang dipakai) dan keluaran yang dihasilkan, tanpa mendeskripsikan tampilan editor atau browser.",
        "5. Tabel berbentuk gambar: tulis judul tabel, header, dan semua baris di content, sel dipisah \" | \". Untuk tabel, seluruh isi adalah informasi inti.",
        "6. steps: bila gambar menunjukkan alur, proses, atau beberapa tahap, tulis setiap tahap secara berurutan, satu item per tahap, berisi apa yang terjadi (bukan tampilannya). Kosongkan bila tidak ada tahapan.",
        "7. meaning: satu kalimat tentang konsep yang ditunjukkan gambar dalam kaitannya dengan judul dan teks halaman. Bila judul menyebut kelemahan, kesalahan, atau perbandingan, jelaskan bagian gambar yang memperlihatkannya.",
        "8. Jangan menyalin teks biasa yang sudah terbaca di halaman kecuali diperlukan untuk menjelaskan gambar.",
        "9. Tulis hanya yang terlihat atau dapat disimpulkan langsung dari gambar dan teks halaman; jangan menambahkan pengetahuan dari luar. Bila ada bagian yang tidak terbaca jelas, katakan demikian, jangan menebak.",
        "10. Gunakan bahasa yang sama dengan teks di halaman tersebut.",
        f"11. index adalah nomor BAGIAN (1 sampai {n}). Kembalikan tepat satu item untuk setiap index." if images else
        f"11. index adalah urutan halaman di dalam lampiran (1 sampai {n}), bukan nomor yang tercetak di halaman. Kembalikan tepat satu item untuk setiap index.",
    ]
    attachment = [
        f"Lampiran berisi {n} bagian materi. Setiap bagian diawali penanda \"BAGIAN k\" dan teks di sekitar gambar (judul dan isi slide, atau paragraf di dekat gambar), lalu diikuti gambar-gambar bagian itu.",
        "Dalam aturan di bawah, \"halaman\" berarti satu bagian. Bila satu bagian berisi lebih dari satu gambar, deskripsikan semua gambar yang bermakna dalam satu item.",
    ] if images else [f"Lampiran PDF berisi {n} halaman materi."]
    return "\n".join([
        "Anda membantu menyusun bank soal dari materi kuliah. Deskripsi yang Anda tulis akan dipotong per halaman dan dipakai sebagai konteks pembuatan soal, terpisah dari halaman lain.",
        *attachment,
        "",
        "Tugas: untuk setiap halaman lampiran, tuliskan inti informasi dari gambar yang bermakna di halaman itu.",
        "Aturan:", *rules, "",
        'Kembalikan JSON: {"figures": [{"index": 1, "has_figure": true, "content": "...", "steps": ["..."], "meaning": "..."}]}',
    ])


def figure_text(figure):
    parts = [figure.content.strip()]
    parts += [f"({k}) {step.strip()}" for k, step in enumerate(figure.steps, 1) if step.strip()]
    parts.append(figure.meaning.strip())
    return " ".join(" ".join(p.split()) for p in parts if p)


def figure_candidates(raw, clean, removed):
    excluded = {r["page"] for r in removed if r["reason"] in ("sampul", "overview") or r["reason"].startswith("dikecualikan")}
    if raw["format"] == "docx":
        return sorted(r["figure_ref"] for r in removed if r["reason"] == "gambar")
    kept = {e["page"] for e in clean["elements"]}
    pages = set(raw["figure_pages"]) | (set(clean["low_text_pages"]) if raw["format"] == "pdf" else set())
    return sorted(p for p in pages if p not in excluded or p in kept)

GEMINI_IMAGE_TYPES = {"image/png", "image/jpeg", "image/webp", "image/heic", "image/heif"}


def gemini_image(blob, mime):
    if mime in GEMINI_IMAGE_TYPES:
        return blob, mime
    try:
        with Image.open(io.BytesIO(blob)) as image:
            buffer = io.BytesIO()
            image.convert("RGBA" if "A" in image.mode or image.mode == "P" else "RGB").save(buffer, "PNG")
            return buffer.getvalue(), "image/png"
    except Exception:
        return None


def figure_context(raw, unit):
    elements = raw["elements"]
    if raw["format"] == "pptx":
        texts = [e["text"] for e in elements if e["page"] == unit and e["text"]]
    else:
        position = next(k for k, e in enumerate(elements) if e.get("figure_ref") == unit)
        title = next((e["text"] for e in reversed(elements[:position]) if e["type"] == "title"), None)
        before = [e["text"] for e in elements[:position] if e["text"] and e["type"] == "text"][-2:]
        after = [e["text"] for e in elements[position + 1:] if e["text"]][:1]
        texts = ([title] if title else []) + before + after
    return "\n".join(texts)[:FIGURE_CONTEXT_CHARS]


def figure_batches(path, raw, units, stats):
    size = FIGURE_MAX_PAGES_PER_CALL
    batches = [units[start:start + size] for start in range(0, len(units), size)]
    if raw["format"] == "pdf":
        reader = PdfReader(str(path))
        for batch in batches:
            writer = PdfWriter()
            for page in batch:
                writer.add_page(reader.pages[page - 1])
            buffer = io.BytesIO()
            writer.write(buffer)
            yield batch, [(buffer.getvalue(), "application/pdf")], prompt_figures(len(batch))
        return
    images = FIGURE_IMAGES[raw["format"]](path)
    for batch in batches:
        parts = []
        for k, unit in enumerate(batch, 1):
            parts.append(f"BAGIAN {k}\nTeks di sekitar gambar:\n{figure_context(raw, unit)}")
            for blob, mime in images.get(unit, []):
                image = gemini_image(blob, mime)
                if image is None:
                    stats["unsupported_images"] += 1
                else:
                    parts.append(image)
        yield batch, parts, prompt_figures(len(batch), images=True)


def describe_figures(path, raw, units):
    stats = {"llm_calls": 0, "unsupported_images": 0}
    descriptions = {}
    for batch, parts, prompt in figure_batches(Path(path), raw, units, stats):
        figures = llm.generate_json(prompt, FigureList, parts=parts).figures
        stats["llm_calls"] += 1
        for figure in figures:
            text = figure_text(figure) if figure.has_figure else ""
            if 1 <= figure.index <= len(batch) and text:
                descriptions[batch[figure.index - 1]] = text
    return descriptions, stats


def with_figures(raw, descriptions):
    base = [{k: v for k, v in e.items() if k != "i"} for e in raw["elements"]]
    if raw["format"] == "docx":
        merged = [dict(e, text=f"{FIGURE_PREFIX} {descriptions[e['figure_ref']]}", figure=True)
                  if e.get("figure_ref") in descriptions else e for e in base]
        return dict(raw, elements=[{"i": i, **e} for i, e in enumerate(merged)])
    added = [{"type": "text", "text": f"{FIGURE_PREFIX} {text}", "page": page, "top": 0.5, "bottom": 0.5, "figure": True}
             for page, text in descriptions.items()]
    merged = sorted(base + added, key=lambda e: (e["page"] or 0, bool(e.get("figure"))))
    return dict(raw, elements=[{"i": i, **e} for i, e in enumerate(merged)])


def add_figures(path, raw, clean, removed, segments):
    elements, warnings = clean["elements"], []
    info = {"candidates": [], "described": [], "llm_calls": 0}
    if raw["format"] != "txt":
        info["candidates"] = figure_candidates(raw, clean, removed)
    if info["candidates"]:
        try:
            descriptions, stats = describe_figures(path, raw, info["candidates"])
            info.update(described=sorted(descriptions), llm_calls=stats["llm_calls"])
            if descriptions:
                described, _ = preprocess(with_figures(raw, descriptions))
                segments = align_segments(segments, elements, described["elements"])
                elements = described["elements"]
        except (llm.LLMError, SegmentationError) as exc:
            warnings.append(f"deskripsi gambar dilewati: {exc}")
    return elements, segments, info, warnings
