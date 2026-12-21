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
ASKS_NUMBER = re.compile(r"\bberapa(kah)?\b", re.I)
OPEN_QUESTION = re.compile(r"\b(bagaimana(kah)?|mengapa|kenapa)\b", re.I)
ASKS_UNIT = re.compile(r"\bsatuan(nya)?\)", re.I)
HAS_DIGIT = re.compile(r"\d")
NUMBER_WITH_UNIT = re.compile(r"\d\s*[^\W\d_]")
NUMBER_KEY = re.compile(r"^\s*([-+−]?\d+(?:[.,]\d+)?)\s*(.*?)\s*$")
TYPEABLE_UNIT = re.compile(r"[A-Za-z]+(/[A-Za-z]+)*")
TRAILING_NOTICE = re.compile(r"\s*\((tulis[^)]*satuan[^)]*|dalam [^)]*)\)\s*$", re.I)
WRITE_UNIT = "(tulis beserta satuannya)"
KEYBOARD = re.compile(r"[\x20-\x7e]+")
FORMULA = re.compile(r"[=^]")
SYMBOL_ANSWER = re.compile(
    r"\^|\b(sin|cos|tan|cot|sec|csc|log|ln|sqrt|akar|theta|alpha|alfa|beta|gamma|delta|lambda|mu|pi|rho|sigma"
    r"|tau|phi|omega|derajat)\b",
    re.I,
)
NUMBER = re.compile(r"(?<![\w.,^])\d+(?:[.,]\d+)?(?![\w])")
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


def apply_unit(item):
    match = NUMBER_KEY.match(item.answer_key or "")
    unit = (item.unit or "").strip() or (match.group(2) if match else "")
    if not match or not unit or not (item.unit or ASKS_NUMBER.search(item.question_text)):
        return item
    number = match.group(1)
    text = TRAILING_NOTICE.sub("", item.question_text.strip())
    if TYPEABLE_UNIT.fullmatch(unit.replace(" ", "")):
        alternatives = [
            answer for answer in item.accepted_answers or []
            if not (found := NUMBER_KEY.match(answer)) or found.group(2)
        ]
        return item.model_copy(
            update={
                "answer_key": f"{number} {unit}",
                "question_text": f"{text} {WRITE_UNIT}",
                "accepted_answers": alternatives,
            }
        )
    if f"(dalam {unit.lower()})" not in text.lower():
        text = f"{text} (dalam {unit})"
    return item.model_copy(update={"answer_key": number, "question_text": text})


def on_keyboard(text: str | None) -> bool:
    return bool(KEYBOARD.fullmatch((text or "").strip()))


def answer_identity(item, question_type: QuestionType) -> str | None:
    if question_type == QuestionType.SHORT_ANSWER:
        key = item.answer_key
    elif question_type == QuestionType.MULTIPLE_CHOICE:
        key = next((option.content for option in item.options or [] if option.is_correct), None)
    else:
        return None
    if not key or NUMBER_KEY.match(key):
        return None
    return re.sub(r"[^\w]+", " ", norm(key)).strip()


def _numbers(text: str) -> set[str]:
    return {value.replace(",", ".") for value in NUMBER.findall(text or "")}


def copied_numbers(question_text: str, source: str) -> bool:
    used = _numbers(question_text)
    return len(used) >= 2 and used <= _numbers(source)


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
        elif not on_keyboard(key) or SYMBOL_ANSWER.search(key):
            errors.append("kunci berupa rumus atau simbol")
        elif OPEN_QUESTION.search(item.question_text):
            errors.append('isian singkat memakai "bagaimana" atau "mengapa"')
        elif ASKS_NUMBER.search(item.question_text) and not HAS_DIGIT.search(key):
            errors.append('menanyakan "berapa" tetapi kunci bukan angka')
        elif ASKS_UNIT.search(item.question_text) and not NUMBER_WITH_UNIT.search(key):
            errors.append("diminta menulis satuan tetapi kunci tanpa satuan")
    if question_type == QuestionType.ESSAY:
        if not key:
            errors.append("jawaban model kosong")
        if not (item.rubric or "").strip():
            errors.append("rubrik kosong")
        keywords = [keyword.keyword for keyword in item.keywords or []]
        if FORMULA.search(item.question_text) or any(FORMULA.search(k) or not on_keyboard(k) for k in keywords):
            errors.append("esai memuat rumus atau simbol")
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
