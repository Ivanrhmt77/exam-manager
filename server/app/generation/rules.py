import difflib
import re
import statistics
import unicodedata

from app.questions.models import QuestionType
from app.questions.schemas import MAX_OPTIONS, SHORT_ANSWER_MAX

SHORT_ANSWER_MAX_WORDS = 3
QUOTE_MATCH_MIN = 0.8
DUPLICATE_RATIO = 0.85
LONGEST_KEY_RATIO = 1.3

BANNED_OPTION = re.compile(
    r"semua (jawaban )?(di atas )?(benar|salah)|semua di atas|tidak ada yang benar|\b[a-d] dan [a-d] benar",
    re.I,
)
REFERENCE_PHRASE = re.compile(
    r"menurut (materi|konteks|teks|modul)|berdasarkan (materi|konteks|teks)"
    r"|pada (slide|contoh tersebut|teks di atas|konteks)|konteks \[?\d|\[\d+\]",
    re.I,
)
VISUAL_REFERENCE = re.compile(
    r"\b(perhatikan|lihat|berdasarkan|menurut|pada|dalam|dari|di)\s+(\w+\s+){0,2}"
    r"(gambar|ilustrasi|diagram|bagan|tabel|slide|visualisasi)\b"
    r"|\b(perhatikan|lihat|amati|berdasarkan|menurut)\s+(\w+\s+){0,2}grafik\b"
    r"|\b(gambar|ilustrasi|diagram|bagan|tabel|visualisasi)\s+(di atas|di bawah|berikut|tersebut)\b"
    r"|\bgrafik\s+(di atas|di bawah ini|di samping|berikut|tersebut)\b"
    r"|\b(diilustrasikan|didemonstrasikan|divisualisasikan)\b",
    re.I,
)
ABSOLUTE_WORD = re.compile(r"\b(selalu|tidak pernah|semua|tidak ada)\b", re.I)
CODE_CHARS = re.compile(r"[=+\-*/%();<>&|!\[\]{}]")
ENGLISH_WORDS = {
    "the", "is", "are", "what", "which", "of", "and", "to", "in", "does", "do", "how", "why", "a", "an",
    "this", "that", "with", "for", "be", "can", "following", "true", "false", "statement",
}
INDONESIAN_WORDS = {
    "yang", "dan", "adalah", "dari", "pada", "dalam", "untuk", "apa", "berikut", "ini", "dengan", "atau",
    "tersebut", "sebuah", "jika", "bila", "akan", "dapat", "merupakan", "tidak", "bagaimana", "jelaskan",
    "mengapa", "manakah", "disebut", "digunakan", "berapa", "sebutkan", "uraikan", "bandingkan", "sebagai",
    "oleh", "saat", "ketika", "setiap", "suatu", "nilai", "hasil", "fungsi", "cara", "proses", "bentuk",
    "karena", "sehingga", "harus", "memiliki", "menggunakan", "menjadi", "terdapat", "antara", "kedua",
    "jenis", "agar", "lebih", "sama",
}


def norm(text: str | None) -> str:
    text = unicodedata.normalize("NFKC", text or "").lower()
    text = re.sub(r"[“”]", '"', text)
    text = re.sub(r"[‘’`]", "'", text)
    text = re.sub(r"[•▪●◦■□►▶–—]", " ", text)
    return re.sub(r"\s+", " ", text).strip()


def answer_words(key: str) -> int:
    if CODE_CHARS.search(key):
        key = re.sub(r"\s*([=+\-*/%();<>&|!\[\]{},])\s*", r"\1", key)
    return len(key.split())


def is_english(text: str) -> bool:
    words = re.findall(r"[a-z]+", text.lower())
    return sum(w in ENGLISH_WORDS for w in words) >= 3 and not set(words) & INDONESIAN_WORDS


def _number(text: str) -> float | None:
    try:
        return float(text.replace(",", ".").strip())
    except ValueError:
        return None


def rejections(item, question_type: QuestionType, context_size: int) -> list[str]:
    errors = []
    options = item.options or []
    if len(item.question_text.strip()) < 10:
        errors.append("teks soal terlalu pendek")
    if not 1 <= item.source_chunk <= context_size:
        errors.append("sumber di luar konteks")
    if VISUAL_REFERENCE.search(" ".join([item.question_text] + [o.content for o in options])):
        errors.append("merujuk gambar atau tabel")
    if is_english(item.question_text):
        errors.append("bukan bahasa Indonesia")
    if question_type == QuestionType.MULTIPLE_CHOICE:
        if not 2 <= len(options) <= MAX_OPTIONS:
            errors.append("jumlah pilihan tidak sesuai")
        if sum(o.is_correct for o in options) != 1:
            errors.append("jawaban benar tidak tepat satu")
        if any(not o.content.strip() for o in options):
            errors.append("pilihan kosong")
        if len({norm(o.content) for o in options}) != len(options):
            errors.append("pilihan kembar")
        return errors
    if options:
        errors.append("tipe ini tidak boleh punya pilihan")
    key = (item.answer_key or "").strip()
    if question_type == QuestionType.TRUE_FALSE and key.lower() not in ("true", "false"):
        errors.append("kunci bukan benar/salah")
    if question_type == QuestionType.SHORT_ANSWER:
        if not key:
            errors.append("kunci kosong")
        elif len(key) > SHORT_ANSWER_MAX or answer_words(key) > SHORT_ANSWER_MAX_WORDS:
            errors.append(f"jawaban lebih dari {SHORT_ANSWER_MAX_WORDS} kata")
    if question_type == QuestionType.ESSAY:
        if not key:
            errors.append("jawaban model kosong")
        if not (item.rubric or "").strip():
            errors.append("rubrik kosong")
    return errors


def _squash(text: str) -> str:
    return re.sub(r"\s+", "", norm(text))


def quote_score(quote: str | None, text: str, split: str = r"\.\.\.|…") -> float:
    target = _squash(text)
    pieces = [_squash(p) for p in re.split(split, quote or "")]
    pieces = [p for p in pieces if len(p) >= 8] or [_squash(quote or "")]
    total = sum(len(p) for p in pieces)
    if not total or not target:
        return 0.0
    matched = 0
    for piece in pieces:
        if piece in target:
            matched += len(piece)
        else:
            matched += (
                difflib.SequenceMatcher(None, piece, target, autojunk=False)
                .find_longest_match(0, len(piece), 0, len(target))
                .size
            )
    return matched / total


def quote_found(quote: str | None, texts: list[str]) -> bool:
    scores = [quote_score(quote, t) for t in texts]
    scores.append(quote_score(quote, "\n".join(texts), split=r"\.\.\.|…|\n|\s\|\s"))
    return max(scores) >= QUOTE_MATCH_MIN


def warnings(candidate, question_type: QuestionType) -> list[str]:
    found = []
    text = candidate.question_text
    if REFERENCE_PHRASE.search(text):
        found.append("Soal merujuk materi, konteks, atau slide")
    options = candidate.options or []
    if question_type == QuestionType.MULTIPLE_CHOICE and options:
        if any(BANNED_OPTION.search(o["content"]) for o in options):
            found.append('Memakai pilihan "semua benar/salah"')
        lengths = [len(o["content"]) for o in options]
        correct = [len(o["content"]) for o in options if o["is_correct"]]
        if (
            len(correct) == 1
            and correct[0] == max(lengths)
            and lengths.count(correct[0]) == 1
            and correct[0] > LONGEST_KEY_RATIO * statistics.median(lengths)
        ):
            found.append("Kunci jawaban satu-satunya pilihan terpanjang")
        numbers = [_number(o["content"]) for o in options]
        if all(n is not None for n in numbers) and numbers not in (sorted(numbers), sorted(numbers, reverse=True)):
            found.append("Pilihan angka tidak berurutan")
    if question_type == QuestionType.TRUE_FALSE and ABSOLUTE_WORD.search(text):
        found.append("Pernyataan memakai kata mutlak")
    answers = [candidate.answer_key, *(candidate.accepted_answers or [])]
    if question_type == QuestionType.SHORT_ANSWER and any(a and norm(a) in norm(text) for a in answers):
        found.append("Jawaban tertulis di soal")
    return found


def duplicate_key(candidate) -> str:
    options = " ".join(o["content"] for o in candidate.options or [])
    return norm(f"{candidate.question_text} {candidate.answer_key or ''} {options}")


def similar(a: str, b: str) -> bool:
    return difflib.SequenceMatcher(None, a, b, autojunk=False).ratio() >= DUPLICATE_RATIO
