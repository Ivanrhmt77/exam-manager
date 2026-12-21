# ExamManager — Project Context

> Titik awal bagi developer atau AI yang baru masuk. Baca dokumen ini dahulu, lalu dokumen lain sesuai kebutuhan (peta dokumen di §12). Versi sebelumnya diarsipkan di `docs/archive/PROJECT_CONTEXT.v1.md`.

## 1. Deskripsi proyek

**ExamManager** adalah aplikasi web untuk membantu dosen mengelola materi kuliah dan membuat soal ujian secara otomatis dengan **LLM** dan **RAG** (Retrieval-Augmented Generation). Dosen mengunggah materi; sistem mengekstrak teks, membaginya menjadi topik dan potongan teks (chunk), lalu menghasilkan soal dari konteks topik yang dipilih. **Dosen selalu meninjau** hasilnya (terima, edit, tolak) sebelum soal masuk ke bank soal.

- **Judul Proyek Akhir:** Rancang Bangun Sistem Pembuatan Soal Ujian Otomatis Berbasis LLM dan RAG (D4 Teknik Informatika, PENS).
- **Jenis:** aplikasi web, modular monolith. Satu mesin, Docker Compose.
- Admin mengelola data pengguna dan akademik (dosen, mahasiswa, mata kuliah, kelas).

## 2. Tujuan

1. Mengurangi beban dosen dalam menyusun soal ujian.
2. Mengelola materi per mata kuliah dan per topik.
3. Menghasilkan soal otomatis yang relevan dengan materi yang diajarkan.
4. Menyediakan bank soal (soal AI dan manual).
5. Menjaga kendali dosen (human-in-the-loop).
6. Menyediakan data eksperimen untuk evaluasi penelitian (Bab 4): perbandingan strategi retrieval, tingkat penerimaan soal.

## 3. Aktor dan hak akses

| Aktor | Dapat | Tidak dapat |
|---|---|---|
| **Admin** | Kelola akun dosen/mahasiswa (tambah, ubah, aktif/nonaktif, reset password, hapus); mata kuliah; penugasan dosen; kelas; peserta kelas; profil sendiri | Melihat/mengelola materi, topik, soal dosen; rencana D-46: tidak melihat ujian dan nilai |
| **Dosen** | Pada mata kuliah yang ditugaskan: unggah materi, lihat status pemrosesan, kelola topik, generasi soal, review, kelola bank soal; lihat kelas sendiri; profil | Mengelola akun/mata kuliah; mengakses mata kuliah atau konten dosen lain |
| **Mahasiswa** | Login, ganti password, profil, melihat kelasnya | Semua fitur dosen/admin. Tahap Ujian (D-46): mengerjakan ujian online kelasnya dan melihat hasil setelah semua jawabannya dinilai (D-55) |

Tidak ada registrasi mandiri; akun dibuat admin dengan password awal dan `must_change_password`. Login hanya dengan email + password.

## 4. Fitur dan scope MVP

Ringkasan; daftar lengkap dengan ID di [`FEATURE_SCOPE.md`](FEATURE_SCOPE.md).

**Core MVP:** autentikasi dan RBAC; admin user/mata kuliah/kelas; manajemen materi (PDF, DOCX, PPTX, TXT); pemrosesan dokumen (ekstraksi, segmentasi topik, chunking); koreksi topik; generasi soal (4 tipe: pilihan ganda, benar/salah, isian singkat, esai); review; bank soal.

**Pendukung (bila waktu cukup):** dashboard, profil, pelengkap kecil.

**Tahap Ujian (D-46, D-47; M8–M10 selesai):** paket soal yang dapat dipakai ulang dari bank soal (manual atau otomatis berdasarkan distribusi topik, tipe, kesulitan), ujian yang dibuat dari paket dengan jadwal dan kelas peserta, unduh naskah PDF/DOCX dengan template institusi, ujian online mahasiswa, penilaian otomatis (PG/BS dengan kunci, isian singkat dengan jawaban alternatif dan toleransi salah ketik, esai dengan kata kunci + LLM skor 0–5 mengikuti PA Salsabilla sebagai usulan, D-55) yang ditinjau dosen, rekap nilai (CSV), dan nilai yang terbit otomatis setelah ditinjau.

**Ditunda (Tahap 2):** penyusunan paket otomatis, statistik nilai lanjutan, acak soal, regenerate per soal, feed aktivitas, notifikasi, pencarian global, distribusi Bloom.

**Tidak dikerjakan:** registrasi mandiri, refresh token, Redis/RQ, Qdrant/MinIO, LangChain, multi-provider LLM, OCR, `.ppt/.doc`, realtime, mobile, multi-tenant.

## 5. Proses bisnis utama

```mermaid
flowchart LR
    A["Admin menyiapkan<br/>akun, mata kuliah, kelas"] --> B["Dosen mengunggah materi"]
    B --> C["Sistem memproses:<br/>ekstraksi, topik, chunk"]
    C --> D["Dosen memeriksa/mengoreksi topik"]
    D --> E["Dosen meminta generasi soal"]
    E --> F["Sistem mengambil konteks (RAG)<br/>dan memanggil LLM"]
    F --> G["Dosen mereview kandidat"]
    G --> H[("Bank soal")]
```

Detail langkah: [`SYSTEM_FLOW.md`](SYSTEM_FLOW.md).

## 6. Pendekatan AI dan RAG

- **Indeks dibuat sekali saat unggah:** ekstraksi → segmentasi topik → deskripsi gambar → chunking. Tidak diulang tiap generasi.
- **Segmentasi topik** bertingkat: penomoran judul → daftar topik/outline + LLM → LLM penuh.
- **Retrieval berbasis topik:** chunk dari topik terpilih, yang paling jarang dipakai lebih dahulu. Tanpa embedding atau pencarian vektor (D-33): di PoC-2 mode vektor tidak memberi perbedaan terukur.
- **Prompt** dibentuk backend dari parameter, kaidah penulisan soal, dan konteks; model dilarang memakai pengetahuan di luar konteks. Keluaran JSON terstruktur dan divalidasi per tipe.
- **Human-in-the-loop:** AI menulis ke tabel staging (`generated_questions`); hanya soal yang diterima dosen disalin ke `questions`.

Detail: SYSTEM_ARCHITECTURE bagian RAG Pipeline.

## 7. Stack final

| Lapisan | Pilihan |
|---|---|
| Frontend | Vite + React 19 + TypeScript + React Router + Tailwind CSS 4 + komponen shadcn/base-ui (repo) + axios |
| Backend | Python 3.12 + FastAPI (modular monolith) + SQLAlchemy 2 (sinkron) + Alembic + Pydantic v2 |
| Database | PostgreSQL 16 (`postgres:16`) |
| Auth | JWT access token saja (8 jam), argon2, tanpa refresh token/Redis |
| Proses latar | FastAPI `BackgroundTasks` + status di DB (tanpa worker/Redis/RQ) |
| File | Disk lokal + Docker volume |
| LLM | Satu provider lewat SDK langsung (Google Gemini, D-26); tanpa embedding (D-33) |
| Dokumen | `pdfminer.six`, `pypdf`, python-docx, python-pptx |
| Pengujian | pytest; LLM selalu di-mock |
| Deploy | Docker Compose: `postgres`, `api`, `client` |

Alasan setiap pilihan: [`PROJECT_DECISIONS.md`](PROJECT_DECISIONS.md).

## 8. Prinsip arsitektur

1. **Sederhana dahulu.** Tidak ada abstraksi, layer, atau dependency tanpa alasan nyata.
2. **Modul per domain**, bukan per tipe teknis. CRUD langsung di router; `service`/pipeline hanya untuk logika multi-langkah.
3. **Keamanan di backend.** Role dan akses mata kuliah diperiksa di server; frontend hanya kenyamanan.
4. **State proses ada di database** (status materi/generasi) dan dipantau lewat polling.
5. **Satu sumber kebenaran per hal:** skema = `DATABASE_DESIGN.dbml`; scope = `FEATURE_SCOPE.md`; keputusan = `PROJECT_DECISIONS.md`.
6. **Jejak eksperimen:** mode retrieval, chunk konteks, model, versi prompt, dan status review disimpan.

## 9. Prinsip database

- PK **UUID**; kolom enum **VARCHAR + CHECK**; timestamp `timestamptz`.
- **Hard delete** dengan FK di level database: CASCADE untuk komposisi, SET NULL untuk atribusi, RESTRICT untuk mata kuliah yang masih punya materi/soal dan untuk dosen yang masih punya konten.
- Perubahan skema **selalu lewat migration Alembic**; model ORM harus sama dengan skema.
- Konten (materi, topik, soal) **pribadi per dosen** di dalam mata kuliah; akses mensyaratkan kepemilikan dan penugasan di `user_courses`.
- Tidak membuat tabel untuk fitur yang ditunda.

## 10. Pedoman pengembangan

- Pahami struktur dan baca kode yang ada sebelum mengubah; pertahankan yang masih layak.
- Kerjakan satu fitur **end-to-end** (DB → API → UI → tes), lalu uji sebelum lanjut. Tidak ada implementasi placeholder yang dianggap selesai.
- Ikuti [`DEVELOPMENT_PLAN.md`](DEVELOPMENT_PLAN.md); jangan mengerjakan fitur Ditunda tanpa keputusan eksplisit.
- Tulis tes untuk auth/RBAC, validasi, dan logika pipeline; jangan memanggil LLM asli di tes.
- UI berbahasa Indonesia, mengikuti [`UI_DESIGN.md`](UI_DESIGN.md).
- Untuk fitur besar: jelaskan pemahaman, file yang akan berubah, pendekatan, dan dampak DB/dependency; tunggu persetujuan bila menyangkut arsitektur atau scope. Setelah selesai: ringkas perubahan, file, cara uji, dan sisa pekerjaan.
- Perbarui dokumen terkait ketika keputusan berubah (lihat `CLAUDE.md` di root repo).
- Jangan mengubah tujuan penelitian secara diam-diam; bila desain berbeda dari proposal, catat di PROJECT_DECISIONS §4.

## 11. Status implementasi (saat dokumen ditulis)

Sudah ada: autentikasi (login, ganti password), CRUD user/mata kuliah/penugasan/kelas di backend, 11 migration Alembic, halaman login di frontend (Next.js). Belum: refactor fondasi (M0–M2), eksperimen PoC (notebook, dimulai setelah M2), semua fitur materi, topik, generasi, bank soal; migrasi frontend ke Vite; perubahan migration pada [`DATABASE_DESIGN.md`](DATABASE_DESIGN.md) §14. Rincian kondisi awal: [`PROJECT_AUDIT.md`](PROJECT_AUDIT.md). Rencana: M0–M2, PoC-1, PoC-2, M3–M6, M7–M9 (DEVELOPMENT_PLAN, D-28).

## 12. Peta dokumentasi

| Dokumen | Isi | Baca bila |
|---|---|---|
| `PROJECT_CONTEXT.md` | Gambaran umum (ini) | selalu pertama |
| `FEATURE_SCOPE.md` | Fitur: Core / Pendukung / Ditunda / Tidak dikerjakan | menentukan apa yang boleh dikerjakan |
| `PROJECT_DECISIONS.md` | Keputusan D-01..D-29 dan asumsi A-01..A-16 | bertanya "kenapa begini?" |
| `SYSTEM_ARCHITECTURE.md` | Komponen, auth, pipeline, RAG, background, Docker | mengimplementasikan backend/infrastruktur |
| `SYSTEM_FLOW.md` | 11 alur proses | memahami perilaku fitur |
| `DATABASE_DESIGN.md` / `.dbml` | Skema final, migration, aturan integritas | menyentuh data |
| `UI_DESIGN.md` | Desain visual, halaman, navigasi | mengerjakan frontend |
| `DEVELOPMENT_PLAN.md` | Urutan fase, rencana PoC notebook, milestone M0–M11 | menentukan langkah berikutnya |
| `QUESTION_CRITERIA.md` | Kriteria kualitas soal dan prompt uji | menilai hasil generasi soal |
| `PROJECT_AUDIT.md` | Audit kondisi awal, pemetaan keputusan, validasi dokumen | memahami titik awal dan riwayat |
| `archive/` | Dokumen versi lama | butuh detail fitur Ditunda |

Aturan konflik: bila dokumen berbeda, urutan otoritas: `FEATURE_SCOPE` (apa) → `PROJECT_DECISIONS` (mengapa) → `DATABASE_DESIGN.dbml` (skema) → dokumen lain. Laporkan ketidakkonsistenan, jangan memilih diam-diam.

## 13. Asumsi yang belum dikonfirmasi

Daftar penuh A-01..A-16 di PROJECT_DECISIONS §3. Yang paling berdampak: A-13 (parameter chunk/segmentasi, ditetapkan di PoC-1), A-11 (satu proses uvicorn).
