import io

from docx import Document
from docx.shared import Inches
from PIL import Image
from pptx import Presentation
from pptx.util import Inches as PptxInches


def png_bytes(color=(200, 30, 30), size=(64, 48)):
    buffer = io.BytesIO()
    Image.new("RGB", size, color).save(buffer, "PNG")
    return buffer.getvalue()


def _escape(text):
    return text.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")


def make_pdf(path, pages, landscape=False):
    width, height = (842, 595) if landscape else (595, 842)
    objects = [
        b"<< /Type /Catalog /Pages 2 0 R >>",
        None,
        b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
        b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>",
    ]
    kids = []
    for lines in pages:
        stream = b"".join(
            f"BT /{'F2' if bold else 'F1'} {size} Tf 50 {y} Td ({_escape(text)}) Tj ET\n".encode("latin-1")
            for text, size, y, bold in lines
        )
        objects.append(b"<< /Length %d >>\nstream\n" % len(stream) + stream + b"endstream")
        content = len(objects)
        objects.append(
            f"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 {width} {height}] "
            f"/Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents {content} 0 R >>".encode()
        )
        kids.append(len(objects))
    objects[1] = f"<< /Type /Pages /Kids [{' '.join(f'{k} 0 R' for k in kids)}] /Count {len(kids)} >>".encode()
    out = bytearray(b"%PDF-1.4\n")
    offsets = []
    for number, body in enumerate(objects, 1):
        offsets.append(len(out))
        out += f"{number} 0 obj\n".encode() + body + b"\nendobj\n"
    xref = len(out)
    out += f"xref\n0 {len(objects) + 1}\n0000000000 65535 f \n".encode()
    out += b"".join(f"{offset:010d} 00000 n \n".encode() for offset in offsets)
    out += f"trailer\n<< /Size {len(objects) + 1} /Root 1 0 R >>\nstartxref\n{xref}\n%%EOF\n".encode()
    path.write_bytes(bytes(out))
    return path


def make_docx(path, with_image=True):
    document = Document()
    document.add_heading("1. Pendahuluan", level=1)
    document.add_paragraph("Basis data adalah kumpulan data yang saling berhubungan dan disimpan secara terstruktur.")
    document.add_heading("2. Model Relasional", level=1)
    document.add_paragraph("Model relasional menyimpan data dalam tabel yang terdiri atas baris dan kolom.")
    table = document.add_table(rows=2, cols=2)
    for row, values in zip(table.rows, [("Kolom", "Arti"), ("NIM", "Nomor induk")]):
        for cell, value in zip(row.cells, values):
            cell.text = value
    if with_image:
        document.add_picture(io.BytesIO(png_bytes()), width=Inches(4), height=Inches(3))
    document.add_paragraph("Setiap tabel memiliki kunci primer yang unik.")
    document.save(str(path))
    return path


def make_pptx(path, with_image=True):
    presentation = Presentation()
    layout = presentation.slide_layouts[1]
    slides = [
        ("Jaringan Komputer", "Pengantar jaringan komputer untuk mahasiswa semester satu."),
        ("Topologi Bus", "Topologi bus memakai satu kabel utama sebagai jalur bersama."),
        ("Topologi Star", "Topologi star menghubungkan setiap perangkat ke satu switch pusat."),
    ]
    for number, (title, body) in enumerate(slides, 1):
        slide = presentation.slides.add_slide(layout)
        slide.shapes.title.text = title
        slide.placeholders[1].text = body
        if with_image and number == 3:
            slide.shapes.add_picture(io.BytesIO(png_bytes()), PptxInches(1), PptxInches(3), PptxInches(5), PptxInches(3))
    presentation.save(str(path))
    return path
