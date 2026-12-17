import hashlib
import re
import statistics
import unicodedata
from collections import Counter, defaultdict
from pathlib import Path

from docx import Document
from docx.oxml.ns import qn
from docx.table import Table
from docx.text.paragraph import Paragraph
from pdfminer.high_level import extract_pages
from pdfminer.layout import LTChar, LTCurve, LTFigure, LTImage, LTTextContainer, LTTextLine
from pptx import Presentation
from pptx.enum.shapes import MSO_SHAPE_TYPE, PP_PLACEHOLDER

PDF_TITLE_RULE = "font"
TITLE_FONT_RATIO = 1.15
TITLE_BOLD_MAX_CHARS = 80
TITLE_MAX_CHARS = 150
SLIDE_TITLE_TOP_BAND = 0.25
PDF_TABLES = True
TABLE_MIN_ROWS = 2
TABLE_MIN_GAP = 0.05
TABLE_MAX_CELL_WORDS = 6
FIGURE_MIN_IMAGE_AREA = 0.05
FIGURE_MIN_CURVES = 8
HEADER_FOOTER_BAND = 0.1
HEADER_FOOTER_MIN_PAGE_RATIO = 0.5
COVER_MAX_CHARS = 300
LOW_TEXT_CHARS = 40
MERGE_TEXT_MAX_CHARS = 800
EXCLUDE_PATTERN = re.compile(
    r"^(\d{1,2}(\.\d{1,2})*\.?\s*)?(latihan|soal latihan|tugas|kuis|quiz|exercises?|kunci jawaban|jawaban|answers?|referensi|daftar pustaka|references?|bibliography|terima ?kasih|thank you|(?:ringkasan|rangkuman|kesimpulan|summary|conclusions?)(?=\s*(?:$|[-–:])))\b",
    re.I,
)
OVERVIEW_PATTERN = re.compile(
    r"^(overview|outline|agenda|daftar isi|pokok bahasan|table of contents|contents|cakupan materi)\b", re.I
)
OVERVIEW_SCAN_PAGES = 5
NUMBERED_TITLE = re.compile(r"^(BAB\s+([IVXLC]+|\d+)\b|[IVXLC]+\.\s+\S|\d{1,2}(\.\d{1,2})*\.?\s+\S)", re.I)


def has_words(text):
    return re.search(r"[^\W\d_]{2}", text) is not None


def mark_titles(lines, layout, body_size):
    if layout == "slides":
        top = [l["size"] for l in lines if l["top"] < SLIDE_TITLE_TOP_BAND and has_words(l["text"])]
        title_size = max(top) if top else None
        median = statistics.median(l["size"] for l in lines) if lines else 0
        band = SLIDE_TITLE_TOP_BAND
        if not title_size or title_size < median:
            words = [l["size"] for l in lines if has_words(l["text"])]
            title_size = max(words) if words and max(words) >= body_size * TITLE_FONT_RATIO else None
            band = 1.0
        for l in lines:
            l["title"] = bool(
                title_size
                and title_size >= median
                and l["top"] < band
                and abs(l["size"] - title_size) < 0.6
                and len(l["text"]) <= TITLE_BOLD_MAX_CHARS
                and has_words(l["text"])
            )
        return
    for l in lines:
        by_font = l["size"] >= body_size * TITLE_FONT_RATIO
        by_bold = PDF_TITLE_RULE == "font_or_bold" and l["bold"] and len(l["text"]) <= TITLE_BOLD_MAX_CHARS
        l["title"] = (by_font or by_bold) and len(l["text"]) <= TITLE_MAX_CHARS and has_words(l["text"])


def extract_pdf(path):
    pages = []
    for number, page in enumerate(extract_pages(str(path)), 1):
        lines = []
        boxes = [b for b in page if isinstance(b, LTTextContainer)]
        for box_index, box in enumerate(boxes):
            for line in box:
                if not isinstance(line, LTTextLine):
                    continue
                chars = [c for c in line if isinstance(c, LTChar) and c.get_text().strip()]
                text = line.get_text().strip()
                if chars and text:
                    lines.append({
                        "box": box_index,
                        "text": text,
                        "size": round(max(c.size for c in chars), 1),
                        "bold": sum("bold" in c.fontname.lower() for c in chars) >= 0.8 * len(chars),
                        "top": round(1 - line.y1 / page.height, 3),
                        "bottom": round(1 - line.y0 / page.height, 3),
                        "x0": round(line.x0 / page.width, 3),
                        "x1": round(line.x1 / page.width, 3),
                    })
        images, curves = figure_signals(page)
        pages.append({"page": number, "landscape": page.width > page.height, "lines": lines,
                      "images": images, "curves": curves})
    layout = "slides" if sum(p["landscape"] for p in pages) > len(pages) / 2 else "document"
    sizes = Counter()
    for p in pages:
        for line in p["lines"]:
            sizes[line["size"]] += len(line["text"])
    body_size = sizes.most_common(1)[0][0] if sizes else 0.0
    elements = []
    for p in pages:
        mark_titles(p["lines"], layout, body_size)
        table_of, tables = find_tables(p["lines"]) if PDF_TABLES else ({}, [])
        group, emitted = [], set()

        def flush():
            if group:
                is_title = group[0]["title"]
                elements.append({
                    "type": "title" if is_title else "text",
                    "text": (" " if is_title else "\n").join(l["text"] for l in group),
                    "page": p["page"],
                    "top": group[0]["top"],
                    "bottom": group[-1]["bottom"],
                    "size": max(l["size"] for l in group),
                })
                group.clear()

        for index, line in enumerate(p["lines"]):
            table = table_of.get(index)
            if table is not None:
                flush()
                if table not in emitted:
                    emitted.add(table)
                    elements.append({"type": "text", "page": p["page"], "table": True, **tables[table]})
                continue
            if group and (line["box"] != group[-1]["box"] or line["title"] != group[-1]["title"]):
                flush()
            group.append(line)
        flush()
    box_pages = Counter(box for p in pages for box in {box for box, _ in p["images"]})
    template = {box for box, n in box_pages.items() if n >= max(3, HEADER_FOOTER_MIN_PAGE_RATIO * len(pages))}
    figure_pages = [
        p["page"] for p in pages
        if sum(area for box, area in p["images"] if box not in template) >= FIGURE_MIN_IMAGE_AREA or p["curves"] >= FIGURE_MIN_CURVES
    ]
    return elements, {"n_pages": len(pages), "layout": layout, "body_size": body_size, "figure_pages": figure_pages}


def figure_signals(page):
    images, curves, stack = [], 0, list(page)
    while stack:
        item = stack.pop()
        if isinstance(item, LTFigure):
            stack.extend(item)
        top, bottom = 1 - item.y1 / page.height, 1 - item.y0 / page.height
        if bottom < HEADER_FOOTER_BAND or top > 1 - HEADER_FOOTER_BAND:
            continue
        if isinstance(item, LTImage):
            box = tuple(round(v) for v in item.bbox)
            images.append((box, item.width * item.height / (page.width * page.height)))
        elif type(item) is LTCurve:
            curves += 1
    return images, curves


def table_row_cells(row):
    cells = []
    for line in sorted(row, key=lambda l: l["x0"]):
        if cells and line["x0"] - cells[-1]["x1"] < TABLE_MIN_GAP:
            cells[-1]["text"] += " " + line["text"]
            cells[-1]["x1"] = max(cells[-1]["x1"], line["x1"])
        else:
            cells.append({"text": line["text"], "x1": line["x1"]})
    return [c["text"] for c in cells]


def find_tables(lines):
    rows = []
    for index in sorted(range(len(lines)), key=lambda k: lines[k]["top"]):
        line = lines[index]
        if line["title"] or line["top"] < HEADER_FOOTER_BAND or line["bottom"] > 1 - HEADER_FOOTER_BAND:
            continue
        center = (line["top"] + line["bottom"]) / 2
        if rows and rows[-1]["top"] <= center <= rows[-1]["bottom"]:
            rows[-1]["members"].append(index)
            rows[-1]["bottom"] = max(rows[-1]["bottom"], line["bottom"])
        else:
            rows.append({"top": line["top"], "bottom": line["bottom"], "members": [index]})
    for row in rows:
        row["cells"] = table_row_cells([lines[k] for k in row["members"]])
    runs, current = [], []
    for row in rows + [None]:
        if row is not None and len(row["cells"]) >= 2:
            current.append(row)
            continue
        cells = [c for r in current for c in r["cells"]]
        if len(current) >= TABLE_MIN_ROWS and sum(len(c.split()) for c in cells) / len(cells) <= TABLE_MAX_CELL_WORDS:
            runs.append(current)
        current = []
    table_of, tables = {}, []
    for number, run in enumerate(runs):
        members = [k for r in run for k in r["members"]]
        for k in members:
            table_of[k] = number
        tables.append({
            "text": "\n".join(" | ".join(r["cells"]) for r in run),
            "top": run[0]["top"],
            "bottom": run[-1]["bottom"],
            "size": max(lines[k]["size"] for k in members),
        })
    return table_of, tables

SKIP_PLACEHOLDERS = {PP_PLACEHOLDER.FOOTER, PP_PLACEHOLDER.SLIDE_NUMBER, PP_PLACEHOLDER.DATE}


def table_text(rows):
    return "\n".join(" | ".join(cell.text.strip() for cell in row.cells) for row in rows)


def drop_repeated(found):
    units_by_hash = defaultdict(set)
    for unit, images in found.items():
        for blob, _ in images:
            units_by_hash[hashlib.sha256(blob).hexdigest()].add(unit)
    limit = max(3, 0.5 * len(found))
    kept = {unit: [(blob, mime) for blob, mime in images if len(units_by_hash[hashlib.sha256(blob).hexdigest()]) < limit]
            for unit, images in found.items()}
    return {unit: images for unit, images in kept.items() if images}


def docx_drawings(document, child):
    for drawing in child.iter(qn("wp:inline"), qn("wp:anchor")):
        extent = drawing.find(qn("wp:extent"))
        size = int(extent.get("cx", 0)) * int(extent.get("cy", 0)) if extent is not None else 0
        for blip in drawing.iter(qn("a:blip")):
            part = document.part.related_parts.get(blip.get(qn("r:embed")))
            if part is not None and hasattr(part, "blob"):
                yield part.blob, part.content_type, size


def docx_content(path):
    document = Document(str(path))
    section = document.sections[0]
    page_area = ((section.page_width or 0) * (section.page_height or 0)) or 1
    elements, found = [], {}
    for child in document.element.body.iterchildren():
        tag = child.tag.split("}")[-1]
        if tag == "p":
            paragraph = Paragraph(child, document)
            text = paragraph.text.strip()
            style = (paragraph.style.name or "").lower() if paragraph.style is not None else ""
            if text:
                kind = "title" if style.startswith("heading") or style == "title" else "text"
                elements.append({"type": kind, "text": text, "page": None})
        elif tag == "tbl":
            elements.append({"type": "text", "text": table_text(Table(child, document).rows), "page": None})
        for blob, mime, size in docx_drawings(document, child):
            if size / page_area >= FIGURE_MIN_IMAGE_AREA:
                ref = len(found) + 1
                found[ref] = [(blob, mime)]
                elements.append({"type": "text", "text": "", "page": None, "figure_ref": ref})
    kept = drop_repeated(found)
    return [e for e in elements if "figure_ref" not in e or e["figure_ref"] in kept], kept


def extract_docx(path):
    elements, images = docx_content(path)
    return elements, {"n_pages": None, "layout": "document", "body_size": None, "figure_pages": sorted(images)}


def shape_texts(shape):
    if shape.shape_type == MSO_SHAPE_TYPE.GROUP:
        for inner in shape.shapes:
            yield from shape_texts(inner)
    elif shape.has_text_frame:
        text = "\n".join(p.text.strip() for p in shape.text_frame.paragraphs if p.text.strip())
        if text:
            yield text
    elif getattr(shape, "has_table", False):
        yield table_text(shape.table.rows)


def slide_pictures(shapes):
    for shape in shapes:
        if shape.shape_type == MSO_SHAPE_TYPE.GROUP:
            yield from slide_pictures(shape.shapes)
            continue
        try:
            image = shape.image
        except Exception:
            continue
        yield image.blob, image.content_type, (shape.width or 0) * (shape.height or 0)


def pptx_images(path):
    presentation = Presentation(str(path))
    area = (presentation.slide_width * presentation.slide_height) or 1
    found = {number: [(blob, mime) for blob, mime, size in slide_pictures(slide.shapes) if size / area >= FIGURE_MIN_IMAGE_AREA]
             for number, slide in enumerate(presentation.slides, 1)}
    return drop_repeated(found)


def extract_pptx(path):
    slides = Presentation(str(path)).slides
    elements = []
    for number, slide in enumerate(slides, 1):
        title = slide.shapes.title
        if title is not None and title.has_text_frame and title.text_frame.text.strip():
            elements.append({"type": "title", "text": " ".join(title.text_frame.text.split()), "page": number})
        for shape in slide.shapes:
            if title is not None and shape.shape_id == title.shape_id:
                continue
            if shape.is_placeholder and shape.placeholder_format.type in SKIP_PLACEHOLDERS:
                continue
            for text in shape_texts(shape):
                elements.append({"type": "text", "text": text, "page": number})
    return elements, {"n_pages": len(slides), "layout": "slides", "body_size": None, "figure_pages": sorted(pptx_images(path))}


def is_txt_title(line):
    return len(line) <= 80 and (NUMBERED_TITLE.match(line) is not None or (line.isupper() and has_words(line)))


def extract_txt(path):
    elements = []
    for block in re.split(r"\n\s*\n", path.read_text(encoding="utf-8", errors="replace")):
        lines = [l.strip() for l in block.splitlines() if l.strip()]
        if lines and is_txt_title(lines[0]):
            elements.append({"type": "title", "text": lines[0], "page": None})
            lines = lines[1:]
        if lines:
            elements.append({"type": "text", "text": "\n".join(lines), "page": None})
    return elements, {"n_pages": None, "layout": "document", "body_size": None, "figure_pages": []}

EXTRACTORS = {".pdf": extract_pdf, ".docx": extract_docx, ".pptx": extract_pptx, ".txt": extract_txt}
FIGURE_IMAGES = {"pptx": pptx_images, "docx": lambda path: docx_content(path)[1]}
CHAR_FIXES = {
    "": "•", "": "▪", "": "•", "": "•", "": "✓",
    "": "→", "": "⇒", "": "∑", "🡪": "→",
}
PAGE_NUMBER = re.compile(r"^(halaman|hal\.?|page|slide)?\d+((/|\||dari|of)\d+)?$", re.I)
LINK_ONLY = re.compile(r"^[(\[]?(https?://\S+|www\.\S+|\S+@\S+\.\S+)[)\].,]?$", re.I)
BULLET = re.compile(r"^([•▪\-*–]|o(?=\s))\s*|^\d{1,2}[.)]\s+")


def normalize(text):
    text = unicodedata.normalize("NFKC", text)
    for old, new in CHAR_FIXES.items():
        text = text.replace(old, new)
    text = re.sub(r"\(cid:\d+\)", "", text)
    lines = [re.sub(r"[ \t]+", " ", line).strip() for line in text.splitlines()]
    return "\n".join(line for line in lines if line)


def signature(text):
    return re.sub(r"\s+", " ", re.sub(r"\d+", "#", text.lower())).strip()


def in_margin(element):
    return "top" not in element or element["top"] < HEADER_FOOTER_BAND or element["bottom"] > 1 - HEADER_FOOTER_BAND


def overview_items(elements):
    items = []
    for element in elements:
        for line in element["text"].splitlines():
            line = re.sub(r"[\s.·]+\d+$", "", BULLET.sub("", line.strip())).strip()
            if 2 <= len(line) <= 120 and not re.search(r"https?://|www\.|\S@\S", line):
                items.append(line)
    return items


def merge_elements(elements, layout):
    merged = []
    for element in elements:
        last = merged[-1] if merged else None
        same_page = last is not None and last["page"] == element["page"]
        if same_page and last["type"] == element["type"] == "title" and not NUMBERED_TITLE.match(element["text"]):
            last["text"] += " " + element["text"]
        elif same_page and last["type"] == element["type"] == "text" and len(last["text"]) + len(element["text"]) < MERGE_TEXT_MAX_CHARS:
            last["text"] += "\n" + element["text"]
        else:
            merged.append({"type": element["type"], "text": element["text"], "page": element["page"]})
    return [{"i": i, **e} for i, e in enumerate(merged)]


def preprocess(raw):
    removed = []

    def drop(element, reason):
        record = {"i": element["i"], "page": element["page"], "type": element["type"], "reason": reason, "text": element["text"]}
        removed.append(dict(record, figure_ref=element["figure_ref"]) if "figure_ref" in element else record)

    n_pages = raw["n_pages"] or 0
    kept = []
    for element in raw["elements"]:
        element = dict(element, text=normalize(element["text"]))
        lines = element["text"].split("\n")
        links = [line.strip() for line in lines if LINK_ONLY.match(line.strip())]
        if links:
            for link in links:
                drop(dict(element, text=link), "link")
            element["text"] = "\n".join(line for line in lines if not LINK_ONLY.match(line.strip()))
            if not element["text"].strip():
                continue
        compact = re.sub(r"\s", "", element["text"])
        plausible_page = not compact.isdigit() or int(compact) <= max(n_pages, 1)
        if "figure_ref" in element and not compact:
            kept.append(element)
        elif not re.search(r"\w", compact):
            drop(element, "kosong")
        elif PAGE_NUMBER.match(compact) and in_margin(element) and plausible_page:
            drop(element, "nomor_halaman")
        else:
            kept.append(element)

    pages_by_signature = defaultdict(set)
    for element in kept:
        if element["page"]:
            pages_by_signature[signature(element["text"])].add(element["page"])
    repeated = {s for s, pages in pages_by_signature.items() if len(pages) >= max(3, HEADER_FOOTER_MIN_PAGE_RATIO * n_pages)}
    remaining = []
    for element in kept:
        if element["type"] == "text" and signature(element["text"]) in repeated and in_margin(element) and len(element["text"]) <= 150:
            drop(element, "header_footer")
        else:
            remaining.append(element)
    kept = remaining

    if n_pages > 1 and sum(len(e["text"]) for e in kept if e["page"] == 1) < COVER_MAX_CHARS:
        for element in [e for e in kept if e["page"] == 1]:
            drop(element, "sampul")
        kept = [e for e in kept if e["page"] != 1]

    remaining, excluding, previous = [], None, None
    for element in kept:
        continued = previous is not None and previous["type"] == "title" and previous["page"] == element["page"]
        if element["type"] == "title" and not continued:
            match = EXCLUDE_PATTERN.match(element["text"])
            excluding = match.group(3).lower() if match else None
        previous = element
        if excluding:
            drop(element, f"dikecualikan:{excluding}")
        else:
            remaining.append(element)
    kept = remaining

    overview = None
    for position, element in enumerate(kept):
        early = element["page"] is None or element["page"] <= OVERVIEW_SCAN_PAGES
        if not early or position > 40:
            break
        lines = element["text"].splitlines()
        heading = element["type"] == "title" or (len(lines) > 1 and len(lines[0]) <= 40)
        if heading and OVERVIEW_PATTERN.match(lines[0] if lines else ""):
            following = [dict(element, text="\n".join(lines[1:]))] if element["type"] == "text" else []
            for other in kept[position + 1:]:
                if other["type"] == "title" or other["page"] != element["page"]:
                    break
                following.append(other)
            items = overview_items(following)
            if len(items) >= 2:
                overview = {"page": element["page"], "title": lines[0], "items": items}
                block = [element] + [other for other in following if any(other is e for e in kept)]
                for other in block:
                    drop(other, "overview")
                ids = {id(other) for other in block}
                kept = [e for e in kept if id(e) not in ids]
            break

    for element in [e for e in kept if "figure_ref" in e and not e["text"]]:
        drop(element, "gambar")
    kept = [e for e in kept if not ("figure_ref" in e and not e["text"])]

    elements = merge_elements(kept, raw["layout"])
    excluded_pages = {r["page"] for r in removed if r["reason"] == "sampul" or r["reason"].startswith("dikecualikan") or r["reason"] == "overview"}
    chars_by_page = Counter()
    for element in elements:
        if element["page"]:
            chars_by_page[element["page"]] += len(element["text"])
    low_text_pages = [p for p in range(1, n_pages + 1) if p not in excluded_pages and chars_by_page[p] < LOW_TEXT_CHARS]
    clean = {"layout": raw["layout"], "n_pages": raw["n_pages"], "overview": overview,
             "low_text_pages": low_text_pages, "elements": elements}
    return clean, sorted(removed, key=lambda r: r["i"])


class ExtractionError(ValueError):
    pass


def extract(path):
    path = Path(path)
    suffix = path.suffix.lower()
    if suffix not in EXTRACTORS:
        raise ExtractionError(f"Format {suffix or '(tanpa ekstensi)'} tidak didukung")
    elements, info = EXTRACTORS[suffix](path)
    if not any(has_words(e["text"]) for e in elements):
        raise ExtractionError("Dokumen tidak berisi teks yang dapat dibaca")
    elements = [{"i": i, **e} for i, e in enumerate(elements)]
    pages_with_text = {e["page"] for e in elements if e["page"]}
    empty_pages = [p for p in range(1, (info["n_pages"] or 0) + 1) if p not in pages_with_text]
    return {"format": suffix[1:], **info, "empty_pages": empty_pages, "elements": elements}
