# ExamManager — Project Decisions

> Keputusan teknis final. Tujuannya satu: **keputusan yang sudah diambil tidak berubah-ubah tanpa alasan**.
> Mengubah keputusan di sini wajib: (1) menambah entri baru yang menggantikan yang lama (jangan menimpa diam-diam), (2) memperbarui dokumen terkait, (3) mencatat tanggal.
> Latar belakang dan temuan: [`PROJECT_AUDIT.md`](PROJECT_AUDIT.md). Gambaran proyek: [`PROJECT_CONTEXT.md`](PROJECT_CONTEXT.md).

Status semua keputusan: **Final**, kecuali yang menyebut asumsi (lihat §3). Tanggal keputusan: 2026-12-12.

## 1. Ringkasan

| ID | Keputusan |
|---|---|
| D-01 | Backend: satu aplikasi FastAPI, modular monolith |
| D-02 | Frontend: Vite + React + TypeScript + React Router (bukan Next.js) |
| D-03 | Database: satu PostgreSQL; SQLAlchemy + Alembic |
| D-04 | Hard delete dengan perilaku `ON DELETE` eksplisit |
| D-05 | Auth: satu JWT access token; tanpa refresh token dan tanpa Redis |
| D-06 | Proses panjang: `BackgroundTasks` + status di database; tanpa worker/Redis/RQ |
| D-07 | Struktur kode: modul per domain; CRUD langsung di router; tanpa layer repository/crud |
| D-08 | Vector retrieval: pgvector di PostgreSQL (bukan Qdrant) |
| D-09 | Penyimpanan file: disk lokal + Docker volume (bukan MinIO/S3) |
| D-10 | LLM: satu provider, SDK langsung, satu file `llm.py` (tanpa LangChain) |
| D-11 | Pemrosesan dokumen: python-docx, python-pptx, dan library PDF (PyMuPDF digantikan `pdfminer.six` + `pypdf` oleh D-29; tanpa `unstructured`) |
| D-12 | Primary key UUID; enum sebagai VARCHAR |
| D-13 | Model akademik: `user_courses`; konten pribadi per dosen |
| D-14 | Hasil AI masuk tabel staging; jejak RAG disimpan sebagai JSONB |
| D-15 | Retrieval: dua mode (`topic`, `topic_vector`) untuk eksperimen |
| D-16 | Fitur ujian, penilaian, statistik ditunda dari MVP |
| D-17 | API: prefix `/api/v1`, JSON, error `{"detail": ...}` |
| D-18 | Frontend: axios + hook sederhana, polling, token di `localStorage` |
| D-19 | UI: pertahankan token dan komponen repo; porting halaman dari prototype Figma |
| D-20 | Deployment: tiga container (postgres, api, client) |
| D-21 | Pengujian: pytest untuk backend dan logika inti; LLM selalu di-mock di tes |
| D-22 | Validasi AI lewat PoC notebook sebelum implementasi (PoC) |
| D-23 | Rute URL dan identifier teknis berbahasa Inggris; konten UI berbahasa Indonesia |
| D-24 | Impor dosen, mahasiswa, dan mata kuliah dari file CSV/JSON |
| D-25 | Huruf kelas otomatis dan penugasan dosen saat membuat kelas |
| D-26 | Provider LLM: Google Gemini (paket gratis), model utama tier Flash-Lite |
| D-27 | Isi materi disimpan dalam bahasa asli; nama topik dan soal berbahasa Indonesia; sampul, latihan, referensi, penutup, dan ringkasan bukan topik |
| D-28 | PoC-2 (generasi soal) langsung setelah PoC-1, sebelum M3 |
| D-29 | Hasil PoC-1: PDF memakai `pdfminer.six` + `pypdf`; aturan judul slide, pre-processing, tabel, dan prompt segmentasi; segmentasi hanya dari teks; overlap chunk kalimat utuh |

## 2. Keputusan

### D-01 — Modular monolith FastAPI

- **Keputusan:** Satu aplikasi FastAPI (Python) berisi seluruh logika. Dibagi menjadi modul per domain.
- **Alasan:** Ukuran proyek (satu pengembang, satu institusi, ±13 tabel) tidak membenarkan pemisahan layanan. Python juga dibutuhkan untuk ekstraksi dokumen dan integrasi LLM, jadi memisahkan backend Node dan worker Python hanya menambah dua bahasa dan satu jalur komunikasi. Kode backend sudah ditulis dengan FastAPI.
- **Alternatif:** NestJS + worker Python (proposal) — dua runtime, kontrak antar-proses; microservices — tak ada kebutuhan skala.
- **Konsekuensi:** Satu proses menanggung request dan tugas latar (lihat D-06). Pemisahan nanti dimungkinkan karena modul sudah terpisah per domain, tetapi tidak direncanakan.

### D-02 — Vite + React Router

- **Keputusan:** Frontend SPA dengan Vite, React 19, TypeScript, React Router, Tailwind CSS 4. Menggantikan Next.js yang saat ini ada di `client/`.
- **Alasan:** Aplikasi berada di balik login, tanpa kebutuhan SSR/SEO; semua halaman sudah `"use client"`. Prototype Figma (sumber seluruh halaman yang harus diportasi) adalah Vite + React Router sehingga porting hampir langsung. Next.js 16 membawa breaking changes (tercatat di `client/AGENTS.md`) dan konsep tambahan (`proxy.ts`, server/client component) tanpa manfaat di sini. Frontend baru ±1.000 baris, sehingga biaya pindah paling rendah sekarang.
- **Alternatif:** Tetap Next.js — setiap halaman prototype harus diterjemahkan ke file-based routing.
- **Konsekuensi:** Proposal menyebut Next.js; perlu revisi (§4). Login dan komponen UI dipindahkan (M1). Hasil build berupa file statis yang disajikan nginx.

### D-03 — PostgreSQL tunggal, SQLAlchemy sinkron, Alembic

- **Keputusan:** Satu database PostgreSQL 16. SQLAlchemy 2 gaya sinkron (`psycopg2`). Perubahan skema selalu lewat migration Alembic.
- **Alasan:** Integritas relasional, satu sumber data, sudah berjalan. Mode sinkron cukup untuk skala ini dan lebih mudah dipahami; fungsi endpoint `def` dijalankan di threadpool oleh FastAPI.
- **Alternatif:** SQLAlchemy async — kompleksitas tambahan tanpa kebutuhan konkurensi tinggi.
- **Konsekuensi:** Fungsi background task juga sinkron dan memakai session sendiri (D-06).

### D-04 — Hard delete

- **Keputusan:** Tanpa soft delete (`is_deleted`/`deleted_at`). Setiap FK memiliki `ON DELETE` eksplisit (CASCADE / RESTRICT / SET NULL). `users.is_active` adalah status bisnis, bukan soft delete.
- **Alasan:** Sudah diputuskan dan dimigrasi (commit `5c3a1d6`, `e3ae765`); query lebih sederhana dan tidak ada data "hantu".
- **Alternatif:** Soft delete — filter di setiap query, unique index parsial.
- **Konsekuensi:** Penghapusan memiliki dampak berantai yang harus dijelaskan di UI (konfirmasi). Materi dan bank soal dilindungi `RESTRICT` terhadap penghapusan mata kuliah. Detail: DATABASE_DESIGN §11.

### D-05 — JWT access token saja

- **Keputusan:** Login mengembalikan satu JWT access token (masa berlaku 8 jam, `JWT_EXPIRE_MINUTES=480`). Tidak ada refresh token, tidak ada blocklist, tidak ada Redis. Logout = klien membuang token. `get_current_user` memuat user dari DB di setiap request dan menolak jika `is_active = false`. `JWT_SECRET_KEY` wajib diisi (aplikasi gagal start jika kosong). Claim minimal: `sub`, `exp`, `iat`. Role dibaca dari DB, bukan dari token.
- **Alasan:** Memenuhi persyaratan keamanan yang relevan: penonaktifan akun berlaku seketika. Menghapus Redis dari runtime, menghapus endpoint refresh, `jti`, dan tabel `refresh_tokens`.
- **Alternatif:** Refresh token di DB — tabel + endpoint + rotasi, manfaat kecil untuk aplikasi internal; blocklist Redis — komponen infrastruktur untuk satu fungsi.
- **Konsekuensi:** Token yang dicuri tetap berlaku hingga kedaluwarsa (maksimal 8 jam), kecuali akun dinonaktifkan atau secret diganti. Pengguna login ulang setiap ±8 jam. Dapat ditutup nanti dengan menambah tabel refresh token tanpa mengubah tabel lain.

### D-06 — `BackgroundTasks` + status di database

- **Keputusan:** Pemrosesan materi (ekstraksi → segmentasi → chunking → embedding) dan generasi soal dijalankan sebagai FastAPI `BackgroundTasks`. Kemajuan dicatat di kolom `status` (`materials`, `question_generations`); frontend melakukan polling. Aturan: fungsi `def` biasa; session DB sendiri; commit per tahap; seluruh isi dibungkus `try/except` yang menulis `status='failed'` dan `error_message`; `Semaphore(2)` membatasi pekerjaan LLM/embedding bersamaan; saat startup, status perantara dipindahkan ke `failed` ("Terhenti karena server restart"); satu proses uvicorn.
- **Alasan:** Tanpa dependency dan tanpa proses tambahan; status sudah ada di skema; memenuhi kebutuhan respons API yang cepat.
- **Alternatif:** Sinkron di request — timeout untuk materi besar; poller DB dalam proses — tahan restart tetapi ±50 baris tambahan; RQ/Celery + Redis + worker — dua container dan satu dependency besar tanpa kebutuhan nyata.
- **Konsekuensi:** Tugas yang sedang berjalan **hilang** saat server restart (ditandai `failed`; dosen menekan "Proses ulang"). Tidak ada retry otomatis lintas restart. Tidak boleh `--workers N`. Batas dan jalan keluar: SYSTEM_ARCHITECTURE, bagian Background Processing. Naik ke poller bila terbukti perlu; skema tidak berubah.

### D-07 — Modul per domain, tanpa layer repository

- **Keputusan:** `app/<domain>/{models,schemas,router}.py`. CRUD sederhana ditulis langsung di router. File `service`/pipeline hanya ada di domain yang punya logika non-CRUD (materi, generasi). Folder `crud/` dan exception per entitas (`DuplicateEmailError` dll.) dihapus; duplikasi ditangani lewat unique index dan `IntegrityError` → HTTP 409.
- **Alasan:** `crud/` saat ini hanya membungkus SQLAlchemy dan menerjemahkan exception satu langkah di atasnya. Sesuai PROJECT_CONTEXT: abstraksi harus punya alasan.
- **Alternatif:** Pertahankan layer teknis (`crud/`, `models/`, `schemas/`) — satu fitur tersebar di empat folder.
- **Konsekuensi:** Refactor satu kali di M0 (memindahkan, bukan menulis ulang logika) dengan tes sebagai pegangan.

### D-08 — pgvector

- **Keputusan:** Embedding di kolom `material_chunks.embedding` (pgvector, HNSW cosine). Tanpa Qdrant.
- **Alasan:** Skala (ratusan–ribuan chunk per mata kuliah, selalu difilter per topik); filter topik + vektor dalam satu SQL; hapus materi menghapus vektor dalam transaksi yang sama; tetap satu database. Embedding dipertahankan karena merupakan inti metodologi RAG proposal dan memungkinkan perbandingan `topic` vs `topic_vector`.
- **Alternatif:** Qdrant — satu service lagi, sinkronisasi id/payload topik saat dosen mengoreksi; tanpa embedding sama sekali — melemahkan klaim RAG penelitian.
- **Konsekuensi:** Image Postgres harus `pgvector/pgvector:pg16` (perlu rebuild volume dev). Dimensi embedding dikunci sejak migration (A-04). Embedding diambil dari API provider, bukan model lokal (tanpa PyTorch).

### D-09 — File lokal + Docker volume

- **Keputusan:** File materi dan `elements.json` di `{STORAGE_DIR}/materials/{course_id}/{material_id}/`, volume Docker bernama. Modul `storage.py` berisi tiga fungsi. Path diturunkan dari id, tidak disimpan di DB.
- **Alasan:** Satu mesin, satu institusi, file kecil.
- **Alternatif:** MinIO/S3 — service tambahan; abstraksi storage generik — tidak ada pengguna kedua.
- **Konsekuensi:** Backup = backup volume. Satu host. Jika kelak perlu object storage, ganti isi tiga fungsi.

### D-10 — Satu provider LLM, SDK langsung

- **Keputusan:** Satu provider (default: Google Gemini, asumsi A-02) lewat SDK resminya, dibungkus dua fungsi di `app/llm.py`: `generate_json(prompt, schema)` dan `embed(texts)`. Output divalidasi Pydantic; gagal parse → satu percobaan ulang → `failed`. Nama model dari environment. Tanpa LangChain, factory, atau registry provider.
- **Alasan:** Tugas LLM di sistem ini hanyalah: susun prompt string, satu panggilan API, parse JSON. LangChain menambah banyak dependency dan lapisan tanpa kebutuhan yang tidak bisa dipenuhi langsung.
- **Alternatif:** LangChain (proposal) — abstraksi dan dependency; multi-provider — tidak ada kebutuhan.
- **Konsekuensi:** Mengganti provider = mengganti isi satu file (+ dimensi embedding bila berbeda). Tes memakai pengganti (monkeypatch) untuk `llm.py`.

### D-11 — Library dokumen ringan

- **Keputusan:** PDF → **PyMuPDF** (ukuran/bold font untuk mendeteksi judul); DOCX → `python-docx` (style Heading); PPTX → `python-pptx` (judul slide); TXT → bawaan. Semuanya menghasilkan daftar elemen `{type: "title"|"text", text, page}`.
- **Alasan:** `unstructured` menarik puluhan dependency dan model berat. Tiga library ini cukup untuk dokumen berbasis teks.
- **Alternatif:** `unstructured` (implisit di proposal), `pypdf` (bebas lisensi, tanpa info font).
- **Konsekuensi:** PyMuPDF berlisensi AGPL (diterima untuk proyek akademik). PDF hasil pindai tidak didukung (A-08). Mutu deteksi judul PDF perlu divalidasi lewat PoC-1 (notebook 01).
- **Digantikan sebagian oleh D-29:** library PDF menjadi `pdfminer.six` (+ `pypdf`). Pilihan `python-docx`, `python-pptx`, dan TXT tetap.

### D-12 — UUID dan VARCHAR enum

- **Keputusan:** Semua primary key `uuid` yang dibuat aplikasi. Enum disimpan `VARCHAR` (SQLAlchemy `Enum(native_enum=False)`) dan dijaga `CHECK (kolom IN (...))` bernama `ck_<tabel>_<kolom>` (helper `enum_check` di `app/database.py`). CHECK ditambahkan sebelum M2 atas keputusan pengguna.
- **Alasan:** Itu yang sudah ada di kode dan migration (commit `0da955f`). Mengubahnya berarti menulis ulang semua migration. Enum VARCHAR menghindari `ALTER TYPE`. CHECK membuat database ikut menolak nilai di luar daftar (mis. dari seed atau psql); kasus M0, saat enum tersimpan sebagai nama anggota Python (`LECTURER`), akan langsung tertolak.
- **Alternatif:** `BIGINT identity` + native enum (desain v1).
- **Konsekuensi:** ID tak berurutan; index sedikit lebih besar (tidak berpengaruh pada skala ini). Nilai enum divalidasi di aplikasi (Pydantic/SQLAlchemy) **dan** di database (CHECK). Menambah atau mengubah nilai enum wajib disertai migration yang mengganti CHECK terkait; `alembic check` hanya membandingkan nama CHECK, jadi kelupaan ditangkap oleh `tests/test_schema.py` (daftar nilai CHECK harus sama dengan enum Python). Yang disimpan adalah *value* enum (`lecturer`, `odd`), bukan nama anggota Python (`str_enum` di `app/database.py`; dikonversi oleh migration M0).

### D-13 — `user_courses`; konten pribadi per dosen

- **Keputusan:** Dosen ditugaskan ke mata kuliah lewat `user_courses`. Kelas menunjuk `user_course_id` (satu dosen per kelas). Tidak ada `course_lecturers`/`class_lecturers`. Materi, topik, generasi, dan bank soal memiliki `course_id` **dan pemilik (dosen)**; hanya pemiliknya yang dapat mengakses, termasuk terhadap sesama pengampu mata kuliah yang sama. Dikonfirmasi pengguna pada 2026-12-13, menggantikan asumsi A-05 (konten dibagi per mata kuliah).
- **Alasan:** Materi, topik, dan bank soal setiap dosen memang berbeda.
- **Alternatif:** Konten dibagi semua pengampu mata kuliah (asumsi A-05, ditolak). Mengikat konten ke `user_courses` — ditolak karena mencabut penugasan akan ikut menghapus konten.
- **Konsekuensi:** Kolom pemilik wajib diisi dengan FK `RESTRICT`; `topics` mendapat `created_by_user_id`; nama topik unik per (mata kuliah, dosen). Dosen yang sudah punya konten (termasuk topik atau riwayat generasi) tidak dapat dihapus (409), hanya dinonaktifkan. Mencabut penugasan menghapus kelasnya (konfirmasi wajib di UI); konten tetap tersimpan dan dapat diakses lagi bila ditugaskan kembali. Tidak ada fitur berbagi atau menyalin konten antar dosen. Team teaching per kelas tidak didukung.

### D-14 — Staging kandidat AI; jejak RAG di JSONB

- **Keputusan:** Kandidat hasil LLM tinggal di `generated_questions`; yang diterima disalin ke `questions`. Parameter dan konteks generasi disimpan di `question_generations.params` dan `.context` (JSONB) alih-alih tiga tabel junction.
- **Alasan:** Bank soal hanya berisi soal yang disetujui dosen (human-in-the-loop); kandidat tertolak tetap menjadi data evaluasi. JSONB cukup karena data hanya dibaca utuh.
- **Alternatif:** Soal AI langsung ke `questions` dengan status draft — mengotori bank dan semua query; tiga tabel junction — kompleksitas tanpa query yang memakainya.
- **Konsekuensi:** Id di JSON tidak memiliki FK (menjadi yatim bila chunk dihapus; dapat diterima sebagai catatan riwayat).

### D-15 — Dua mode retrieval

- **Keputusan:** `topic`: chunk dari topik terpilih, urut `used_count ASC, last_used_at ASC NULLS FIRST, random()`. `topic_vector`: dalam topik yang sama, ambil kandidat teratas berdasarkan kemiripan embedding, lalu pilih yang paling jarang dipakai. Mode tersimpan pada setiap permintaan generasi.
- **Alasan:** Retrieval berbasis topik adalah kontribusi utama (proposal 3.2.3); vektor menambah relevansi di dalam topik. Menyimpan mode per permintaan memungkinkan perbandingan di Bab 4 tanpa mengubah skema.
- **Alternatif:** Hanya vektor lintas dokumen (RAG standar) — mengabaikan segmentasi topik; hanya topik — tidak ada komponen "retrieval" semantik.
- **Konsekuensi:** Parameter (ukuran kandidat, jumlah chunk) ditentukan saat implementasi dan dicatat. Detail: SYSTEM_ARCHITECTURE, bagian RAG Pipeline.

### D-16 — Ujian, penilaian, statistik ditunda

- **Keputusan:** Paket ujian, penugasan, ujian online mahasiswa, penilaian (objektif dan esai AI), dan statistik nilai tidak masuk MVP; tidak ada tabel/endpoint/menu aktif untuk itu (FEATURE_SCOPE §3).
- **Alasan:** PROJECT_CONTEXT sudah menandainya *deferred*. Alur inti (materi → topik → generasi → bank soal) adalah substansi penelitian dan harus selesai dulu.
- **Alternatif:** Menyertakan semuanya — dua kali lipat cakupan (antarmuka mahasiswa, ruang ujian, grading).
- **Konsekuensi:** Proposal menjanjikan alur "end-to-end hingga penilaian"; perlu revisi atau ditulis sebagai pengembangan lanjutan (§4). Rancangan awal tabel ujian diarsipkan di `archive/`.

### D-17 — Konvensi API

- **Keputusan:** Prefix `/api/v1` dipertahankan. Body JSON. Autentikasi `Authorization: Bearer <token>`. Error `{"detail": "..."}` (atau daftar validasi FastAPI). Kode: 401 (tidak terautentikasi/token tidak valid/akun nonaktif), 403 (role atau akses mata kuliah tidak sesuai, atau wajib ganti password), 404, 409 (duplikat atau dependensi), 422 (validasi). Proses panjang membalas 202 dengan id; hasil via `GET`.
- **Alasan:** Sudah dipakai klien; mengubahnya tidak memberi manfaat.
- **Alternatif:** Tanpa versi — tidak ada beda praktis.
- **Konsekuensi:** Versi `v2` tidak direncanakan.

### D-18 — State dan pengambilan data frontend

- **Keputusan:** `axios` satu instance dengan interceptor (menempel token; 401 → logout + ke `/login`). `AuthProvider` + `useAuth()` berbasis context. Token di `localStorage`. Data fitur diambil lewat hook sederhana per fitur. Polling `setInterval` 2–3 detik untuk status. Tanpa Redux/Zustand/React Query pada tahap awal.
- **Alasan:** Setiap hook `useAuth` saat ini memicu request verifikasi sendiri; satu context menghilangkannya. `localStorage` setara keamanan dengan cookie non-HttpOnly yang dipakai sekarang tetapi lebih sederhana dan tidak dikirim otomatis ke server.
- **Alternatif:** Cookie HttpOnly diset API — tambahan CORS/CSRF; React Query — baru dipertimbangkan bila caching/invalidasi mulai merepotkan.
- **Konsekuensi:** Token terbaca JavaScript (risiko XSS); mitigasi: tidak merender HTML mentah, tidak memakai `dangerouslySetInnerHTML`.

### D-19 — UI: token repo + porting prototype

- **Keputusan:** Token warna dan tipografi yang sudah ada di `client/src/app/globals.css` dan komponen shadcn (`button`, `input`, `checkbox`, `label`) menjadi dasar. Halaman dan komponen yang belum ada (Modal, Drawer, Tabel, Pagination, Tabs, Toast, Badge, EmptyState, …) diportasi dari prototype (`shared/ui.tsx`, `shared/kit.tsx`) dan disesuaikan ke token tersebut. Satu komponen per kebutuhan; tidak ada Button ganda. Paket npm `cn` diganti dengan util `cn()` standar (`clsx` + `tailwind-merge`).
- **Alasan:** Komponen login dan token sudah mengikuti Figma. Prototype memiliki lebih banyak komponen tetapi memakai hex arbitrer.
- **Alternatif:** Mengganti seluruhnya dengan `ui.tsx`/`kit.tsx` prototype; atau membuang prototype dan menulis ulang.
- **Konsekuensi:** Porting tiap halaman harus mengganti hex arbitrer dengan token. Struktur navigasi menyesuaikan prototype (UI_DESIGN §5); bahasa rute **digantikan oleh D-23**.

### D-20 — Tiga container

- **Keputusan:** `postgres` (pgvector), `api` (FastAPI), `client` (nginx menyajikan build statis). Volume: data Postgres dan `STORAGE_DIR`. Satu `.env`/`.env.example` yang lengkap. API menjalankan `alembic upgrade head` sebelum uvicorn. Port database tidak dipublikasikan di compose demo. Untuk development, cukup `postgres` di Docker dengan API dan Vite dijalankan lokal.
- **Alasan:** Tidak ada Redis, worker, MinIO, atau Qdrant.
- **Alternatif:** Compose penuh untuk dev — reload lambat.
- **Konsekuensi:** `Dockerfile.worker` dan service `worker`/`redis` dihapus. Port Postgres dipetakan hanya ke `127.0.0.1` agar API dan pytest lokal dapat terhubung tanpa membuka database ke jaringan; untuk demo di mesin bersama, pemetaan itu dapat dihapus.

### D-21 — Strategi pengujian

- **Keputusan:** `pytest` + `TestClient` + database tes terpisah. Prioritas: auth/RBAC/`is_active`, akses mata kuliah, parser keluaran LLM, segmentasi (3 mode), retrieval, transaksi terima-kandidat. LLM dan embedding **selalu** di-mock. Frontend: tes untuk logika non-visual; tidak ada tes visual.
- **Alasan:** Refactor M0 dan logika pipeline rawan regresi; mock menjaga tes cepat, gratis, dan deterministik.
- **Alternatif:** Tes manual saja.
- **Konsekuensi:** Waktu awal di M0; fixture seed bersama.

### D-22 — Fase eksperimen (PoC) dengan Jupyter Notebook sebelum implementasi

- **Keputusan:** Fondasi aplikasi (M0–M2) dikerjakan lebih dulu; tiap fitur AI divalidasi di notebook tepat sebelum diimplementasikan: PoC-1 (segmentasi) sebelum M3–M5, PoC-2 (generasi soal) sebelum M7–M8. Dua notebook di `notebooks/` (`01_topic_segmentation.ipynb`, `02_question_generation.ipynb`) memvalidasi segmentasi topik dan generasi soal pada dokumen nyata. Notebook hanya lingkungan eksperimen, bukan bagian runtime, dan tidak diimpor oleh `server/`. Hasil dicatat di `docs/POC_FINDINGS.md`; gerbang masing-masing PoC di DEVELOPMENT_PLAN §3.8 membuka milestone terkait. Urutan diubah oleh D-28: PoC-2 langsung setelah PoC-1, sebelum M3.
- **Alasan:** Segmentasi dan kualitas soal adalah risiko terbesar dan inti penelitian; parameter (ambang penomoran, chunk, prompt, model, temperature) lebih murah ditemukan di notebook daripada lewat siklus API + UI + migration. Hasilnya juga menjadi bahan Bab 4.
- **Alternatif:** Langsung implementasi di aplikasi dan menyetel di sana (iterasi lambat, perubahan skema berulang); skrip CLI (kurang nyaman untuk membandingkan dan menampilkan hasil).
- **Konsekuensi:** Tambahan waktu di awal; butuh dokumen uji, label emas, dan kuota LLM. Hasil PoC yang menyimpang dari dokumen desain diajukan sebagai **rekomendasi**; dokumen diubah setelah disetujui. Dependency notebook terpisah dari `server/requirements.txt`.

### D-23 — Bahasa rute dan identifier teknis

- **Keputusan:** Rute URL frontend (`/courses`, `/classes/:id`, `/admin/lecturers`, `/student/profile`, `/change-password`, …) dan identifier teknis (nama file, komponen, variabel, kunci storage) memakai bahasa Inggris. Teks yang dilihat pengguna (label, judul, pesan, isi halaman) tetap berbahasa Indonesia.
- **Alasan:** Konsisten dengan endpoint API, nama modul, dan kode yang sudah berbahasa Inggris; prototype sendiri sudah campuran (`/courses/:id/materials` vs `/mata-kuliah`). Permintaan pengguna saat M1.
- **Alternatif:** Mempertahankan rute prototype berbahasa Indonesia (`/mata-kuliah`, `/kelas`, `/mahasiswa`).
- **Konsekuensi:** Rute berbeda dari prototype Figma; pemetaan di UI_DESIGN §5 memakai rute baru. Menggantikan bagian "rute menyesuaikan prototype" pada D-19.

### D-24 — Impor dosen, mahasiswa, dan mata kuliah dari file CSV/JSON

- **Keputusan:** Admin dapat membuat akun dosen/mahasiswa dan mata kuliah massal dari file `.csv` atau `.json`. File diurai di frontend (tanpa dependency baru), pratinjau ditampilkan, lalu baris valid dikirim sebagai JSON ke `POST /users/import` atau `POST /courses/import` per batch 100 (server maks. 200 baris per permintaan). Baris valid dibuat, baris bermasalah dilewati dan dilaporkan (bukan semua-atau-tidak-sama-sekali).
- **Alasan:** Jumlah mahasiswa, dosen, dan mata kuliah banyak sehingga input satu per satu tidak praktis; permintaan pengguna saat M2. Excel/Google Sheets dapat menyimpan ke CSV. Hashing argon2 ±100 ms per akun, sehingga batch kecil menjaga permintaan tetap singkat dan memungkinkan indikator progres.
- **Alternatif:** Dukungan `.xlsx` (butuh dependency parser tambahan); upload file multipart ke server; impor transaksional semua-atau-tidak.
- **Konsekuensi:** Fitur di luar proposal awal (ADM-9, kelompok Pendukung). File `.xlsx` harus diekspor ke CSV dulu. Bila sebuah batch gagal di tengah, batch sebelumnya tetap tersimpan dan dilaporkan.

### D-25 — Huruf kelas otomatis dan penugasan dosen saat membuat kelas

- **Keputusan:** Saat menambah kelas, admin memilih mata kuliah, dosen (semua dosen aktif), tahun akademik, dan semester; huruf kelas tidak dipilih. Server menentukan `class_index` = indeks terkecil yang belum dipakai untuk (dosen, mata kuliah, tahun akademik, semester): kelas pertama A, berikutnya B, dst. Bila dosen belum mengampu mata kuliah tersebut, `user_courses` dibuat otomatis. `POST /classes` menerima `course_id` + `lecturer_id` (bukan `user_course_id` + `class_index`).
- **Alasan:** Permintaan pengguna saat M2: memilih huruf manual rawan bentrok (409) dan memaksa admin menugaskan dosen lebih dulu. Unique index yang ada `(user_course_id, academic_year, term, class_index)` sudah sesuai aturan ini, sehingga tidak perlu migration.
- **Alternatif:** Huruf dipilih manual (sebelumnya); `max + 1` (meninggalkan celah bila kelas tengah dihapus); huruf unik per mata kuliah lintas dosen.
- **Konsekuensi:** Bila kelas B dihapus, kelas baru berikutnya mengisi B lagi. Dua permintaan bersamaan pada kombinasi yang sama dapat menghasilkan 409; admin cukup mengulang. Mengubah periode kelas lewat PATCH ke periode yang hurufnya sudah dipakai tetap 409.

### D-26 — Provider LLM: Google Gemini

- **Keputusan (2026-12-14):** Satu provider, Google Gemini API paket gratis. Model utama untuk segmentasi dan generasi soal adalah tier **Flash-Lite**; model yang lebih kuat hanya dipakai sebagai pembanding di PoC. Satu API key untuk semua panggilan. Mengonfirmasi asumsi A-02.
- **Alasan:** Menyediakan LLM dan embedding (mendukung 768 dimensi) dalam satu provider, dengan kuota gratis. Kuota akun pengguna per 2026-12-14: Flash-Lite 15 RPM, 250 ribu TPM, 500 RPD; model pembanding yang lebih kuat 5 RPM, 250 ribu TPM, 20 RPD.
- **Alternatif:** Groq — tidak mencantumkan model embedding sehingga butuh provider kedua, dan batas token per menitnya kecil untuk mengirim satu materi utuh.
- **Konsekuensi:** Pada paket gratis, isi yang dikirim dapat dipakai Google untuk meningkatkan produknya; materi rahasia atau berisi data mahasiswa tidak boleh dikirim. Kuota dihitung per project dan per model, dipakai bersama oleh semua dosen. Kuota dan daftar model dapat berubah; nama model tetap hanya di environment (A-03).

### D-27 — Bahasa isi materi dan cakupan topik

- **Keputusan (2026-12-14):** Teks hasil ekstraksi dan chunk disimpan dalam bahasa asli materi (tidak diterjemahkan). Nama topik, deskripsi topik, dan soal berbahasa Indonesia; istilah teknis dipertahankan. Sampul, latihan, dan daftar referensi tidak dijadikan topik dan tidak menjadi konteks generasi soal. Menggantikan asumsi A-16.
- **Diperbarui (2026-12-16, hasil PoC-1, disetujui pengguna):** slide atau bagian penutup ("Terima kasih") dan ringkasan/kesimpulan juga tidak dijadikan topik dan tidak menjadi konteks generasi soal, karena ringkasan hanya mengulang topik-topik sebelumnya.
- **Alasan:** Sumber tetap akurat tanpa biaya dan kesalahan terjemahan; soal latihan lama tidak tersalin ke soal hasil generasi.
- **Alternatif:** Menerjemahkan seluruh isi materi sebelum segmentasi.
- **Konsekuensi:** Prompt harus meminta keluaran berbahasa Indonesia walaupun konteksnya berbahasa Inggris; diuji di PoC-1 (nama topik) dan PoC-2 (soal). Cara menandai bagian yang dikecualikan ditetapkan di PoC-1.

### D-28 — PoC-2 langsung setelah PoC-1

- **Keputusan (2026-12-14):** Urutan menjadi M0–M2 → PoC-1 → **PoC-2** → M3–M5 → M6 → M7–M8 → M9. PoC-2 memakai chunk keluaran PoC-1 (`notebooks/outputs/segmentation/`, varian `teks` dan `gambar`) sebagai masukan. M3–M5 baru dimulai setelah gerbang PoC-1 dan PoC-2. Mengubah urutan pada D-22.
- **Alasan:** Beberapa keputusan PoC-1 (ukuran chunk, susun ulang tabel, deskripsi gambar) hanya dapat dinilai dari kualitas soal yang dihasilkan, sehingga perlu diputuskan sebelum di-porting di M3, bukan dibongkar ulang setelahnya. Skema keluaran soal dari PoC-2 juga tersedia sebelum migration `questions` di M6. Masukan PoC-2 sudah berupa berkas JSON, jadi tidak bergantung pada aplikasi.
- **Alternatif:** Urutan lama (PoC-2 setelah M6): fitur materi lebih cepat terlihat di aplikasi, tetapi parameter chunk dan pemakaian deskripsi gambar diputuskan tanpa bukti kualitas soal.
- **Konsekuensi:** M3–M6 mundur selama PoC-2 (S–M), termasuk evaluasi manual sampel soal. Pemakaian kuota Gemini selama eksperimen bertambah; grid dijaga kecil (satu faktor per langkah). PoC-2 membutuhkan ≥ 4 dokumen, sehingga PPTX uji perlu ditambahkan.

### D-29 — Hasil PoC-1: pemrosesan dokumen dan segmentasi

- **Keputusan (2026-12-16, disetujui pengguna):**
  1. **Library PDF:** `pdfminer.six` (teks, ukuran font, posisi, gambar) dan `pypdf` (memotong halaman). Menggantikan PyMuPDF di D-11.
  2. **Judul PDF slide:** teks berfont terbesar di 25 % bagian atas halaman; bila bagian itu kosong (slide pembatas, outline, penutup), baris pendek berfont terbesar di halaman (≥ 1,15 × font isi). Tabel PDF disusun ulang per baris (sel dipisah ` | `).
  3. **Pre-processing:** selain header/footer, nomor halaman, sampul, latihan, dan referensi, juga dibuang penutup dan ringkasan/kesimpulan (dari judul sampai judul berikutnya; judul yang terbelah dua baris dianggap satu) serta baris yang hanya berisi link atau email. Semuanya tercatat beserta alasannya.
  4. **Segmentasi:** urutan `numbering` → `overview` → `full_llm` dipertahankan. Prompt `seg-v2`: satu topik adalah satu konsep utama beserta penjelasan lanjutannya; ilustrasi dan contoh tidak menjadi topik sendiri; pada `overview`, setiap butir daftar yang ada isinya menjadi satu topik dan urutan mengikuti materi. Daftar overview dapat berupa judul atau baris pertama blok teks.
  5. **Hasil `full_llm` adalah usulan** yang dapat diedit dosen (gabung, pindah segmen, ubah nama) dan metode yang dipakai dicatat.
  6. **Segmentasi memakai teks saja.** Deskripsi gambar, bila dipakai (diputuskan di PoC-2), dibuat sesudah segmentasi dan disisipkan saat chunking.
  7. **Chunking:** overlap berupa kalimat utuh (maks. 50 token); deskripsi gambar tidak dipecah dan tidak menjadi overlap. Ukuran chunk final diputuskan di PoC-2 (A-13).
  8. **Batasan format:** gambar yang digambar dengan shape, SmartArt, dan chart bawaan PPTX/DOCX tidak dideskripsikan karena bukan berkas gambar.
- **Alasan:** F1 batas topik `auto` rata-rata 0,95 pada 5 dokumen berlabel emas (baseline 0,36); `full_llm` saja 0,69 dan peka terhadap perubahan kecil pada masukan sehingga hasilnya perlu dapat dikoreksi dosen. PyMuPDF tidak dapat dijalankan di laptop pengembang (Windows Smart App Control), sedangkan `pdfminer.six` memadai. Deskripsi gambar tidak membantu segmentasi dan menggeser keputusan Flash-Lite. Rincian: `docs/POC_FINDINGS.md`.
- **Alternatif:** tetap PyMuPDF (AGPL, terblokir di lingkungan pengembang); mengejar F1 `full_llm` dengan model yang lebih kuat (ditunda, lihat konsekuensi).
- **Konsekuensi:** Model yang lebih kuat untuk `full_llm` hanya sebagai pembanding: kuotanya 20 RPD (D-26) tidak memadai untuk pemakaian banyak dosen pada paket gratis, sehingga baru layak bila memakai paket berbayar. Pemakaian deskripsi gambar di aplikasi (A-08) dan ukuran chunk (A-13) diputuskan di PoC-2. Jalur jendela 300 elemen untuk `full_llm` belum teruji pada dokumen sangat panjang.

## 3. Asumsi yang belum dikonfirmasi

Asumsi ini dipilih dengan prinsip "paling sederhana yang masuk akal". Koreksi cukup mengubah entri ini dan dokumen yang disebut.

| ID | Asumsi | Jika salah | Dokumen terdampak |
|---|---|---|---|
| A-01 | Tenggat PA belum diketahui; rencana memakai milestone tanpa tanggal | Atur ulang urutan/pemotongan | DEVELOPMENT_PLAN |
| A-02 | **Dikonfirmasi (D-26):** provider LLM Google Gemini (ada API embedding, JSON terstruktur, free tier) | Ganti isi `llm.py`, variabel env; periksa A-04 | D-10, SYSTEM_ARCHITECTURE |
| A-03 | Nama model LLM dan embedding hanya di environment, tidak ditulis di dokumen | — | — |
| A-04 | Dimensi embedding **768** (`vector(768)`) | Ubah sebelum migration M8; setelah ada data = embed ulang | DATABASE_DESIGN §10.2, DBML |
| A-06 | Satu permintaan generasi = satu tipe + satu kesulitan; 1–20 soal | Pindahkan tipe/kesulitan ke `generated_questions`; ubah CHECK | DATABASE_DESIGN §5.10 |
| A-07 | Masa berlaku token 8 jam cukup | Ubah `JWT_EXPIRE_MINUTES` | D-05 |
| A-08 | Hanya dokumen berbasis teks; tanpa OCR, gambar, tabel kompleks | Tambah OCR sebagai fitur baru | FEATURE_SCOPE §4 |
| A-09 | Batas unggah 20 MB per file | Ubah konfigurasi | FEATURE_SCOPE |
| A-10 | Dosen pembimbing menerima revisi proposal (stack lebih sederhana, ujian ditunda) | Diskusikan sebelum M4; lihat §4 | PROJECT_AUDIT |
| A-11 | Satu proses uvicorn cukup untuk demo/sidang | Naik ke poller DB (D-06) | SYSTEM_ARCHITECTURE |
| A-12 | Demo dijalankan di satu mesin dengan Docker Compose, tanpa HTTPS | Tambahkan reverse proxy/TLS | D-20 |
| A-13 | Chunk ± 300–500 token, overlap kecil, tidak melewati batas segmen; nilai pastinya ditentukan di PoC-1 (notebook 01) | Ubah parameter | SYSTEM_ARCHITECTURE |
| A-14 | `used_count` bertambah per soal yang diterima (bukan per generasi) | Ubah sekali per generasi | DATABASE_DESIGN §12.3 |
| A-15 | Akun admin dibuat lewat seed/skrip, bukan API | Tambah endpoint terbatas | FEATURE_SCOPE §1.1 |
| A-16 | **Digantikan oleh D-27:** dokumen materi berbahasa Indonesia (dan istilah Inggris teknis); prompt berbahasa Indonesia | Sesuaikan prompt | SYSTEM_ARCHITECTURE |

## 4. Dampak ke proposal (untuk revisi)

Proposal **tidak diubah** pada tahap ini. Bagian berikut berbeda dari sistem yang dibangun dan perlu direvisi atau diberi catatan.

| Bagian proposal | Isi proposal | Sistem final | Saran |
|---|---|---|---|
| 3.2.2 Arsitektur | Next.js, NestJS, Worker Python, Redis Queue, MinIO/S3, Qdrant, LangChain, "Message Broker" | Vite+React, FastAPI monolit, `BackgroundTasks`, disk lokal, pgvector, SDK langsung | Revisi gambar dan teks; alasan: kesederhanaan, satu bahasa, skala |
| 3.2.2 / 3.2.3 | Qdrant dan "pgvector pada kolom chunk" muncul bersamaan | pgvector | Hapus Qdrant |
| 3.2.1 Tabel 3.2 | Kinerja/skalabilitas "vector database" | Skala ratusan–ribuan chunk per mata kuliah | Sesuaikan klaim |
| 3.2.3 Sequence Gambar 3.2/3.3 | Message Broker, Worker, LangChain, Object Storage | API menjalankan task latar; langsung SDK | Perbarui diagram |
| 3.2.4 ERD (Gambar 3.5) | `user_courses`, `course_classes`, `topic_excerpts`, kolom hitung (`topic_count`, `excerpt_count`, `question_count`, `total_*`) | 13 tabel: `material_segments`, `material_chunks`; tanpa kolom turunan | Ganti ERD dengan `DATABASE_DESIGN.dbml` |
| 3.1 / 3.2.1 | Fitur Susun Soal Ujian, Paket Ujian, ujian online, penilaian esai AI, Kelas dan Penilaian | Ditunda (FEATURE_SCOPE §3) | Tulis sebagai batasan masalah dan pengembangan lanjutan, atau konfirmasi ke pembimbing bila wajib |
| 1.3 Tujuan #1–#4, 2.3 kontribusi | Segmentasi topik, jawaban singkat benar, variasi soal, relevansi | Tetap dipenuhi oleh MVP | Tidak perlu diubah |
| 2.3 Kontribusi terhadap Salsabilla | Integrasi penilaian esai | Ditunda | Pindahkan ke saran pengembangan |
| Tabel 3.1 / 3.2 | Format "PPT" | `pptx` | Samakan |
| 3.1 / 3.2.1 Fitur admin | Kelola user satu per satu | Tambahan: impor mahasiswa dari CSV/JSON (D-24) | Tambahkan sebagai fitur pendukung (opsional) |

Rekomendasi: bawa tabel ini ke dosen pembimbing sebelum milestone M4.

## 5. Cara menambah keputusan

Salin format di atas (Keputusan, Alasan, Alternatif, Konsekuensi), beri ID berikutnya, dan perbarui ringkasan §1. Keputusan yang menggantikan yang lama: tandai yang lama dengan "**Digantikan oleh D-xx**" dan jangan hapus.
