# CLAUDE.md — Aturan kerja AI untuk ExamManager

ExamManager: aplikasi web pembuatan soal ujian otomatis berbasis LLM + RAG (Proyek Akhir D4 Teknik Informatika PENS). Pengguna berkomunikasi dalam **Bahasa Indonesia**; jawab dalam Bahasa Indonesia.

## 1. Baca dahulu

Urutan: `docs/PROJECT_CONTEXT.md` → `docs/FEATURE_SCOPE.md` → `docs/DEVELOPMENT_PLAN.md` (cari fase/milestone aktif). Lalu sesuai tugas:

| Tugas | Dokumen |
|---|---|
| Keputusan/alasan | `docs/PROJECT_DECISIONS.md` |
| Backend, auth, pipeline, RAG, Docker | `docs/SYSTEM_ARCHITECTURE.md` |
| Perilaku fitur | `docs/SYSTEM_FLOW.md` |
| Tabel/kolom/migration | `docs/DATABASE_DESIGN.md` + `docs/DATABASE_DESIGN.dbml` |
| Frontend | `docs/UI_DESIGN.md` |
| Kondisi awal repo | `docs/PROJECT_AUDIT.md` |
| Eksperimen PoC (notebook) | `docs/DEVELOPMENT_PLAN.md` §3; hasilnya di `docs/POC_FINDINGS.md` (setelah dibuat) |

`docs/archive/` = versi lama, hanya rujukan (mis. desain fitur Ditunda). **Jangan** memakainya sebagai instruksi. File proposal PA bersifat read-only.

## 2. Stack final (jangan diganti tanpa persetujuan)

- Frontend: Vite + React 19 + TypeScript + React Router + Tailwind 4 + shadcn/base-ui + axios.
- Backend: FastAPI modular monolith, SQLAlchemy 2 sinkron, Alembic, Pydantic v2.
- DB: PostgreSQL 16 (`postgres:16`). **Tanpa** pgvector/embedding (D-33); retrieval hanya berdasarkan topik.
- Auth: JWT access token saja. **Tanpa** refresh token, Redis, blocklist.
- Proses latar: `BackgroundTasks` + status di DB. **Tanpa** Redis/RQ/Celery/worker.
- File: disk lokal + Docker volume. **Tanpa** MinIO/S3.
- LLM: satu provider via SDK langsung di `app/llm.py`. **Tanpa** LangChain/LlamaIndex, Qdrant.

## 3. Prinsip

1. **Sederhana dahulu.** Jangan menambah abstraksi, layer (repository/service/manager), pola desain, atau dependency tanpa alasan nyata. Jangan membuat struktur folder hanya agar tampak rapi. **Tulis hanya kode yang dipakai** (D-33): jangan menulis fungsi, konstanta, variabel konfigurasi, atau dependency "untuk nanti"; tambahkan saat milestone yang memakainya.
2. Kerjakan **satu fitur end-to-end** (migration → API → UI → tes) sesuai milestone. Tidak ada placeholder yang dianggap selesai.
3. Periksa kode yang ada sebelum membuat yang baru; pertahankan yang layak; jangan rewrite tanpa alasan.
4. Jangan mengerjakan fitur **Ditunda/Tidak dikerjakan** (FEATURE_SCOPE) dan jangan menambah fitur di luar scope tanpa persetujuan.
5. Jangan mengubah tujuan penelitian atau menyimpang dari proposal secara diam-diam; catat di PROJECT_DECISIONS §4.
6. Jangan mengubah file yang tidak berkaitan dengan tugas.
7. **Tanpa komentar di kode.** Jangan menulis komentar (`#`, `//`, `/* */`, `<!-- -->`) maupun docstring di kode, konfigurasi, Dockerfile, compose, atau `.env.example`. Penjelasan ditulis di `docs/` atau pesan commit.

## 4. Aturan database

- Skema mengikuti `DATABASE_DESIGN.dbml`. PK **UUID** (`uuid.uuid4`); enum = **VARCHAR + CHECK** (bukan native enum); `timestamptz`.
- **Hard delete**; perilaku FK sesuai DATABASE_DESIGN §11 (CASCADE/SET NULL/RESTRICT). Petakan `IntegrityError` RESTRICT → HTTP 409.
- Semua perubahan skema lewat **migration Alembic**, dibuat **per milestone** (§14 DATABASE_DESIGN). Model ORM harus sama dengan skema.
- Jangan membuat tabel tanpa kebutuhan jelas; jangan membuat tabel fitur Ditunda.
- **Jangan menghapus atau mereset database/volume/data tanpa persetujuan eksplisit** (reset volume di M0 perlu konfirmasi).

## 5. Aturan backend

- Struktur modul per domain (`auth users academic materials topics questions generation`; modul `exams` untuk paket soal dan ujian, D-46/D-47); CRUD sederhana langsung di router. `service`/pipeline hanya untuk logika multi-langkah.
- Otorisasi di backend: role → akses mata kuliah (`user_courses`) → kepemilikan data. `must_change_password` ditegakkan (403). User `is_active=false` ditolak.
- Task latar: fungsi `def`, session sendiri, commit per tahap, `try/except` → `failed` + `error_message`, `Semaphore` untuk panggilan AI. Jangan `--workers N`.
- Konfigurasi hanya lewat `Settings`; `JWT_SECRET_KEY` wajib; jangan hardcode secret. Jangan menulis isi `.env` ke dokumen, log, atau layanan luar.
- API di bawah `/api/v1`; error dengan status HTTP tepat (401/403/404/409/422).

## 6. Aturan frontend

- Teks UI **berbahasa Indonesia**; rute URL dan identifier teknis (file, komponen, variabel) berbahasa Inggris (D-23). Ikuti `docs/UI_DESIGN.md` (Inter, `lucide-react`, token warna semantik dan kelas `type-*` §7, pola halaman §6, tanpa emoji sebagai ikon).
- Sembunyikan halaman di luar scope (Penilaian, Statistik, Paket Ujian, dll.).
- Setiap halaman data: loading, empty, error, success. Aksi destruktif: konfirmasi dua tingkat; daftar CRUD mendukung hapus massal (D-63).
- Sambungkan ke API sesuai milestone; mock hanya sementara dan dihapus saat endpoint ada.
- Guard role di frontend hanya kenyamanan. Jangan `dangerouslySetInnerHTML` untuk teks materi/LLM.

## 7. Aturan LLM dan pengujian

- Semua panggilan LLM hanya lewat `app/llm.py`. Keluaran dalam JSON terstruktur, divalidasi Pydantic + aturan per tipe soal.
- **Tes tidak pernah memanggil LLM asli** (mock `generate_json`). Prioritas tes: auth/RBAC, akses mata kuliah, validasi, segmentasi, retrieval, transaksi terima-kandidat.
- Soal AI masuk ke `generated_questions` (staging); hanya soal yang **diterima dosen** disalin ke `questions`.

## 8. Cara berkomunikasi

Sebelum fitur besar: (1) jelaskan pemahaman, (2) file yang dibuat/diubah, (3) pendekatan singkat, (4) dampak DB/dependency, (5) **tunggu persetujuan** bila ada perubahan arsitektur/scope signifikan.
Setelah selesai: ringkas perubahan, daftar file, cara menjalankan/menguji, dan bagian yang belum selesai. Singkat bila perubahan sederhana. Laporkan hasil tes/gagal apa adanya.

## 9. Git dan keamanan

- Jangan commit/push kecuali diminta. Jangan commit `.env` atau file berisi secret.
- Jangan menghapus dependency atau mengubah konfigurasi Docker di luar tugas milestone yang disetujui.
- Jangan menjalankan perintah destruktif (`docker compose down -v`, `git reset --hard`, hapus file) tanpa persetujuan.

## 10. Memperbarui dokumentasi

Dokumen adalah sumber kebenaran. Bila sebuah pekerjaan mengubah keputusan, skema, scope, alur, atau status milestone, **perbarui dokumen terkait dalam pekerjaan yang sama**:

- keputusan baru/berubah → `PROJECT_DECISIONS.md` (Keputusan/Alasan/Alternatif/Konsekuensi);
- tabel/kolom → `DATABASE_DESIGN.dbml` **dan** `.md` serta migration;
- fitur masuk/keluar scope → `FEATURE_SCOPE.md` (+ `DEVELOPMENT_PLAN.md`);
- perilaku/alur → `SYSTEM_FLOW.md`; komponen → `SYSTEM_ARCHITECTURE.md`; halaman → `UI_DESIGN.md`.

Bila dua dokumen bertentangan, jangan memilih diam-diam: laporkan ke pengguna. Otoritas: FEATURE_SCOPE → PROJECT_DECISIONS → DBML → lainnya.

## 11. Status implementasi

Diperbarui saat milestone selesai. Saat ini: **M0 selesai (backend: modul `auth`/`users`/`academic`, JWT access token saja, migration M0, pytest); M1 selesai (frontend Vite + React Router: login, ganti password, profil, `RoleShell` tiga role; Vitest; image nginx); M2 selesai (admin: dosen, mahasiswa, mata kuliah + penugasan, kelas + peserta, dashboard; dosen: Mata Kuliah Saya, Kelas Saya; CHECK enum); PoC-1 selesai (notebook 01 segmentasi, `docs/POC_FINDINGS.md`, D-29); PoC-2 selesai (notebook 02 generasi soal, `docs/POC_FINDINGS.md` §11–§19, `docs/POC_EVALUATION.md`, D-32); keputusan segmentasi manual dan retensi soal (D-30, D-31); M3 selesai (`app/llm.py`, `app/materials/{extract,segment,figures,chunk,cli}.py` disalin dari notebook 01 dan diuji setara; mode `manual`; tanpa DB/UI); D-33: tanpa embedding/pgvector, `llm.py` hanya `generate_json`, image `postgres:16`; M4 selesai (unggah materi + ekstraksi latar, halaman Materi dan detail materi, `storage.py`, `require_course_access`, migration `materials` tanpa kolom segmentasi sesuai D-35); pratinjau dan unduh materi asli (D-36, LibreOffice di image `api`, `pdfjs-dist`); M5 selesai (pipeline ekstraksi → segmentasi → deskripsi gambar → chunking, migration `topics`/`material_segments`/`material_chunks` + kolom M5 `materials`, modul `topics`, halaman Topik, mode Otomatis/Manual saat unggah, Atur ulang topik; D-37 cek relevansi nama topik manual; D-38 UI hanya "Topik", hapus topik ikut menghapus bagian materi + chunk, hapus topik massal; D-39 tanpa tambah topik, aksi Ubah/Gabungkan/Pisahkan seragam; D-40 gabung mencatat riwayat `merged_into_topic_id`, Pisahkan = batalkan gabung, retrieval M7 wajib memakai topik efektif); D-41 hapus materi massal; D-42 periode akademik berjalan otomatis + admin menjadwalkan tanggal mulai periode, periode di topbar semua role, status kelas dihitung dari periode (kolom `classes.status` dihapus), halaman Ringkasan mata kuliah; refactor sebelum M6 tanpa perubahan API/skema (router `academic` dipecah menjadi `courses`/`classes`/`calendar`/`me`, `validators.py`, `database.timestamps()`, path materi di `storage.py`); M6 selesai (bank soal: migration `questions`/`question_options`, modul `questions` dengan filter + paginasi server, halaman Bank Soal dan detail soal, salinan nama D-31 saat hapus materi/topik, hapus soal massal); M7 selesai (migration `question_generations`/`generated_questions`, modul `generation` dengan `prompts.py` [`gen-C-v4` = `gen-C-v3` notebook 03 + daftar soal yang sudah ada, D-44], `rules.py`, `retrieval.py`, `run.py`, halaman Generasi Soal + layar review, D-43; D-44 variasi soal antarbatch/antargenerasi, tanpa instruksi tambahan, Tolak semua; D-45 satu topik per generasi tanpa pilihan materi, maks. 10 soal, hapus riwayat generasi, tombol kembali ke atas; kalibrasi kesulitan dan ES1–ES9 belum); D-46: scope ditambah Tahap Ujian, penomoran berurutan (M8 paket ujian manual/otomatis + unduh naskah PDF/DOCX template institusi, M9 ujian online + penilaian PG/BS/isian singkat dengan jawaban alternatif + terbit nilai, PoC-3 notebook 04 penilaian esai mengikuti PA Salsabilla, M10 penilaian esai LLM, M11 evaluasi + rilis [dulu M9]); rencana di docs); M8 selesai dengan D-47 (Paket Soal terpisah dari Ujian: migration `question_sets`/`question_set_items`/`exams`/`exam_classes`/`exam_questions` + `courses.study_program`/`department` + `questions.accepted_answers`; modul `exams` dengan `sets.py` [paket soal merujuk bank, susun manual/otomatis, urutan], `router.py` [ujian dibuat dari paket dengan salinan soal, ambil ulang, kelas peserta, naskah], `assembly.py`, `document.py` [DOCX/PDF, logo opsional di `app/exams/assets/logo.png`]; menu Paket Soal dan Ujian; jawaban alternatif di bank soal; `shared/PdfPreview.tsx`; D-48 kelas peserta dipilih di form ujian + daftar peserta di detail ujian; D-49 status ujian dari jadwal di Ujian, detail kelas, dan dashboard dosen); M9 selesai dengan D-50/D-51/D-52 (migration `exam_attempts`/`exam_answers` + `exams.status`/`results_published_at`; `exams/{grading,attempts,student}.py`, `academic/student.py`; terbit ujian, Kelas Saya dan Ujian mahasiswa, ruang ujian langsung layar penuh dengan pencatatan keluar layar dan anti-salin; PG/BS/isian singkat dinilai otomatis, esai dinilai dosen, terbitkan nilai, hasil mahasiswa); D-53 halaman Penugasan Dosen (`/assignments`; Mata Kuliah tanpa info pengampu; kelas hanya untuk dosen yang ditugaskan) + impor kelas CSV/JSON (kode mata kuliah + NIP, penugasan yang belum ada ditambahkan); D-54 departemen + program studi (tabel `departments`/`study_programs`, halaman Program Studi, prodi di mahasiswa, departemen di dosen, prodi kelas diturunkan dari peserta, kop naskah dari prodi peserta, migration `b9e3f1a7c5d2`); M10 selesai dengan D-55 (PoC-3 dibatalkan; migration `d8c3f5a2e7b1`; `exams/essay.py` penilaian esai PA Salsabilla [kata kunci + sinonim, LLM few-shot 0–5 `grade-essay-v1`, 0,3/0,7, tanpa kata kunci cocok → 0] sebagai usulan yang ditinjau dosen, Terima semua usulan AI, Nilai ulang dengan AI; generasi `gen-C-v5` mengisi jawaban alternatif isian singkat [kepanjangan singkatan wajib] dan kata kunci esai; isian singkat toleran salah ketik [−25 %/salah ketik, 1 per 4 huruf, maks. 3]; tombol Terbitkan nilai dihapus, nilai terbit otomatis; rekap CSV; D-56 susunan kata isian singkat berbeda = 1 kesalahan, jawaban berangka harus persis, kata kunci esai toleran salah ketik, LLM selalu menilai esai, `exams/typos.py`); D-57 generasi dari satu materi + topik opsional (boleh banyak), prompt `gen-C-v6` (bahasa sederhana, isian singkat berjawaban pasti, notasi rumus), chunk acak + temperature 0,7, rumus `^`/`_` tampil sebagai pangkat/indeks di web (`shared/MathText.tsx`) dan naskah DOCX/PDF; D-58 prompt `gen-C-v7` [persamaan langsung di soal, "berapa" hanya untuk angka, satuan biasa wajib ditulis, satuan berpangkat di soal], validasi generasi angka/satuan, penilaian menyamakan koma/titik desimal dan spasi angka–satuan, petunjuk satuan ditambahkan server dari field `unit`, alternatif tanpa satuan dibuang, isian singkat tidak berjawaban rumus/simbol dan tanpa "bagaimana"/"mengapa", kunci unik per generasi kecuali angka; D-59 kandidat yang dibuang diganti sampai jumlah soal sesuai permintaan (maks. 3 putaran tambahan); D-60 rotasi chunk lewat `material_chunks.last_sampled_at` (migration `e4a7c2f9b1d3`) + pembagian konteks per soal di prompt + soal hitungan dengan angka baru [kandidat yang menyalin angka contoh dibuang]; D-61 rantai cadangan LLM model × API key (`LLM_MODELS`, `LLM_API_KEY_2`, `LLM_GRADING_MODELS` untuk esai), blokir pasangan yang kena kuota sampai reset, `exam_answers.ai_model` (migration `f1b6d8a3c5e2`), model sibuk/5xx dilewati 10 menit; D-62 prompt `gen-C-v9` jenis soal hitungan/konsep seimbang, esai selalu konsep tanpa rumus/simbol; D-63 perombakan UI/UX tanpa perubahan API/skema [token semantik `fg`/`canvas`/`surface`/`line`, kelas `type-*` berbasis peran (nama lama tidak berlaku), `shared/{Layout,RowActions,selection}.tsx`, breadcrumb menggantikan `BackLink`, hapus massal semua CRUD dengan konfirmasi dua tingkat, istilah baku UI_DESIGN §9.6]; D-64 pilih massal lewat tombol Pilih (`SelectionControls`), konfirmasi Keluar, tanpa kartu konteks mata kuliah di sidebar, Beranda/Ringkasan informatif dengan daftar Perlu tindakan [`GET /me/summary`, `GET /me/courses/{id}/summary` di `academic/dashboard.py`, `/admin/summary` diperluas, `shared/AttentionList.tsx`], tata letak stabil antar-state; D-65 impor program studi CSV/JSON (`POST /study-programs/import`); D-66 istilah UI (Dashboard, Login/Logout, Password, Upload, Download, Import, Edit, Review, Preview), halaman Pengampu Mata Kuliah, Logout merah, ganti password dari Profil lewat halaman sendiri, tabel tanpa gulir horizontal + paginasi semua tabel + tooltip teks terpotong; D-67 latar login foto gedung PENS (blur + gradasi biru) dengan teks umum semua peran, batas panjang semua input teks [`app/limits.py` + `lib/limits.ts`, baris impor kepanjangan dilewati `too_long`], tabel impor bergulir horizontal dengan baris datar terpotong; berikutnya M11 (termasuk evaluasi QWK/MAE usulan AI vs nilai dosen).** CLI uji modul: `python -m app.materials.cli <file> --out <folder>` dari `server/`. Frontend dijalankan dengan `pnpm dev` (port 5173) atau container `client` (port 3000).

## 12. Fase eksperimen (PoC)

- Urutan (D-28): Perencanaan (selesai) → Fondasi M0–M2 → **PoC-1 (notebook 01 segmentasi)** → **PoC-2 (notebook 02 generasi soal, dari chunk keluaran PoC-1)** → M3–M5 → M6 → M7 → M8 → M9 → M10 → M11 (Tahap Ujian D-46; nomor M8 lama untuk embedding dihapus D-33 dan dipakai ulang). PoC-3 (notebook 04 penilaian esai) dibatalkan oleh D-55: M10 langsung menerapkan metode PA Salsabilla dan evaluasinya dilakukan di M11. **Jangan mengimplementasikan kode AI apa pun (ekstraksi, segmentasi, chunking, `llm.py`, generasi, retrieval) di `server/` sebelum gerbang PoC-1 dan PoC-2 terpenuhi** (DEVELOPMENT_PLAN §3.8). M0–M2 dan M6 tidak menunggu PoC.
- Notebook (`notebooks/`, root repo) hanya untuk eksperimen: tidak diimpor oleh `server/`, tidak masuk image Docker, dependency terpisah (`notebooks/requirements.txt`), kunci API di `notebooks/.env` (tidak di-commit), `outputs/` tidak di-commit.
- Notebook harus dapat dijalankan ulang (Restart & Run All), parameter di satu sel konfigurasi, tanpa paket/CI sendiri. Jangan membuatnya sekadar demonstrasi; harus ada evaluasi terhadap label emas/rubrik.
- Bila hasil PoC menyarankan perubahan pada dokumen desain, tulis sebagai **rekomendasi** di `POC_FINDINGS.md` dan minta persetujuan; jangan mengubah keputusan sendiri.
