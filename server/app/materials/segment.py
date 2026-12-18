import re
from collections import Counter

from pydantic import BaseModel

from app import llm

FALLBACK_ORDER = ["numbering", "overview", "full_llm"]

NUMBERING_MIN_TITLES = 3
NUMBERING_MIN_RATIO = 0.6
LLM_SNIPPET_CHARS = 160
LLM_WINDOW_ELEMENTS = 300
EVIDENCE_MIN_WORDS = 2
EVIDENCE_MIN_COVERAGE = 0.8


def numbering_level(text):
    if re.match(r"^BAB\s+([IVXLC]+|\d+)\b", text, re.I) or re.match(r"^[IVXLC]+\.\s+\S", text):
        return 0
    match = re.match(r"^(\d{1,2}(\.\d{1,2})*)\.?\s+\S", text)
    return match.group(1).count(".") + 1 if match else None


def strip_number(text):
    return re.sub(r"^(BAB\s+([IVXLC]+|\d+)|[IVXLC]+\.|\d{1,2}(\.\d{1,2})*\.?)\s*[:.\-–]?\s*", "", text, flags=re.I).strip() or text


def detect_structure(clean):
    titles = [e for e in clean["elements"] if e["type"] == "title"]
    numbered = [{"i": e["i"], "level": numbering_level(e["text"]), "text": e["text"]} for e in titles]
    numbered = [x for x in numbered if x["level"] is not None]
    ratio = len(numbered) / len(titles) if titles else 0.0
    return {
        "layout": clean["layout"],
        "n_pages": clean["n_pages"],
        "n_elements": len(clean["elements"]),
        "n_titles": len(titles),
        "numbered": numbered,
        "numbering_levels": dict(Counter(x["level"] for x in numbered)),
        "numbering_ratio": round(ratio, 2),
        "numbering_ok": len(numbered) >= NUMBERING_MIN_TITLES and ratio >= NUMBERING_MIN_RATIO,
        "overview": clean["overview"],
    }


class Topic(BaseModel):
    name: str
    description: str
    start: int
    end: int


class TopicList(BaseModel):
    topics: list[Topic]


class ManualTopic(Topic):
    found: bool
    evidence: str


class ManualTopicList(BaseModel):
    topics: list[ManualTopic]


def element_lines(elements, start, end):
    lines = []
    for element in elements[start:end + 1]:
        text = " ".join(FIGURE_DESCRIPTION.sub("[gambar]", element["text"]).split())
        if element["type"] == "text" and len(text) > LLM_SNIPPET_CHARS:
            text = text[:LLM_SNIPPET_CHARS] + "…"
        page = f"h{element['page']} " if element["page"] else ""
        kind = "JUDUL" if element["type"] == "title" else "teks"
        lines.append(f"[{element['i']}] {page}{kind}: {text}")
    return "\n".join(lines)

FIGURE_DESCRIPTION = re.compile(r"\[Deskripsi gambar\][^\n]*")
RANGE_RULES = [
    "1. Setiap topik adalah rentang elemen berurutan dengan start dan end (inklusif, memakai indeks [i]).",
    "2. Rentang berurutan, tidak tumpang tindih, dan menutup seluruh elemen [{start}] sampai [{end}] tanpa celah.",
]
NAME_RULES = [
    "description: satu kalimat dalam Bahasa Indonesia tentang isi topik.",
    "Gunakan hanya informasi dari daftar elemen.",
]
JSON_FORMAT = 'Kembalikan JSON: {"topics": [{"name": "...", "description": "...", "start": 0, "end": 0}]}'
INTRO = "Anda membantu menyusun bank soal dari materi kuliah. Berikut daftar elemen materi, masing-masing dengan indeks [i], halaman (h), dan jenis (JUDUL atau teks; teks dipotong). Penanda [gambar] berarti di posisi itu ada gambar."
TOPIC_RULES = [
    "Satu topik adalah satu konsep utama beserta seluruh penjelasannya. Penjelasan lanjutan dari konsep yang sedang dibahas (cara kerja, langkah atau algoritma, rumus, ukuran atau perhitungan yang dipakainya, contoh kasus, ilustrasi, kelebihan dan kekurangan) masuk ke topik konsep itu walaupun memiliki judul slide sendiri.",
    "Ilustrasi, contoh, dan kasus sederhana tidak pernah menjadi topik sendiri; gabungkan dengan konsep yang dijelaskannya.",
    "Mulai topik baru hanya bila materi berpindah ke konsep utama lain yang setara, bukan bagian dari konsep sebelumnya. Setiap topik harus cukup luas untuk beberapa soal ujian.",
    "Slide pembatas bagian, daftar isi bagian, dan slide penutup ikut topik di dekatnya; jangan dijadikan topik sendiri.",
]


def prompt_full_llm(elements, start, end, overview=None):
    extra = TOPIC_RULES + [
        "name: nama topik singkat (2-6 kata) dalam Bahasa Indonesia; istilah teknis tetap dalam bahasa aslinya.",
    ] + NAME_RULES
    rules = [r.format(start=start, end=end) for r in RANGE_RULES] + [f"{n}. {r}" for n, r in enumerate(extra, 3)]
    return "\n".join([INTRO, "", f"Tugas: bagi elemen [{start}] sampai [{end}] menjadi topik pembelajaran.", "Aturan:", *rules,
                      "", JSON_FORMAT, "", "ELEMEN", element_lines(elements, start, end)])


def prompt_overview(elements, start, end, overview):
    items = [f"{n}. {item}" for n, item in enumerate(overview["items"], 1)]
    extra = [
        "Gunakan daftar sebagai acuan nama dan cakupan topik. Urutan topik mengikuti urutan elemen, karena urutan daftar bisa berbeda dengan urutan materi. Lewati item yang tidak muncul pada elemen ini (misalnya praktikum atau tugas yang tidak ada isinya).",
        "Setiap item daftar yang isinya ada pada elemen menjadi topik tersendiri. Jangan menggabungkan dua item atau lebih menjadi satu topik walaupun cakupannya mirip; tentukan bagian materi yang paling sesuai untuk masing-masing item. Aturan pembagian topik di bawah hanya dipakai untuk menentukan batas antar-item dan untuk memecah item yang terlalu besar.",
        "Daftar ini bisa berupa bagian besar. Bila satu item daftar mencakup beberapa konsep utama yang setara, masing-masing dengan judul dan penjelasan sendiri, pecah menjadi beberapa topik bernama konsep tersebut. Tambahkan topik di luar daftar hanya bila ada bagian yang jelas tidak termasuk item mana pun.",
        *TOPIC_RULES,
        "name: nama topik dari daftar, atau nama konsep bila item dipecah; diterjemahkan ke Bahasa Indonesia bila berbahasa lain; istilah teknis tetap dalam bahasa aslinya.",
    ] + NAME_RULES
    rules = [r.format(start=start, end=end) for r in RANGE_RULES] + [f"{n}. {r}" for n, r in enumerate(extra, 3)]
    return "\n".join([INTRO, "", "Materi ini memiliki daftar topik berikut:", *items, "",
                      f"Tugas: tentukan rentang elemen [{start}] sampai [{end}] untuk setiap topik di daftar tersebut.", "Aturan:", *rules,
                      "", JSON_FORMAT, "", "ELEMEN", element_lines(elements, start, end)])


def repair(ranges, n):
    fixes, result = 0, []
    for r in sorted(ranges, key=lambda r: (r["start"], r["end"])):
        start, end = max(0, min(r["start"], n - 1)), max(0, min(r["end"], n - 1))
        fixes += (start, end) != (r["start"], r["end"])
        if result and start <= result[-1]["end"]:
            start, fixes = result[-1]["end"] + 1, fixes + 1
        if start > end:
            fixes += 1
            continue
        result.append(dict(r, start=start, end=end))
    if not result:
        return [], fixes
    if result[0]["start"] != 0:
        result[0]["start"], fixes = 0, fixes + 1
    for a, b in zip(result, result[1:]):
        if a["end"] != b["start"] - 1:
            a["end"], fixes = b["start"] - 1, fixes + 1
    if result[-1]["end"] != n - 1:
        result[-1]["end"], fixes = n - 1, fixes + 1
    return result, fixes


def make_segments(elements, ranges):
    return [{
        "position": position,
        "topic_name": r["name"],
        "description": r.get("description"),
        "start_element_index": r["start"],
        "end_element_index": r["end"],
        "start_page": elements[r["start"]]["page"],
        "end_page": elements[r["end"]]["page"],
        "n_elements": r["end"] - r["start"] + 1,
    } for position, r in enumerate(ranges, 1)]


def segment_numbering(elements, structure):
    if not structure["numbering_ok"]:
        return None, {"reason": f"penomoran tidak konsisten (rasio {structure['numbering_ratio']}, {len(structure['numbered'])} judul bernomor)"}
    for level in sorted(structure["numbering_levels"]):
        heads = [x for x in structure["numbered"] if x["level"] == level]
        if len(heads) >= 2:
            break
    else:
        return None, {"reason": "tidak ada tingkat penomoran dengan ≥ 2 judul"}
    ends = [h["i"] - 1 for h in heads[1:]] + [len(elements) - 1]
    ranges = [{"name": strip_number(h["text"]), "description": None, "start": h["i"], "end": end} for h, end in zip(heads, ends)]
    return ranges, {"level": level}


MANUAL_JSON_FORMAT = 'Kembalikan JSON: {"topics": [{"name": "...", "found": true, "evidence": "...", "description": "...", "start": 0, "end": 0}]}'
MANUAL_RULES = [
    "Periksa setiap nama dalam daftar dan kembalikan tepat satu item untuk setiap nama. found = true hanya bila konsep yang dimaksud nama itu benar-benar dibahas pada elemen, boleh dengan istilah lain atau bahasa lain. Nama yang tidak bermakna, berupa huruf acak, atau membahas hal yang tidak ada pada elemen: found = false, evidence dan description kosong, start dan end -1. Jangan memaksakan nama ke bagian materi yang tidak membahasnya.",
    "evidence: kutipan persis 2-15 kata dari teks elemen di dalam rentang topik itu yang membahas konsep pada nama tersebut. Salin apa adanya tanpa mengubah kata.",
    "Setiap nama dengan found = true adalah tepat satu topik. Jangan memecah, menggabungkan, mengganti nama, atau menambah topik di luar daftar.",
    "Urutan topik mengikuti urutan elemen, karena urutan daftar bisa berbeda dengan urutan materi.",
    "Tentukan bagian materi yang paling sesuai untuk setiap nama. Aturan pembagian topik di bawah hanya dipakai untuk menentukan batas antar-nama; elemen yang tidak jelas termasuk nama mana pun ikut topik di dekatnya.",
    *TOPIC_RULES,
    "name: tulis persis seperti di daftar.",
] + NAME_RULES


def prompt_manual(elements, start, end, names):
    items = [f"{n}. {name}" for n, name in enumerate(names, 1)]
    rules = [r.format(start=start, end=end) for r in RANGE_RULES] + [f"{n}. {r}" for n, r in enumerate(MANUAL_RULES, 3)]
    return "\n".join([INTRO, "", "Dosen menetapkan daftar topik berikut untuk materi ini:", *items, "",
                      f"Tugas: periksa apakah setiap topik di daftar tersebut dibahas pada elemen, lalu tentukan rentang elemen [{start}] sampai [{end}] untuk topik yang dibahas.", "Aturan:", *rules,
                      "", MANUAL_JSON_FORMAT, "", "ELEMEN", element_lines(elements, start, end)])


class SegmentationError(RuntimeError):
    pass


def require_topics(result):
    if not result.topics:
        raise ValueError("daftar topik kosong")


def llm_segment(elements, build_prompt, extra=None, schema=TopicList, keep=None):
    ranges = []
    for window, start in enumerate(range(0, len(elements), LLM_WINDOW_ELEMENTS), 1):
        end = min(start + LLM_WINDOW_ELEMENTS, len(elements)) - 1
        topics = llm.generate_json(build_prompt(elements, start, end, extra), schema, check=require_topics).topics
        kept = []
        for topic in topics:
            item = {"name": topic.name.strip(), "description": topic.description.strip(),
                    "start": max(start, min(topic.start, end)), "end": max(start, min(topic.end, end))}
            if keep is None or keep(topic, item):
                kept.append(item)
        for n, item in enumerate(kept):
            if n == 0 and ranges and ranges[-1]["name"].lower() == item["name"].lower():
                ranges[-1]["end"] = item["end"]
            else:
                ranges.append(item)
    return ranges


def segment_overview(elements, structure):
    if not structure["overview"]:
        return None
    return llm_segment(elements, prompt_overview, structure["overview"])


def segment_full_llm(elements, structure):
    return llm_segment(elements, prompt_full_llm)


def words_of(text):
    return re.findall(r"\w+", text.lower())


def evidence_found(elements, topic, item):
    quote = words_of(topic.evidence)
    if not topic.found or len(quote) < EVIDENCE_MIN_WORDS:
        return False
    present = set(words_of(" ".join(e["text"] for e in elements[item["start"]:item["end"] + 1])))
    return sum(word in present for word in quote) / len(quote) >= EVIDENCE_MIN_COVERAGE


def segment_manual(elements, names):
    canonical = {name.strip().lower(): name.strip() for name in names}
    ranges = []
    keep = lambda topic, item: evidence_found(elements, topic, item)
    for item in llm_segment(elements, prompt_manual, [name.strip() for name in names], ManualTopicList, keep):
        name = canonical.get(item["name"].lower())
        if name is None:
            continue
        if ranges and ranges[-1]["name"] == name:
            ranges[-1]["end"] = max(ranges[-1]["end"], item["end"])
        else:
            ranges.append(dict(item, name=name))
    found = {r["name"] for r in ranges}
    return ranges, [name.strip() for name in names if name.strip() not in found]


SEGMENTERS = {"numbering": segment_numbering, "overview": segment_overview, "full_llm": segment_full_llm}


def finish(mode, elements, ranges):
    fixed, repairs = repair(ranges, len(elements))
    if not fixed:
        raise SegmentationError(f"{mode}: tidak ada rentang valid")
    return {"mode": mode, "segments": make_segments(elements, fixed), "repairs": repairs}


def segment(clean, manual_topics=None):
    elements = clean["elements"]
    if not elements:
        raise SegmentationError("materi tidak memiliki elemen setelah pre-processing")
    if manual_topics:
        try:
            ranges, skipped = segment_manual(elements, manual_topics)
            return dict(finish("manual", elements, ranges), skipped=skipped)
        except llm.LLMError as exc:
            raise SegmentationError(f"manual: {exc}") from exc
    structure = detect_structure(clean)
    notes = []
    for mode in FALLBACK_ORDER:
        try:
            if mode == "numbering":
                ranges, _ = segment_numbering(elements, structure)
            else:
                ranges = SEGMENTERS[mode](elements, structure)
            if ranges is None:
                notes.append(f"{mode}: dilewati")
                continue
            return dict(finish(mode, elements, ranges), notes=notes)
        except (llm.LLMError, SegmentationError) as exc:
            notes.append(f"{mode}: {exc}")
    raise SegmentationError("semua metode segmentasi gagal (" + "; ".join(notes) + ")")


def find_element(element, candidates, start):
    for j in range(start, len(candidates)):
        other = candidates[j]
        if other["page"] == element["page"] and other["type"] == element["type"] and (
                other["text"].startswith(element["text"]) or element["text"] in other["text"]):
            return j
    return None


def align_segments(segments, source, target):
    starts, position = [], 0
    for segment in segments:
        j = find_element(source[segment["start_element_index"]], target, position)
        if j is None:
            raise SegmentationError(f"awal topik {segment['position']} tidak ditemukan setelah deskripsi gambar disisipkan")
        starts.append(j)
        position = j + 1
    starts[0] = 0
    ends = [start - 1 for start in starts[1:]] + [len(target) - 1]
    ranges = [{"name": seg["topic_name"], "description": seg["description"], "start": a, "end": b}
              for seg, a, b in zip(segments, starts, ends)]
    return make_segments(target, ranges)
