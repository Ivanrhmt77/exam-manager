import re
from decimal import Decimal
from io import BytesIO
from pathlib import Path

from docx import Document
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Cm, Pt

from app.academic.models import Term
from app.academic.period import WIB
from app.exams.models import Exam, ExamNature, ExamType
from app.questions.models import QuestionType

CAMPUS_NAME = "POLITEKNIK ELEKTRONIKA NEGERI SURABAYA"
CAMPUS_ADDRESS = "Kampus PENS, Jalan Raya ITS, Sukolilo, Surabaya 60111"
LOGO_PATH = Path(__file__).parent / "assets" / "logo.png"
FONT = "Arial"
MATH = re.compile(
    r"(?:(?<=[^\W_])|(?<=[)\]]))"
    r"(?:\^\{([^{}]+)\}|_\{([^{}]+)\}|\^([+\-−]?(?:\d+(?:[.,]\d+)?|[^\W\d_]))|_([^\W_])(?![^\W_]))"
)

TERM_LABELS = {
    Term.ODD: "Ganjil",
    Term.EVEN: "Genap",
    Term.ODD_SHORT: "Antara Ganjil",
    Term.EVEN_SHORT: "Antara Genap",
}
EXAM_NAMES = {
    ExamType.UTS: "Ujian Tengah Semester",
    ExamType.UAS: "Ujian Akhir Semester",
    ExamType.QUIZ: "Kuis",
}
SHORT_NAMES = {ExamType.UTS: "UTS", ExamType.UAS: "UAS", ExamType.QUIZ: "Kuis"}
NATURE_LABELS = {ExamNature.OPEN: "Terbuka", ExamNature.CLOSED: "Tertutup"}
DAYS = ["Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu", "Minggu"]
MONTHS = [
    "Januari",
    "Februari",
    "Maret",
    "April",
    "Mei",
    "Juni",
    "Juli",
    "Agustus",
    "September",
    "Oktober",
    "November",
    "Desember",
]


def exam_heading(exam: Exam) -> str:
    name = EXAM_NAMES.get(ExamType(exam.exam_type), exam.title)
    joiner = " " if name.endswith("Semester") else " Semester "
    year = exam.academic_year
    return f"{name}{joiner}{TERM_LABELS[Term(exam.term)]} Tahun Akademik {year}/{year + 1}"


def document_filename(exam: Exam, key: bool, extension: str) -> str:
    name = SHORT_NAMES.get(ExamType(exam.exam_type), exam.title)
    stem = f"{name} - {exam.course.name}" + (" - Kunci Jawaban" if key else "")
    return re.sub(r'[\\/:*?"<>|]+', " ", stem).strip() + f".{extension}"


def format_percent(points: Decimal, total: Decimal) -> str:
    value = (Decimal(points) * 100 / Decimal(total)).quantize(Decimal("0.01"))
    text = f"{value:f}".rstrip("0").rstrip(".")
    return text.replace(".", ",") + "%"


def _time(value) -> str:
    return value.astimezone(WIB).strftime("%H.%M")


def duration_text(exam: Exam) -> str:
    text = f"{exam.duration_minutes} menit"
    if exam.starts_at and exam.ends_at:
        text += f" ({_time(exam.starts_at)}–{_time(exam.ends_at)})"
    return text


def date_text(exam: Exam) -> str:
    if exam.starts_at is None:
        return "-"
    day = exam.starts_at.astimezone(WIB)
    return f"{DAYS[day.weekday()]}, {day.day} {MONTHS[day.month - 1]} {day.year}"


def math_parts(text: str) -> list[tuple[str, str | None]]:
    parts, start = [], 0
    for match in MATH.finditer(text):
        if match.start() > start:
            parts.append((text[start:match.start()], None))
        sup = match.group(1) or match.group(3)
        parts.append((sup, "sup") if sup else (match.group(2) or match.group(4), "sub"))
        start = match.end()
    if start < len(text):
        parts.append((text[start:], None))
    return parts


def _write(paragraph, text: str, bold: bool = False, italic: bool = False) -> None:
    lines = text.split("\n")
    for index, line in enumerate(lines):
        for part, kind in math_parts(line) or [("", None)]:
            run = paragraph.add_run(part)
            run.bold = bold
            run.italic = italic
            if kind == "sup":
                run.font.superscript = True
            elif kind == "sub":
                run.font.subscript = True
        if index < len(lines) - 1:
            run.add_break()


def _paragraph(container, text: str = "", *, bold=False, italic=False, center=False, indent=None):
    paragraph = container.add_paragraph()
    paragraph.paragraph_format.space_after = Pt(2)
    if center:
        paragraph.alignment = WD_ALIGN_PARAGRAPH.CENTER
    if indent is not None:
        paragraph.paragraph_format.left_indent = Cm(indent)
    if text:
        _write(paragraph, text, bold=bold, italic=italic)
    return paragraph


def _bottom_border(paragraph) -> None:
    borders = OxmlElement("w:pBdr")
    bottom = OxmlElement("w:bottom")
    for key, value in (("w:val", "single"), ("w:sz", "12"), ("w:space", "1"), ("w:color", "000000")):
        bottom.set(qn(key), value)
    borders.append(bottom)
    paragraph._p.get_or_add_pPr().append(borders)


def _widths(table, widths) -> None:
    table.autofit = False
    for column, width in zip(table.columns, widths):
        column.width = Cm(width)
        for cell in column.cells:
            cell.width = Cm(width)


def _header(doc, exam: Exam) -> None:
    lines = [(exam_heading(exam), True)]
    programs = sorted(
        {user.study_program.id: user.study_program for cls in exam.classes for user in cls.students if user.study_program}.values(),
        key=lambda program: program.label,
    )
    for values in ([p.label for p in programs], [p.department.name for p in programs]):
        if values:
            lines.append((", ".join(dict.fromkeys(values)), False))
    lines += [(CAMPUS_NAME, True), (CAMPUS_ADDRESS, False)]
    container = doc
    if LOGO_PATH.exists():
        table = doc.add_table(rows=1, cols=2)
        _widths(table, (3, 14))
        logo_cell, container = table.rows[0].cells
        logo_cell.paragraphs[0].add_run().add_picture(str(LOGO_PATH), height=Cm(2.6))
        first = container.paragraphs[0]
        first.alignment = WD_ALIGN_PARAGRAPH.CENTER
        _write(first, lines[0][0], bold=True)
        lines = lines[1:]
    for text, bold in lines:
        _paragraph(container, text, bold=bold, center=True)
    _bottom_border(_paragraph(doc))


def _info(doc, exam: Exam) -> None:
    classes = ", ".join(cls.name for cls in exam.classes) or "-"
    rows = [
        ("Mata Kuliah", exam.course.name, "Dosen", exam.creator.name),
        ("Kelas", classes, "Sifat", NATURE_LABELS[ExamNature(exam.nature)]),
        ("Durasi", duration_text(exam), "Hari, tanggal", date_text(exam)),
    ]
    table = doc.add_table(rows=len(rows), cols=4)
    table.style = "Table Grid"
    _widths(table, (2.8, 5.7, 2.8, 5.7))
    for row, values in zip(table.rows, rows):
        for index, (cell, value) in enumerate(zip(row.cells, values)):
            _write(cell.paragraphs[0], value, bold=index % 2 == 0)


def _options(doc, question) -> None:
    for index, option in enumerate(question.options or []):
        _paragraph(doc, f"{chr(65 + index)}. {option['content']}", indent=1)


def _key_lines(question) -> list[str]:
    kind = QuestionType(question.question_type)
    lines = []
    if kind == QuestionType.MULTIPLE_CHOICE:
        for index, option in enumerate(question.options or []):
            if option["is_correct"]:
                lines.append(f"Kunci: {chr(65 + index)}. {option['content']}")
    elif kind == QuestionType.TRUE_FALSE:
        lines.append(f"Kunci: {'Benar' if question.answer_key == 'true' else 'Salah'}")
    elif kind == QuestionType.SHORT_ANSWER:
        lines.append(f"Kunci: {question.answer_key}")
        if question.accepted_answers:
            lines.append(f"Jawaban alternatif: {'; '.join(question.accepted_answers)}")
    else:
        if question.answer_key:
            lines.append(f"Jawaban model: {question.answer_key}")
        if question.rubric:
            lines.append(f"Rubrik: {question.rubric}")
        if question.keywords:
            terms = [" / ".join([item["keyword"], *item["synonyms"]]) for item in question.keywords]
            lines.append(f"Kata kunci: {'; '.join(terms)}")
    if question.explanation:
        lines.append(f"Pembahasan: {question.explanation}")
    return lines


def _questions(doc, exam: Exam, key: bool) -> None:
    total = sum((Decimal(q.points) for q in exam.questions), Decimal(0))
    for number, question in enumerate(exam.questions, 1):
        paragraph = _paragraph(doc)
        paragraph.paragraph_format.space_before = Pt(6)
        paragraph.paragraph_format.left_indent = Cm(0.75)
        paragraph.paragraph_format.first_line_indent = Cm(-0.75)
        _write(paragraph, f"{number}.\t{question.question_text} ")
        _write(paragraph, f"({format_percent(question.points, total)})", bold=True)
        paragraph.paragraph_format.tab_stops.add_tab_stop(Cm(0.75))
        if question.question_type == QuestionType.MULTIPLE_CHOICE:
            _options(doc, question)
        elif question.question_type == QuestionType.TRUE_FALSE:
            _paragraph(doc, "Benar / Salah", indent=1)
        if key:
            for line in _key_lines(question):
                _paragraph(doc, line, italic=True, indent=1)


def build_docx(exam: Exam, key: bool) -> bytes:
    doc = Document()
    section = doc.sections[0]
    section.page_width, section.page_height = Cm(21), Cm(29.7)
    for side in ("left_margin", "right_margin", "top_margin", "bottom_margin"):
        setattr(section, side, Cm(2))
    style = doc.styles["Normal"]
    style.font.name = FONT
    style.font.size = Pt(11)

    _header(doc, exam)
    _info(doc, exam)
    _paragraph(doc)
    _paragraph(doc, "Awali dengan membaca doa", bold=True, center=True)
    _paragraph(doc, "Semoga diberikan kemudahan", italic=True, center=True)
    if key:
        _paragraph(doc, "KUNCI JAWABAN", bold=True, center=True)
    if exam.instructions:
        _paragraph(doc, "Catatan:", bold=True)
        _paragraph(doc, exam.instructions)
    _questions(doc, exam, key)
    _paragraph(doc)
    _paragraph(doc, "Kerjakan dengan jujur", bold=True, center=True)
    _paragraph(doc, "Semoga sukses", italic=True, center=True)

    buffer = BytesIO()
    doc.save(buffer)
    return buffer.getvalue()
