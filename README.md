# ExamManager

Aplikasi web pembuatan soal ujian otomatis berbasis LLM dan RAG (Proyek Akhir D4 Teknik Informatika PENS). Dosen mengunggah materi kuliah, sistem memecahnya menjadi topik dan chunk, lalu soal dibuat dari topik tersebut dan ditinjau dosen sebelum masuk bank soal.

## Struktur repo

| Folder | Isi |
|---|---|
| `server/` | API FastAPI (modular monolith per domain), SQLAlchemy, Alembic, pytest |
| `client/` | Frontend Vite + React + TypeScript + Tailwind, Vitest |
| `docs/` | Dokumen sumber kebenaran: mulai dari `PROJECT_CONTEXT.md` |
| `notebooks/` | Eksperimen PoC (tidak dipakai oleh `server/`) |

Arsitektur dan alasan keputusan: `docs/SYSTEM_ARCHITECTURE.md` dan `docs/PROJECT_DECISIONS.md`.

## Konfigurasi

Salin `.env.example` menjadi `.env` di root repo lalu isi nilainya. `JWT_SECRET_KEY` wajib diisi (minimal 32 karakter). `LLM_API_KEY` dan `LLM_MODELS` diperlukan untuk segmentasi topik, deskripsi gambar, generasi, dan penilaian esai; `LLM_API_KEY_2` dan `LLM_GRADING_MODELS` opsional (D-61).

## Menjalankan dengan Docker

```bash
docker compose up -d --build
```

- Frontend: `http://localhost:3000`
- API: `http://localhost:8000` (dokumentasi interaktif di `/docs`)

Migration dijalankan otomatis saat container `api` mulai.

## Pengembangan lokal

Prasyarat: Python 3.12, Node.js 22 + pnpm, PostgreSQL 16 (bisa memakai `docker compose up -d postgres`), dan LibreOffice (`soffice`) untuk pratinjau materi non-PDF.

Backend (dari `server/`):

```bash
python -m venv .venv
source .venv/Scripts/activate # Git Bash di Windows; Linux/macOS: source .venv/bin/activate
pip install -r requirements-dev.txt
alembic upgrade head
python -m app.seed            # data demo, termasuk akun admin
uvicorn app.main:app --reload
```

Frontend (dari `client/`):

```bash
pnpm install
pnpm dev                      # http://localhost:5173
```

## Pengujian

| Perintah | Lokasi | Keterangan |
|---|---|---|
| `python -m pytest` | `server/` | Memakai database `<POSTGRES_DB>_test` yang dibuat dan direset otomatis; LLM selalu di-mock |
| `pnpm test` | `client/` | Tes Vitest |
| `pnpm typecheck` | `client/` | Pemeriksaan TypeScript |

## Perintah lain

- `python -m app.seed --only users courses`: seed sebagian tabel.
- `python -m app.seed_physics`: data kecil untuk uji end-to-end (departemen DTIK + 4 program studi, 1 admin, 1 dosen, mata kuliah Fisika, kelas A dan B pada periode berjalan, masing-masing 5 mahasiswa; kelas B gabungan dua prodi).
- `python -m app.materials.cli <file> --out <folder>`: menjalankan pipeline materi (ekstraksi → segmentasi → chunking) tanpa database.
