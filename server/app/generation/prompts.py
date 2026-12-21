import json

from pydantic import BaseModel

from app.generation.rules import SHORT_ANSWER_MAX_WORDS
from app.questions.models import BloomLevel, Difficulty, QuestionType

PROMPT_VERSION = "gen-C-v9"
TEMPERATURE = 0.7


class OutputOption(BaseModel):
    position: int
    content: str
    is_correct: bool


class OutputKeyword(BaseModel):
    keyword: str
    synonyms: list[str]


class OutputQuestion(BaseModel):
    question_text: str
    options: list[OutputOption] | None = None
    answer_key: str | None = None
    accepted_answers: list[str] | None = None
    unit: str | None = None
    rubric: str | None = None
    keywords: list[OutputKeyword] | None = None
    explanation: str
    bloom_level: str | None = None
    source_chunk: int
    source_quote: str


class GenerationOutput(BaseModel):
    questions: list[OutputQuestion]
    notes: str | None = None


TYPE_LABELS = {
    QuestionType.MULTIPLE_CHOICE: "pilihan ganda",
    QuestionType.TRUE_FALSE: "benar/salah",
    QuestionType.SHORT_ANSWER: "jawaban singkat",
    QuestionType.ESSAY: "esai (uraian)",
}
DIFFICULTY_TEXT = {
    Difficulty.EASY: "mengingat fakta atau definisi yang tertulis langsung di konteks",
    Difficulty.MEDIUM: (
        "memahami atau menerapkan konsep, misalnya menjelaskan hubungan, membandingkan, "
        "atau memakai konsep pada kasus sederhana"
    ),
    Difficulty.HARD: "menganalisis atau menyelesaikan masalah yang memerlukan beberapa langkah",
}
BLOOM_BY_DIFFICULTY = {
    Difficulty.EASY: "remember dan understand",
    Difficulty.MEDIUM: "understand dan apply",
    Difficulty.HARD: "apply dan analyze",
}
TYPE_FIELDS = {
    QuestionType.MULTIPLE_CHOICE: (
        '"options" berisi tepat 4 item {position 1-4, content, is_correct} dengan tepat satu is_correct true; '
        '"answer_key", "accepted_answers", "rubric", dan "keywords" null.'
    ),
    QuestionType.TRUE_FALSE: (
        '"options" null; "answer_key" bernilai "true" bila pernyataan benar atau "false" bila salah; '
        '"accepted_answers", "rubric", dan "keywords" null.'
    ),
    QuestionType.SHORT_ANSWER: (
        f'"options" null; "answer_key" berisi jawaban singkat (paling banyak {SHORT_ANSWER_MAX_WORDS} kata); '
        '"accepted_answers" opsional: berisi penulisan lain dari jawaban yang sama (boleh lebih dari satu dan '
        f'boleh lebih dari {SHORT_ANSWER_MAX_WORDS} kata), atau [] bila jawabannya hanya satu bentuk; '
        '"unit" berisi satuan jawaban angka (mis. "s", "m/s", "m/s^2") atau null; "rubric" dan "keywords" null.'
    ),
    QuestionType.ESSAY: (
        '"options" dan "accepted_answers" null; "answer_key" berisi jawaban model; "rubric" berisi pedoman '
        'penskoran; "keywords" berisi kata kunci jawaban model, masing-masing {keyword, synonyms}.'
    ),
}
TYPE_RULES = {
    QuestionType.MULTIPLE_CHOICE: [
        "Tepat 4 pilihan, tepat 1 benar.",
        "Pengecoh masuk akal, setara jenisnya dengan kunci, tetapi jelas salah menurut konteks.",
        "Panjang semua pilihan seimbang; kunci tidak boleh paling panjang atau paling rinci sendiri.",
        'Jangan memakai "semua benar", "semua salah", atau "A dan B benar".',
        "Pilihan berupa angka diurutkan dari kecil ke besar.",
        "Kata yang berulang di setiap pilihan dipindahkan ke pertanyaan.",
        "Sebarkan posisi jawaban benar, jangan selalu di posisi yang sama.",
    ],
    QuestionType.TRUE_FALSE: [
        "Berupa satu pernyataan dengan satu gagasan, bukan kalimat tanya.",
        "Jangan memakai kata mutlak: selalu, tidak pernah, semua, tidak ada.",
        "Campurkan pernyataan yang benar dan yang salah.",
    ],
    QuestionType.SHORT_ANSWER: [
        "Berupa kalimat tanya, atau kalimat pernyataan dengan bagian rumpang.",
        (
            "Jawaban hanya satu yang mungkin benar, berupa kata, frasa, angka, atau simbol, "
            f"paling banyak {SHORT_ANSWER_MAX_WORDS} kata."
        ),
        (
            "Utamakan soal yang jawabannya pasti: satu istilah, nama, atau angka yang jelas, sehingga jawaban lain "
            "otomatis salah. Hindari soal yang bisa dijawab dengan berbagai frasa atau kalimat (alasan, syarat, "
            "penjelasan, ciri); jenis itu lebih cocok untuk esai. Soal yang memerlukan jawaban alternatif hanya "
            "dibuat bila konteks tidak memungkinkan soal dengan jawaban pasti."
        ),
        (
            'Jangan memakai kata tanya "bagaimana", "mengapa", atau "kenapa" karena jawabannya bisa bermacam-macam. '
            'Kata tanya harus sesuai jenis jawaban: "berapa" hanya untuk jawaban berupa angka; untuk istilah atau '
            'sifat pakai "apa", "disebut apa", atau "apa nama". Tanyakan hal yang bisa dijawab langsung, bukan '
            "pertanyaan berputar yang menjelaskan rumus dengan kalimat panjang."
        ),
        (
            'Jawaban angka: "answer_key" berisi angkanya saja (desimal memakai koma, mis. "2,5") dan "unit" berisi '
            'satuannya (mis. "s", "m/s", "m/s^2"), atau null bila tidak bersatuan. Jangan menulis petunjuk satuan '
            'di soal; sistem menambahkan "(tulis beserta satuannya)" atau "(dalam <satuan>)" sendiri. Bila satuannya '
            'bisa diketik biasa, "accepted_answers" boleh berisi angka dengan nama satuan lengkap (mis. "3 detik") '
            "tetapi tidak boleh berisi angka tanpa satuan, karena jawaban tanpa satuan dinilai salah."
        ),
        (
            "Jangan membuat soal isian singkat yang jawabannya berupa rumus, ekspresi, atau memuat simbol dan huruf "
            "Yunani, pangkat, akar, derajat, atau fungsi trigonometri (mis. v0 cos θ, √2, x², 30°), baik ditulis "
            "dengan simbol maupun dieja (theta, akar, pangkat). Jawaban harus berupa kata, istilah, atau angka "
            "(dengan satuan biasa bila ada) yang mudah diketik. Konsep seperti itu lebih cocok dibuat sebagai "
            "pilihan ganda atau esai."
        ),
        (
            "Setiap soal dalam satu permintaan harus memiliki kunci jawaban yang berbeda, kecuali jawaban berupa "
            "angka."
        ),
        (
            '"accepted_answers" bersifat opsional dan hanya memuat bentuk lain dari jawaban yang sama yang harus '
            "dinilai benar: istilah bahasa Inggris atau Indonesia, penulisan lain (spasi, tanda hubung, angka dengan "
            "atau tanpa satuan), atau bentuk singular/plural. Isi [] bila jawabannya hanya satu bentuk; boleh lebih "
            "dari satu bila memang ada. Jangan memasukkan jawaban yang berbeda makna, sekadar mirip, atau tambahan "
            'kata/satuan yang tidak masuk akal (mis. "positif s").'
        ),
        (
            'Bila kunci berupa singkatan atau akronim, kepanjangannya WAJIB ada di "accepted_answers" walaupun '
            f"lebih dari {SHORT_ANSWER_MAX_WORDS} kata; bila kunci berupa istilah panjang yang punya singkatan "
            'baku, singkatannya juga dimasukkan. Jangan mengulang "answer_key" di "accepted_answers".'
        ),
    ],
    QuestionType.ESSAY: [
        "Pertanyaan menuntut uraian (jelaskan, bandingkan, uraikan, analisis), bukan jawaban satu kata.",
        (
            "Esai selalu soal konsep, bukan soal hitungan. Pertanyaan, jawaban model, dan kata kunci tidak boleh "
            "memuat rumus, persamaan, atau simbol (mis. =, ^, akar, huruf Yunani) karena jawaban diketik dengan "
            "keyboard biasa. Tanyakan makna, sebab-akibat, perbandingan, atau penerapan konsep dengan kata-kata, "
            'mis. "jelaskan mengapa kecepatan horizontal tetap" bukan "turunkan rumus jarak tempuh".'
        ),
        "Batasan jawaban jelas, misalnya jumlah poin atau aspek yang harus dibahas.",
        '"answer_key" berisi jawaban model yang lengkap menurut konteks.',
        '"rubric" berisi poin-poin yang harus ada dalam jawaban beserta bobotnya (total 100).',
        (
            '"keywords" berisi 3-8 kata kunci (istilah atau frasa pendek 1-3 kata) yang wajib muncul dalam '
            'jawaban yang benar. "synonyms" berisi padanan yang juga dianggap menyebut kata kunci itu: sinonim, '
            "istilah bahasa Inggris atau Indonesia, singkatan atau kepanjangannya, bentuk kata lain "
            '(mis. "unik" dan "keunikan"), dan ungkapan sehari-hari yang biasa ditulis mahasiswa '
            '(mis. "mendatar" untuk "horizontal", "waktu yang sama" untuk "bersamaan"); [] bila tidak ada. '
            "Sinonim harus berbeda kata dari kata kuncinya, bukan frasa yang memuat kata kunci itu."
        ),
    ],
}
GENERAL_RULES = [
    (
        "Jangan memakai pengetahuan di luar konteks. Bila konteks tidak cukup untuk {count} soal yang baik, "
        'buat lebih sedikit dan jelaskan alasannya di "notes".'
    ),
    "Jangan membuat soal dari latihan, daftar pustaka, atau informasi administratif.",
    (
        "Gunakan Bahasa Indonesia baku yang mudah dipahami walaupun konteks berbahasa Inggris. "
        "Istilah teknis tetap dalam bahasa aslinya. Jangan memakai bahasa daerah."
    ),
    (
        "Tulis seperti dosen yang menyusun soal untuk mahasiswanya sendiri: kalimat pendek dan langsung ke inti "
        "(sebaiknya kurang dari 25 kata per kalimat), kata-kata yang umum dipakai, dan mudah dipahami sekali baca. "
        "Hindari kalimat berbelit, tumpukan kata benda, gaya terjemahan, dan ungkapan kaku seperti "
        '"manakah pernyataan berikut yang paling tepat menggambarkan", "dalam konteks", "berdasarkan prinsip", '
        '"secara fundamental", "signifikan", atau "esensial".'
    ),
    (
        "Bila soal menyangkut rumus atau persamaan, tuliskan persamaannya langsung di soal "
        '(mis. "h = 20t − 5t^2") lalu tanyakan hal yang jelas, jangan menjelaskan persamaan dengan kalimat panjang.'
    ),
    (
        "Tulis rumus dengan notasi teks biasa: pangkat memakai ^ (10^2, x^{{n+1}}, 10^-19), indeks bawah memakai _ "
        "(v_0, v_{{maks}}), pecahan memakai / dengan tanda kurung bila perlu, dan simbol Unicode (θ, π, √, ×, °, Δ, "
        "≤, ≈). Jangan memakai LaTeX seperti \\frac atau $...$."
    ),
    (
        "Setiap soal berdiri sendiri: jangan bergantung pada soal lain dan jangan memakai frasa seperti "
        '"menurut materi", "menurut konteks", "pada slide", atau "pada contoh tersebut". '
        "Bila soal memerlukan data atau potongan kode, tuliskan lengkap di dalam soal."
    ),
    (
        "Soal ditampilkan TANPA gambar, diagram, grafik, atau tabel. Jangan pernah merujuk ke gambar, "
        "ilustrasi, diagram, grafik, bagan, tabel, atau visualisasi (mis. \"perhatikan gambar\", "
        '"berdasarkan ilustrasi", "pada diagram", "di dalam tabel", "yang ditunjukkan/didemonstrasikan"). '
        "Bila informasi dari gambar atau tabel dipakai, tuliskan isinya langsung di soal sebagai pernyataan atau data."
    ),
    "Pertanyaan jelas, tegas, dan hanya menanyakan satu hal.",
    "Jangan memakai negatif ganda.",
    "Jangan membocorkan jawaban, baik di soal itu sendiri maupun di soal lain.",
    (
        "Jangan membuat dua soal yang menanyakan hal yang sama. Pilih fakta, konsep, atau bagian konteks secara "
        "acak dan merata dari seluruh konteks, jangan selalu dari bagian awal atau dari hal yang paling menonjol."
    ),
    (
        "Bila soal melibatkan perhitungan atau keluaran kode, hitung atau telusuri ulang langkah demi langkah "
        'sebelum menetapkan kunci, dan tulis langkahnya di "explanation".'
    ),
    (
        "Teks berawalan [Deskripsi gambar] adalah uraian gambar pada materi; isinya boleh dipakai sebagai fakta, "
        "tetapi soal tidak boleh menyebut bahwa informasinya berasal dari gambar."
    ),
    (
        "Untuk soal perhitungan, konversi, atau penerapan rumus dan prosedur, JANGAN menyalin angka dari contoh "
        "yang ada di konteks. Pakai angka baru yang berbeda tetapi tetap sah menurut aturan di konteks "
        '(mis. masih dalam rentang jumlah bit yang dibahas). Pada soal seperti ini "source_quote" berisi aturan, '
        'rumus, atau langkah dari konteks yang dipakai, bukan contoh angkanya, dan "explanation" wajib memuat '
        "langkah hitung lengkap sampai kunci jawaban. Soal konsep tanpa perhitungan tetap seperti biasa."
    ),
    (
        "Ikuti jenis soal di PEMBAGIAN KONTEKS. Jenis hitungan: soal perhitungan sejenis dengan contoh di "
        "konteks tetapi dengan angka baru (mis. kecepatan awal, sudut, atau ketinggian lain); hanya konstanta "
        "baku (mis. g = 10 m/s^2 atau 9,8 m/s^2) yang boleh sama dengan konteks. Bila konteks itu tidak memuat "
        "rumus atau prosedur yang bisa dihitung, buat soal konsep. Jenis konsep: soal pemahaman tanpa "
        "perhitungan, mis. pengertian, ciri, sebab-akibat, perbandingan, atau penerapan konsep pada situasi "
        "sehari-hari; jangan menyamarkan soal hitungan sebagai soal konsep."
    ),
]
EXAMPLE_CONTEXT = (
    "Primary key adalah atribut atau kumpulan atribut yang nilainya unik untuk setiap baris dalam tabel. "
    "DBMS (Database Management System) menolak penyisipan baris yang nilai primary key-nya sudah ada. Foreign key adalah atribut pada satu tabel "
    "yang merujuk ke primary key tabel lain; nilainya boleh berulang. Fungsi agregat AVG menghitung rata-rata "
    "nilai sebuah kolom."
)
EXAMPLES = {
    QuestionType.MULTIPLE_CHOICE: {
        "question_text": (
            "Tabel Mahasiswa memakai NIM sebagai primary key. Apa yang terjadi bila pengguna menyisipkan "
            "baris baru dengan NIM yang sudah ada?"
        ),
        "options": [
            {"position": 1, "content": "Baris baru disimpan dengan indeks yang berbeda", "is_correct": False},
            {"position": 2, "content": "Baris baru ditolak karena melanggar keunikan", "is_correct": True},
            {"position": 3, "content": "Baris lama ditimpa oleh baris yang baru", "is_correct": False},
            {"position": 4, "content": "Baris baru disimpan dengan NIM yang dikosongkan", "is_correct": False},
        ],
        "answer_key": None,
        "accepted_answers": None,
        "rubric": None,
        "keywords": None,
        "explanation": "Nilai primary key harus unik, sehingga DBMS menolak baris dengan NIM yang sudah ada.",
        "bloom_level": "understand",
        "source_chunk": 1,
        "source_quote": "menolak penyisipan baris yang nilai primary key-nya sudah ada.",
    },
    QuestionType.TRUE_FALSE: {
        "question_text": "Nilai foreign key pada sebuah tabel boleh muncul di lebih dari satu baris.",
        "options": None,
        "answer_key": "true",
        "accepted_answers": None,
        "rubric": None,
        "keywords": None,
        "explanation": "Foreign key merujuk ke primary key tabel lain dan nilainya boleh berulang.",
        "bloom_level": "understand",
        "source_chunk": 1,
        "source_quote": "nilainya boleh berulang",
    },
    QuestionType.SHORT_ANSWER: {
        "question_text": (
            "Perangkat lunak yang menolak penyisipan baris bila nilai primary key-nya sudah ada di tabel "
            "disebut apa? Tuliskan singkatannya."
        ),
        "options": None,
        "answer_key": "DBMS",
        "accepted_answers": ["Database Management System", "Sistem Manajemen Basis Data"],
        "rubric": None,
        "keywords": None,
        "explanation": "DBMS (Database Management System) menolak baris yang melanggar keunikan primary key.",
        "bloom_level": "remember",
        "source_chunk": 1,
        "source_quote": "DBMS (Database Management System) menolak penyisipan baris yang nilai primary key-nya sudah ada.",
    },
    QuestionType.ESSAY: {
        "question_text": (
            "Jelaskan perbedaan primary key dan foreign key dari segi keunikan nilainya, lalu berikan satu "
            "contoh dua tabel yang dihubungkan oleh keduanya."
        ),
        "options": None,
        "answer_key": (
            "Primary key bernilai unik untuk setiap baris sehingga dipakai untuk mengidentifikasi baris, "
            "sedangkan foreign key merujuk ke primary key tabel lain dan nilainya boleh berulang. Contoh: tabel "
            "Mahasiswa dengan primary key NIM dan tabel KRS yang memiliki kolom NIM sebagai foreign key, sehingga "
            "satu mahasiswa dapat muncul di banyak baris KRS."
        ),
        "accepted_answers": None,
        "rubric": (
            "1. Menjelaskan bahwa primary key unik untuk setiap baris (30)\n"
            "2. Menjelaskan bahwa foreign key merujuk ke primary key tabel lain dan boleh berulang (30)\n"
            "3. Memberikan contoh dua tabel dengan relasi yang tepat (40)"
        ),
        "keywords": [
            {"keyword": "primary key", "synonyms": ["kunci primer", "PK"]},
            {"keyword": "unik", "synonyms": ["keunikan", "tidak boleh sama", "unique"]},
            {"keyword": "foreign key", "synonyms": ["kunci tamu", "kunci asing", "FK"]},
            {"keyword": "merujuk", "synonyms": ["mereferensikan", "mengacu", "referensi"]},
            {"keyword": "berulang", "synonyms": ["boleh sama", "duplikat"]},
        ],
        "explanation": "Jawaban memuat sifat keunikan kedua jenis key dan contoh relasinya.",
        "bloom_level": "understand",
        "source_chunk": 1,
        "source_quote": (
            "Foreign key adalah atribut pada satu tabel yang merujuk ke primary key tabel lain; "
            "nilainya boleh berulang."
        ),
    },
}


def _format_context(chunks: list[dict]) -> str:
    blocks = []
    for i, chunk in enumerate(chunks, 1):
        page = f" (halaman {chunk['page']})" if chunk["page"] else ""
        blocks.append(f"[{i}]{page}\n{chunk['content']}")
    return "\n\n".join(blocks)


def _format_block(question_type: QuestionType, count: int) -> str:
    return "\n".join(
        [
            "FORMAT KELUARAN",
            "Kembalikan JSON sesuai skema dengan field berikut untuk setiap soal:",
            '- "question_text": teks soal.',
            f"- {TYPE_FIELDS[question_type]}",
            '- "explanation": alasan singkat mengapa kunci jawaban benar.',
            '- "bloom_level": remember, understand, apply, analyze, evaluate, atau create.',
            '- "source_chunk": nomor konteks [n] yang menjadi sumber soal.',
            (
                '- "source_quote": kutipan persis dari konteks tersebut (salin apa adanya, tanpa diterjemahkan) '
                "yang mendukung kunci jawaban."
            ),
            f'"notes" diisi bila soal yang dibuat kurang dari {count}; selain itu null.',
        ]
    )


def build_prompt(
    *,
    course: str,
    material: str,
    topics: list[str],
    question_type: QuestionType,
    difficulty: Difficulty,
    bloom_level: BloomLevel | None,
    count: int,
    chunks: list[dict],
    existing: list[str],
    focus: list[tuple[int, str]],
) -> str:
    label = TYPE_LABELS[question_type]
    bloom = (
        f'Semua soal menguji level {bloom_level.value}. Isi "bloom_level" sesuai level yang benar-benar diuji oleh soal.'
        if bloom_level
        else (
            f"Untuk tingkat kesulitan {difficulty.value}, utamakan level {BLOOM_BY_DIFFICULTY[difficulty]}. "
            'Isi "bloom_level" sesuai level yang benar-benar diuji oleh soal.'
        )
    )
    example = json.dumps({"questions": [EXAMPLES[question_type]], "notes": None}, ensure_ascii=False, indent=2)
    parts = [
        f"Anda adalah dosen ahli mata kuliah {course} yang menyusun soal ujian untuk mahasiswa.",
        "TUGAS\n"
        f"Buat tepat {count} soal {label} dari materi \"{material}\" (topik: {'; '.join(topics)}) "
        "berdasarkan HANYA konteks di bawah. "
        f"Tingkat kesulitan: {difficulty.value} ({DIFFICULTY_TEXT[difficulty]}).",
        "ATURAN UMUM\n"
        + "\n".join(f"{i}. {rule.format(count=count)}" for i, rule in enumerate(GENERAL_RULES, 1)),
        f"ATURAN {label.upper()}\n" + "\n".join(f"- {rule}" for rule in TYPE_RULES[question_type]),
        "LEVEL BLOOM\n" + bloom,
        "CONTOH\nContoh berikut berasal dari materi lain dan hanya menunjukkan bentuk serta mutu yang diharapkan; "
        "jangan memakai isinya.\n"
        f"Konteks contoh:\n[1] (halaman 3)\n{EXAMPLE_CONTEXT}\n"
        f"Soal contoh:\n{example}",
    ]
    if existing:
        parts.append(
            "SOAL YANG SUDAH ADA\n"
            "Soal berikut sudah ada di bank soal atau hasil generasi sebelumnya. Jangan membuat soal yang "
            "menanyakan hal yang sama walaupun kalimatnya berbeda; pilih konsep, fakta, atau bagian konteks lain.\n"
            + "\n".join(f"- {text}" for text in existing)
        )
    parts.append(
        "PEMBAGIAN KONTEKS\n"
        + "\n".join(f"- Soal {i} dibuat dari konteks [{n}], jenis {kind}." for i, (n, kind) in enumerate(focus, 1))
        + "\nAmbil fakta atau konsep yang khas dari konteks itu, bukan gagasan umum yang juga muncul di banyak "
        "bagian materi."
    )
    parts.append("KONTEKS\n" + _format_context(chunks))
    parts.append(_format_block(question_type, count))
    return "\n\n".join(parts)
