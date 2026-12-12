# ExamManager — Project Audit & Rekomendasi Penyederhanaan

> **Pembaruan:** dokumen ini adalah audit kondisi awal dan dipertahankan apa adanya (§0–§12). Rekomendasinya **bukan otomatis final**; keputusan final ada di PROJECT_DECISIONS dan dipetakan di §13; hasil validasi di §14.
>
> Status awal: **audit saja**. Tidak ada kode, dependency, database, maupun dokumen lain yang diubah. Semua perubahan di bawah menunggu persetujuan.
> Tanggal audit: 2026-12-12 · Branch: `development` · Commit terakhir: `c549438`
> Sumber: seluruh isi repository (server, client, Docker, migration), `PROJECT_CONTEXT.md`, `UI_DESIGN.md`, `DATABASE_DESIGN.md/.dbml`, dan Proposal PA (revisi).

---

## 0. Ringkasan Eksekutif

**Kabar baiknya:** repository masih kecil (±1.500 baris Python, ±1.000 baris TypeScript) dan yang sudah ada **benar dan bisa dipakai**: auth JWT, RBAC, CRUD admin (users, courses, user_courses, classes, class_students), migration, seed. Tidak perlu membuat ulang project.

**Masalahnya bukan di kode yang sudah ada, tetapi di rencana yang akan dibangun di atasnya.** Tiga dokumen acuan saling bertentangan, dan kombinasinya mengarah ke arsitektur yang jauh lebih berat dari kebutuhan:

| Sumber | Arsitektur yang diminta |
|---|---|
| Proposal PA | Next.js + **NestJS** + **Worker Python** + **Redis Queue** + **MinIO/S3** + **Qdrant** + **LangChain** |
| PROJECT_CONTEXT | React + **FastAPI monolit** + satu database |
| DATABASE_DESIGN | **23 tabel**, pgvector, `refresh_tokens`, worker, storage abstraction |
| UI_DESIGN | Prototype **Vite + React Router** (bukan Next.js), seluruhnya mock |
| Repo saat ini | Next.js 16 + FastAPI + **Redis + RQ worker (hanya berisi `ping()` dummy)** |

Temuan terpenting, berurutan dari dampak terbesar:

1. **Redis + RQ worker tidak diperlukan.** Worker hanya berisi fungsi `ping()` dummy. Redis dipakai untuk dua hal: antrean RQ (bisa diganti `BackgroundTasks` + kolom status) dan *token blocklist* (bisa dihapus dengan menyederhanakan auth). Menghapus keduanya mengurangi 2 container, 2 dependency, dan satu Dockerfile.
2. **Layer `crud/` adalah repository wrapper tipis** yang memetakan ke exception khusus (`DuplicateEmailError`, `DuplicateAssignmentError`, …) lalu diterjemahkan lagi di endpoint. Ini persis pola yang dilarang di PROJECT_CONTEXT §11. Cukup untuk 5 CRUD sederhana, tapi akan melebar jika dilanjutkan untuk 10+ domain.
3. **Skema database di kode berbeda dari DATABASE_DESIGN.md** (`user_courses` vs `course_lecturers`, `classes.user_course_id` vs `classes.course_id`, tanpa `is_active`, tanpa `class_lecturers`). Perlu satu keputusan eksplisit, bukan dibiarkan melenceng diam-diam.
4. **DATABASE_DESIGN.md (23 tabel) lebih besar dari kebutuhan primary scope.** Sekitar 13 tabel sudah cukup untuk alur inti; 5 tabel ujian sudah ditandai ditunda, dan 4 tabel lain bisa dihapus/dilipat (§6).
5. **Frontend: Next.js tidak memberi manfaat** (tidak ada SSR/SEO yang dipakai, semua halaman `"use client"`), sementara prototype Figma yang harus diportasi adalah **Vite + React Router**. Ini satu-satunya keputusan arsitektur besar yang perlu Anda pilih (§7.1).
6. **Dependency**: `requirements.txt` adalah dump `pip freeze` (±60 paket) padahal hanya ±11 yang dipakai langsung; paket npm `cn` kemungkinan keliru.
7. **Ada bug/risiko nyata** yang sebaiknya diperbaiki saat refactoring (§9), terutama `JWT_SECRET_KEY` default string kosong, `useAuth` tanpa context sehingga memicu request berulang, dan endpoint debug `test-*` yang masih aktif.

**Target akhir yang saya rekomendasikan:** 3 container saja (`postgres` dengan pgvector, `api`, `client`), satu aplikasi FastAPI berstruktur modul-per-domain, pemrosesan lama lewat `BackgroundTasks` + status di DB, file di disk (volume Docker), embedding di pgvector, LLM lewat satu file tipis tanpa LangChain.

---

## 1. Kondisi Existing Project

### 1.1 Struktur dan ukuran

```
exam-manager/
├─ client/   Next.js 16.3 (App Router), React 19, Tailwind 4, shadcn(base-ui)   ~1.000 baris
├─ server/   FastAPI + SQLAlchemy 2 + Alembic + RQ worker                         ~1.500 baris
├─ docs/     PROJECT_CONTEXT, UI_DESIGN, DATABASE_DESIGN(.md/.dbml)  (belum di-commit)
└─ docker-compose.yml   postgres, redis, api, worker, client
```

Perubahan yang belum di-commit saat audit: `client/Dockerfile`, `docker-compose.yml`, `server/Dockerfile.api`, `server/requirements.txt` (modified), `server/docs/schema.dbml` (deleted, digantikan `docs/DATABASE_DESIGN.dbml`), `docs/` (untracked).

### 1.2 Backend (`server/`)

Struktur berdasarkan **tipe teknis**: `api/v1/endpoints`, `crud`, `models`, `schemas`, `core`, `db`.

| Area | Kondisi | Penilaian |
|---|---|---|
| Auth | Login, refresh, logout, change-password; JWT access+refresh (HS256, PyJWT); password via `pwdlib` (argon2); `require_role()` dependency | Benar dan fungsional. Mekanisme refresh+blocklist lebih rumit dari kebutuhan |
| Token revocation | Redis `SETEX revoked_token:{jti}`; dicek di **setiap** request terotentikasi | Satu-satunya alasan API bergantung pada Redis untuk runtime normal |
| Users | CRUD admin; password awal = NIP/NRP + `must_change_password` | Benar. Tidak ada `is_active` (padahal diminta PROJECT_CONTEXT §3.1) |
| Courses | CRUD admin + assign dosen (`user_courses`) | Benar |
| Classes | CRUD admin; `classes.user_course_id` (satu kelas = satu dosen+matkul); `class_students` ada di model **tetapi belum ada endpoint** | Fungsional, ada bug kecil di `_build_class_name` (§9) |
| Jobs | `POST /test-job`, `GET /test-job/{id}` memanggil `ping()` | **Sisa percobaan.** Dipakai halaman `/` Next.js |
| Worker | `worker/run_worker.py`, `redis_conn.py`, `tasks/dummy.py` | Kerangka kosong, tanpa logika bisnis |
| DB | SQLAlchemy sync (`psycopg2`), `SessionLocal` per request, 11 migration Alembic | Baik. Sync SQLAlchemy sudah tepat untuk skala ini |
| Seed | `python -m app.db.seed` (397 baris) | Berguna untuk demo; pertahankan |
| Test | **Tidak ada** test di server | Risiko, lihat §9 |

Total endpoint: auth (5 + 5 endpoint `test-*`), users (5), courses (5 + 3 assignment), classes (5), jobs (2).

### 1.3 Frontend (`client/`)

| Area | Kondisi | Penilaian |
|---|---|---|
| Framework | Next.js 16.3 App Router, `output: "standalone"` | Semua halaman `"use client"`; SSR tidak dipakai |
| Halaman | `/login` (193 baris), `/admin`, `/lecturer`, `/student` (masing-masing ±40 baris placeholder "Selamat datang + Logout"), `/` (halaman tes job) | Hanya login yang nyata. UI utama belum ada |
| Auth | `features/auth/` 8 file: `api`, `auth-service`, `storage`, `use-auth`, `use-login-form`, `auth-guard`, `types`, `index` + `proxy.ts` | Terlalu terpecah untuk fungsi login/logout; `useAuth` bukan context |
| Token | Disimpan di **cookie non-HttpOnly** (`document.cookie`) | Bisa dibaca JS (risiko XSS); dibaca oleh `proxy.ts` untuk redirect |
| UI kit | shadcn gaya `base-vega` (button, checkbox, input, label) | Wajar, sesuai desain Figma |
| Test | 1 file `auth.test.ts`, script `npm test` memakai `rm -rf /tmp/...` | Tidak portable di Windows non-bash |
| Desain acuan | `UI_DESIGN.md` mendeskripsikan prototype **Vite + React Router + Recharts** | Tidak cocok dengan Next.js yang dipakai sekarang |

### 1.4 Infrastruktur

`docker-compose.yml` mendefinisikan 5 service: `postgres:16-alpine`, `redis:7-alpine`, `api`, `worker`, `client`.

Masalah konkret:

- `postgres:16-alpine` **tidak menyertakan pgvector**, padahal DATABASE_DESIGN memakainya. Perlu image `pgvector/pgvector:pg16`.
- Port `5432` dan `6379` dipublikasikan ke host tanpa kebutuhan jelas.
- `api` tidak menjalankan `alembic upgrade head` saat start; `CORS_ORIGINS` tidak diteruskan.
- `.env.example` hanya berisi 3 variabel Postgres; `JWT_*` dan `REDIS_*` tidak terdokumentasi (padahal wajib).
- `client/Dockerfile`: baris `COPY ... /public` dikomentari karena folder `public/` tidak ada; `NEXT_PUBLIC_API_BASE_URL` adalah variabel **build-time** tetapi tidak diberikan sebagai build arg (saat ini jatuh ke default `localhost:8000`, kebetulan benar untuk browser lokal).
- `Dockerfile.worker` hanya menyalin `worker/` dan memakai `requirements.txt` penuh.
- Belum ada volume untuk file materi.

---

## 2. Temuan Kompleksitas dan Overengineering

Legenda: 🟢 diperlukan · 🟡 berguna tapi bisa disederhanakan · 🔴 terlalu kompleks untuk kebutuhan sekarang · ⚫ sisa/tidak dipakai · 🔁 duplikat

| # | Komponen | Kategori | Temuan |
|---|---|---|---|
| 1 | Redis (service + `redis_client.py` + `redis_conn.py`) | 🔴 | Dua fungsi: antrean RQ dan blocklist token. Keduanya bisa dihilangkan (§5, §4) |
| 2 | RQ worker (`worker/`, `Dockerfile.worker`, service `worker`, `rq`, `croniter`) | ⚫🔴 | Hanya `ping()`. Proses nyata (ekstraksi, segmentasi, generasi) akan berjalan di API via `BackgroundTasks` |
| 3 | `api/v1/endpoints/jobs.py` + halaman `/` Next.js | ⚫ | Endpoint dan UI percobaan |
| 4 | Endpoint `GET /auth/test-auth`, `test-admin`, `test-student`, `test-lecturer`, `test-lecturer-student` | ⚫ | Debug. `test-auth` dipakai client sebagai "verifikasi sesi" → ganti dengan `GET /auth/me` |
| 5 | Refresh token + blocklist Redis + endpoint `/auth/refresh` | 🔴 | Untuk aplikasi PA satu institusi, satu access token berumur beberapa jam + cek `is_active` di DB sudah cukup (§4.4) |
| 6 | Layer `crud/` (5 file) + exception khusus per entitas | 🔴 | Wrapper tipis di atas SQLAlchemy; `DuplicateXError` dibuat hanya untuk dipetakan ke 409 satu langkah di atasnya. Duplikasi pengecekan: endpoint memanggil `get_user_by_email` lalu `create_user` yang menangkap `IntegrityError` lagi |
| 7 | Struktur folder per tipe teknis (`models/`, `schemas/`, `crud/`, `api/endpoints/`) | 🟡 | Untuk 5 entitas masih nyaman. Untuk ±12 domain termasuk pipeline AI, satu fitur tersebar di 4 folder |
| 8 | Prefix `/api/v1` | 🟡 | Versioning tidak dibutuhkan. Cukup `/api` (atau tanpa prefix). Murah untuk dipertahankan; tidak perlu dikerjakan sekarang |
| 9 | `core/config.py` memakai `os.getenv` + `python-dotenv`, `db/base.py` memuat `.env` sendiri | 🔁 | Dua tempat membaca env. Gunakan satu `Settings` (pydantic-settings) |
| 10 | Frontend `features/auth/` 8 file + `proxy.ts` | 🟡 | `auth-service`, `api`, `storage`, `use-auth` bisa jadi 1 file `auth.tsx` (context + fungsi). `proxy.ts` hanya redirect kosmetik; keamanan sebenarnya ada di API |
| 11 | Next.js (SSR, `proxy.ts`, standalone build) | 🔴 | Tidak ada kebutuhan SSR/SEO untuk aplikasi di balik login |
| 12 | DATABASE_DESIGN: 23 tabel | 🟡 | Lihat §6. Kolom/tabel turunan sudah dihindari (bagus); yang berlebih adalah tabel junction generasi dan `refresh_tokens` |
| 13 | DATABASE_DESIGN: abstraksi storage (`save/open/delete`) agar bisa ganti ke S3 | 🟡 | Dua fungsi pada folder lokal cukup. Tidak perlu interface |
| 14 | Proposal: Qdrant, MinIO, NestJS, LangChain, "Message Broker" | 🔴 | Tidak ada satupun yang memiliki kebutuhan nyata di skala PA. Sudah diakui di DATABASE_DESIGN §2.2 (#1, #2) |
| 15 | Proposal: dukungan multi-provider LLM (GPT/Gemini/Claude/Llama) | 🟡 | Cukup satu provider; "dapat diganti" berarti **satu file** yang berisi satu fungsi |
| 16 | `unstructured` (implisit di proposal: elemen `Title`, `NarrativeText`) | 🔴 | Library berat (puluhan dependency, model OCR). Cukup PyMuPDF + python-docx + python-pptx (§5.5) |
| 17 | Dependency `requirements.txt` | 🔴 | Dump `pip freeze` (§8) |

**Yang bukan overengineering (sengaja tidak saya usik):** migration Alembic, UUID primary key, satu tabel `users` dengan `role`, `require_role()` sebagai dependency, hard delete + `ON DELETE CASCADE`, `must_change_password`, seed script, hashing argon2.

---

## 3. Bagian yang Harus Dipertahankan

| Bagian | Alasan |
|---|---|
| Model SQLAlchemy `User`, `Course`, `UserCourse`, `Class`, `ClassStudent` + 11 migration | Benar, konsisten dengan hard delete + cascade. Perubahan skema berikutnya cukup migration baru |
| `core/security.py` (hash + JWT) | Ringkas dan benar (perlu perbaikan kecil, §9) |
| `deps.py`: `get_db`, `get_current_user`, `require_role` | Pola dependency FastAPI yang idiomatis dan sudah cukup |
| Seluruh endpoint admin untuk users/courses/classes (logika dan skema Pydantic) | Fungsional. Hanya dipindah/diringkas, bukan ditulis ulang |
| `db/seed.py` | Penting untuk demo dan pengujian |
| Alembic | Diwajibkan PROJECT_CONTEXT §8 |
| Tailwind 4 + design token Figma + komponen shadcn yang ada | Sesuai prototype; tidak perlu dibongkar |
| Halaman login (`login/page.tsx`, `use-login-form`) | Sudah mengikuti desain; tetap dipakai apa pun keputusan di §7.1 |
| Docker untuk PostgreSQL | Tetap, dengan image pgvector |
| Prinsip DATABASE_DESIGN: satu tabel `users`, topik di level mata kuliah, `material_segments`, soal AI dipisah dari bank soal (`generated_questions` → `questions`), embedding di PostgreSQL | Keputusan yang sudah masuk akal dan terdokumentasi |

---

## 4. Bagian yang Perlu Disederhanakan

### 4.1 Layer `crud/` → langsung di router, helper hanya jika dipakai ≥ 2 tempat

Contoh sekarang (create user): endpoint → `get_user_by_email` → `create_user` (hash, add, commit, tangkap `IntegrityError`, `raise DuplicateEmailError`) → endpoint menangkap `DuplicateEmailError` → 409. Cukup:

```python
@router.post("", response_model=UserOut, status_code=201)
def create_user(payload: UserCreate, db: Session = Depends(get_db), _=Depends(require_role(ADMIN))):
    user = User(**payload.model_dump(), hashed_password=hash_password(default_password(payload)))
    db.add(user)
    try:
        db.commit()
    except IntegrityError:          # unique index email — satu-satunya sumber kebenaran
        db.rollback()
        raise HTTPException(409, "Email already registered")
    return user
```

Satu pengecekan (unique index), bukan dua. Fungsi helper dipertahankan hanya untuk logika yang dipakai berulang, misalnya `get_or_404(db, Model, id)`.

### 4.2 Struktur backend → per domain, tanpa layer tambahan

Lihat §7 dan §8. Prinsip: satu folder per fitur berisi `models.py`, `schemas.py`, `router.py`; file `service.py`/pipeline **hanya** ada pada domain yang memang punya logika non-CRUD (materi, generasi soal).

### 4.3 Konfigurasi

Satu `Settings(BaseSettings)` (pydantic-settings) yang dipakai `db/base.py`, `security.py`, dan semua modul. `JWT_SECRET_KEY` wajib (tanpa default kosong) agar aplikasi gagal start jika lupa diisi.

### 4.4 Autentikasi: satu access token, tanpa refresh dan tanpa Redis

Rekomendasi:

- Login → access token JWT (mis. 8 jam; atur lewat `JWT_EXPIRE_MINUTES`).
- `get_current_user` memuat user dari DB di setiap request (sudah dilakukan) dan menolak jika `is_active = false` → **penonaktifan akun berlaku seketika** tanpa blocklist.
- Logout = client menghapus token. Tidak ada revocation server-side.
- Hapus: `/auth/refresh`, `RefreshRequest`, claim `jti`, `token_blocklist`, `redis_client`, tabel `refresh_tokens` dari rancangan.

Konsekuensi yang jujur: token curian tetap valid sampai kedaluwarsa (maks 8 jam) kecuali akun dinonaktifkan atau `JWT_SECRET_KEY` diganti. Untuk aplikasi akademik internal skala PA ini risiko yang dapat diterima, dan dapat ditutup nanti dengan tabel `refresh_tokens` bila benar-benar dibutuhkan (rancangannya sudah ada di DATABASE_DESIGN §6.2). Pengguna akan login ulang setiap ±8 jam; wajar untuk sesi ujian/kerja dosen.

Alternatif jika ingin tetap ada refresh token: simpan di DB (bukan Redis). Tetap tanpa Redis, tetapi menambah tabel dan endpoint. Saya tidak merekomendasikannya untuk sekarang.

### 4.5 Frontend auth

- Ganti `useAuth()` (hook yang menjalankan `verifySession()` **di setiap pemanggilan**) menjadi satu `AuthProvider` + `useAuth()` yang membaca context. Saat ini `AuthGuard` dan setiap halaman masing-masing memanggil `/auth/test-auth` → request berulang per render tree.
- Tambahkan **satu** interceptor axios yang menempelkan `Authorization` dan menangani 401 (redirect ke login), supaya tiap pemanggil API tidak menulis header sendiri (sekarang `logoutApi` dan `verifySessionApi` melakukannya manual).
- Verifikasi sesi lewat `GET /auth/me` (mengembalikan `UserOut`), bukan endpoint `test-auth`.
- Penyimpanan token: `localStorage` cukup (sama-sama dapat dibaca JS seperti cookie saat ini, tetapi lebih sederhana, dan tidak dikirim otomatis ke server). Opsi yang lebih aman, token di cookie HttpOnly diset oleh API, ditolak karena menambah kompleksitas CORS/CSRF yang tidak sebanding.

---

## 5. Evaluasi Per Topik yang Diminta

### 5.1 Background processing — apakah perlu worker terpisah?

**Tidak perlu.** Berikut perbandingannya untuk dua proses panjang di ExamManager: (a) pemrosesan materi (ekstraksi → segmentasi (LLM) → chunking → embedding), (b) generasi soal (retrieval → LLM → parsing).

| Pendekatan | Cara kerja | Restart server | Error handling | Status job | Kompleksitas |
|---|---|---|---|---|---|
| **Sinkron di request** | API menunggu sampai selesai | Request putus, tidak ada hasil | Langsung ke HTTP error | Tidak perlu | Terendah, tapi **tidak cocok untuk (a)**: materi besar bisa makan menit → timeout browser/proxy |
| **FastAPI `BackgroundTasks` + kolom status di DB** ✅ | Endpoint menyimpan baris `status='pending'`, menjadwalkan fungsi, langsung membalas 202; fungsi berjalan setelah respons di threadpool; update `status` di tiap tahap; frontend polling `GET /materials/{id}` | Task yang sedang berjalan **hilang**; baris tertinggal di `extracting`/`processing` | `try/except` di fungsi task → `status='failed'` + `error_message` | Sudah ada di desain (`materials.processing_status`, `question_generations.status`) | Rendah, tanpa dependency baru |
| In-process poller (thread yang mengambil baris `pending` dengan `FOR UPDATE SKIP LOCKED`) | Thread latar di API memindai tabel | Tahan restart (baris `pending` diambil lagi) | Sama, + retry mudah | Sama | Sedang (±50 baris kode) |
| RQ / Celery + Redis + worker | Proses dan container terpisah | Tahan restart | Retry bawaan | Di Redis + DB | Tinggi: 2 service, Dockerfile, dependency, serialisasi argumen, sinkronisasi dua proses ke DB |

**Rekomendasi: `BackgroundTasks` + status di DB + pemulihan saat startup.**

Praktik yang membuatnya aman:

1. **Gunakan `def` biasa (bukan `async def`)** untuk fungsi task. Starlette menjalankannya di threadpool, sehingga ekstraksi PDF dan pemanggilan LLM sinkron tidak memblokir event loop.
2. **Buka `SessionLocal()` sendiri di dalam task.** Session milik request sudah ditutup saat task berjalan.
3. **Update status per tahap dan commit di tiap tahap** supaya UI bisa polling dan sebagian kemajuan tersimpan.
4. **Pemulihan restart:** pada `startup`, ubah semua `processing_status IN (extracting, segmenting, embedding)` dan `generation_status = processing` menjadi `failed` dengan pesan "Terhenti karena server restart" (±10 baris). UI menyediakan tombol **"Proses ulang"** (sudah ada di desain: hapus segmen → status kembali `pending`). Ini lebih jujur dan sederhana daripada mencoba melanjutkan setengah jalan.
5. **Satu proses uvicorn** (tanpa `--workers N`) untuk tahap ini. Dengan banyak worker proses, pemulihan startup bisa menandai job milik proses lain. Satu proses lebih dari cukup untuk demo/pengujian PA.
6. **Batasi konkurensi** dengan `threading.Semaphore(2)` di sekitar bagian LLM/embedding agar 20 upload bersamaan tidak membuat API kehabisan thread atau terkena rate limit provider.
7. **Timeout dan retry sederhana** (3 kali, backoff) di pemanggil LLM, bukan di framework job.

Kapan layak naik ke poller/RQ: bila ada kebutuhan *nyata* (banyak pengguna konkuren, job > 10 menit rutin, perlu retry otomatis lintas restart). Skemanya sudah netral (status di DB), sehingga migrasi nanti tidak mengubah tabel. Dikatakan eksplisit di DATABASE_DESIGN §13.4.

Generasi soal (b) biasanya 10–60 detik. Boleh disinkron untuk versi pertama, tetapi saya sarankan memakai mekanisme yang sama dengan (a) supaya hanya ada **satu pola** untuk dipelajari/diuji, dan supaya `started_at`/`completed_at` (data evaluasi kinerja di proposal) tercatat seragam.

### 5.2 Retrieval / RAG dan vector database

- **Qdrant: tidak perlu.** Skala pencarian adalah ratusan–ribuan chunk per mata kuliah, selalu difilter per topik. Alasan lengkap sudah benar di DATABASE_DESIGN §11.2.
- **pgvector di PostgreSQL: pertahankan sebagai rencana**, tetapi **diimplementasikan terakhir** setelah pipeline topik→chunk→generasi berjalan. Alasan: proposal (judul, tujuan #2, bab 3.2.3) menyebut RAG dengan embedding; PROJECT_CONTEXT §5.2 melarang mengubah pendekatan penelitian secara diam-diam. Kolom `embedding` nullable sehingga pipeline tidak bergantung padanya, dan memungkinkan eksperimen perbandingan **topic-only vs topic+vector** untuk Bab 4.
- Perubahan infrastruktur yang dibutuhkan: image `pgvector/pgvector:pg16` dan satu migration `CREATE EXTENSION vector`.
- **Embedding lewat API provider** (mis. endpoint embedding dari penyedia LLM yang sama), **bukan** model lokal `sentence-transformers` (menarik PyTorch ±2 GB ke image).

### 5.3 Integrasi LLM

Satu modul `app/llm.py` dengan satu fungsi inti, mis. `generate_json(prompt, schema) -> dict`, ditambah `embed(texts) -> list[list[float]]`. Output divalidasi dengan Pydantic; bila gagal parse, coba ulang sekali lalu tandai `failed`. Mengganti provider = mengedit satu file. **Tidak ada** interface/factory/registry provider. LangChain tidak dibutuhkan: yang dilakukan hanyalah string prompt + satu panggilan API + parse JSON.

### 5.4 Pemrosesan dokumen

Segmentasi topik 3 mode dari proposal (numbering / overview / full-LLM) dipertahankan sebagai **fungsi biasa** (`detect_numbering()`, `find_overview()`, `segment_with_llm()`), bukan hierarki class strategy.

Ekstraksi memakai tiga library ringan dan menghasilkan satu struktur sederhana `[{type: "title"|"text", text, page}]`:

| Format | Library | Cara mendeteksi `title` |
|---|---|---|
| PDF | **PyMuPDF** | ukuran/bold font di atas rata-rata |
| DOCX | `python-docx` | style `Heading N` |
| PPTX | `python-pptx` | judul slide (placeholder title) |
| TXT | bawaan Python | baris pendek bernomor/kapital |

Catatan lisensi: PyMuPDF berlisensi AGPL. Untuk PA ini tidak masalah; jika ada kekhawatiran, `pypdf` bebas lisensi tetapi tidak memberi informasi font (deteksi judul jadi lebih lemah).

### 5.5 File storage

Folder lokal pada volume Docker (`/data/materials/{course_id}/{material_id}/...`), dua fungsi `save_file()` dan `delete_file()`. Tanpa MinIO/S3 dan tanpa kelas abstraksi. `elements.json` (hasil ekstraksi) disimpan di sebelah file asli seperti pada desain.

---

## 6. Evaluasi Database Design

### 6.1 Selisih desain vs kode

| Hal | DATABASE_DESIGN.md | Kode saat ini | Rekomendasi |
|---|---|---|---|
| Penugasan dosen–mata kuliah | `course_lecturers` | `user_courses` | **Pertahankan `user_courses`** (sudah ada + migration; proposal juga memakai nama ini). Tidak perlu rename |
| Dosen pengajar kelas | `class_lecturers` (M:N) | `classes.user_course_id` (satu dosen per kelas) | **Pertahankan model kode.** Menghilangkan satu tabel dan satu aturan integritas ("dosen kelas harus ada di dosen matkul") karena terpenuhi otomatis lewat FK |
| Kelas terhadap mata kuliah | `classes.course_id` | via `user_course_id` | Pertahankan kode |
| Kolom kelas | `semester`, `academic_year` format `YYYY/YYYY` | `academic_year` int, `term` enum, jadwal/ruang, `class_index` | Pertahankan kode (lebih kaya dan sudah dimigrasi) |
| `users.is_active` | Ada (aktivasi/nonaktif) | **Belum ada** | **Tambahkan** (satu kolom + migration); dibutuhkan §4.4 |
| `users.email` lowercase | Wajib | Belum dinormalisasi | Normalisasi di schema Pydantic |
| `refresh_tokens` | Ada | — | **Hapus dari rancangan** (§4.4) |
| Kepemilikan materi/topik/soal | A1: milik mata kuliah | — | Rekomendasi: kolom `course_id`; akses dosen divalidasi dengan "dosen ada di `user_courses` matkul tsb." |

### 6.2 Tabel yang direkomendasikan per fase

| Fase | Tabel | Jumlah |
|---|---|---|
| **Sudah ada** | `users`, `courses`, `user_courses`, `classes`, `class_students` | 5 |
| **Primary scope berikutnya** | `materials`, `topics`, `material_segments`, `material_chunks`, `question_generations`, `generated_questions`, `questions`, `question_options` | 8 |
| **Ditunda** (sudah ditunda di PROJECT_CONTEXT §10) | `exam_packages`, `exam_package_questions`, `exam_assignments`, `exam_attempts`, `exam_answers` | 5 — **jangan dibuatkan migration sekarang** |
| **Dihapus dari rancangan** | `refresh_tokens`, `class_lecturers`, `question_generation_materials`, `question_generation_topics`, `question_generation_chunks` | 5 |

Total primary scope: **13 tabel** (bukan 23).

Pengganti tabel junction generasi: pada `question_generations` cukup kolom `params JSONB` (topik, materi, instruksi tambahan) dan `context_chunk_ids UUID[]` / JSONB (chunk yang masuk prompt, berurutan). Ini tetap cukup untuk jejak RAG dan evaluasi (konteks apa yang dipakai), tanpa tiga tabel dan tiga set FK. Jika Anda lebih suka integritas FK penuh untuk bukti penelitian, `question_generation_chunks` bisa dipertahankan satu-satunya — keputusan Anda (§11, pertanyaan 4).

`material_segments`: **tetap dipertahankan.** Alternatif (chunk langsung punya `topic_id`) menghemat satu tabel tetapi menghilangkan batas segmen yang dipakai untuk koreksi topik oleh dosen. Biayanya hanya satu join; tidak layak diperdebatkan lagi.

Tambahan kecil: `used_count`/`last_used_at` pada chunk dipertahankan (eksplisit di proposal untuk menjaga variasi soal).

---

## 7. Rekomendasi Arsitektur Final

### 7.1 Keputusan yang perlu persetujuan Anda: Next.js atau Vite

| | Tetap Next.js (status quo) | Pindah ke Vite + React Router (**rekomendasi**) |
|---|---|---|
| Biaya sekarang | 0 | Memindahkan ±1.000 baris (login, auth, komponen ui) — sekitar setengah hari |
| Porting prototype Figma (Vite + React Router, belasan halaman) | Semua `Link`, `useNavigate`, `routes.tsx` harus diterjemahkan ke file-based routing App Router; tiap halaman `"use client"` | Hampir copy-paste, `routes.tsx` dipakai apa adanya |
| SSR/SEO | Tidak dipakai | Tidak dibutuhkan |
| Build/deploy | `standalone` Node server (container berisi runtime Node) | Hasil build statis, disajikan nginx atau bahkan oleh FastAPI/`serve` |
| Risiko pemeliharaan | Next 16 punya breaking changes (tercatat di `client/AGENTS.md`); `proxy.ts` | API stabil, lebih sedikit konsep |
| Kesesuaian dokumen | Proposal menulis Next.js | PROJECT_CONTEXT hanya menulis "React"; UI_DESIGN menulis Vite |

Rekomendasi: **pindah ke Vite sekarang selagi frontend baru ±1.000 baris**, karena biaya meningkat dengan setiap halaman yang dibangun. Bila Anda lebih suka tetap Next.js karena tertulis di proposal, itu bisa dijalankan; semua rekomendasi lain di dokumen ini tidak bergantung pada pilihan ini. Perbedaan dengan proposal tetap perlu dicatat di Bab 3.

### 7.2 Gambaran umum

```
Browser ── HTTPS/JSON (Bearer JWT) ──► FastAPI (satu proses) ──► PostgreSQL 16 + pgvector
 React SPA                                │  ├─ BackgroundTasks: ekstraksi, segmentasi, embedding, generasi
 (Vite)                                   │  ├─ Volume /data: file materi
                                          │  └─ HTTPS ──► LLM API (+ Embedding API)
```

Docker Compose: **3 service** — `postgres` (pgvector), `api`, `client` (nginx statis; saat development cukup `pnpm dev`).

### 7.3 Backend

- **Satu aplikasi FastAPI**, modul per domain. Router dipasang di `main.py`; tanpa prefix versi (atau `/api`).
- **Request–response**: CRUD biasa langsung di router dengan SQLAlchemy session dari `Depends(get_db)`.
- **Service/pipeline hanya** di `materials/` (ekstraksi, segmentasi, chunking, embedding) dan `generation/` (retrieval, prompt, parsing). Di sinilah logika non-trivial berada.
- **Autentikasi**: satu JWT access token; `get_current_user` memeriksa DB dan `is_active`; `require_role()` seperti sekarang; helper `require_course_access(db, user, course_id)` untuk memastikan dosen hanya mengakses matkul yang ditugaskan (aturan integritas 9 di DATABASE_DESIGN §13.3).
- **Pemrosesan materi**: `POST /courses/{id}/materials` (multipart) → simpan file → insert `materials(status='pending')` → `BackgroundTasks.add_task(process_material, id)` → 202. Tahap: `extracting → segmenting → chunking → embedding → ready|failed`.
- **Generasi soal**: `POST /courses/{id}/generations` → insert `question_generations(status='pending')` → background task → polling → dosen meninjau `generated_questions` → `POST .../accept` menyalin ke `questions` (+ `question_options`) dan memperbarui `used_count`/`last_used_at` chunk.
- **RAG**: retrieval utama topic-based + least-used (SQL §11.3 DATABASE_DESIGN); opsi pgvector `ORDER BY embedding <=> :q` di dalam topik; keduanya dicatat sehingga dapat dibandingkan di Bab 4.
- **LLM**: `app/llm.py` (generate JSON + embed). Tanpa LangChain.
- **Migration**: Alembic dijalankan oleh `entrypoint` API saat start (`alembic upgrade head && uvicorn ...`).

### 7.4 Frontend

- React + TypeScript + Tailwind 4 + shadcn (sudah ada), **React Router**, `axios` dengan satu instance + interceptor.
- Struktur per fitur (`features/materials`, `features/questions`, …) yang berisi halaman, komponen, dan panggilan API fitur tersebut. Komponen bersama (`shared/ui`) hanya untuk yang benar-benar dipakai ≥ 2 fitur — sejalan dengan `shared/ui.tsx`/`kit.tsx` di UI_DESIGN.
- Polling sederhana (`setInterval` 2–3 detik) untuk status materi/generasi. Tanpa WebSocket/SSE, tanpa state-management library, tanpa React Query pada tahap awal.
- Hindari mock data begitu satu fitur terhubung ke API (aturan PROJECT_CONTEXT §9).

### 7.5 Struktur folder yang direkomendasikan

```
exam-manager/
├─ docker-compose.yml          # postgres (pgvector), api, client
├─ .env.example                # SEMUA variabel (POSTGRES_*, JWT_*, LLM_*, CORS_ORIGINS)
├─ docs/
├─ server/
│  ├─ Dockerfile
│  ├─ requirements.txt         # ±12 dependency langsung
│  ├─ alembic/ , alembic.ini
│  ├─ app/
│  │  ├─ main.py               # FastAPI(), CORS, include_router, startup recovery
│  │  ├─ config.py             # Settings (pydantic-settings)
│  │  ├─ database.py           # engine, SessionLocal, Base, get_db
│  │  ├─ security.py           # hash password, buat/baca JWT
│  │  ├─ deps.py               # get_current_user, require_role, require_course_access
│  │  ├─ llm.py                # generate_json(), embed()          (tahap AI)
│  │  ├─ storage.py            # save_file(), delete_file()        (tahap materi)
│  │  ├─ auth/        router.py, schemas.py
│  │  ├─ users/       models.py, schemas.py, router.py
│  │  ├─ academic/    models.py, schemas.py, courses.py, classes.py   # course, user_course, class, class_student
│  │  ├─ materials/   models.py, schemas.py, router.py, extract.py, segment.py, chunk.py
│  │  ├─ topics/      models.py, schemas.py, router.py
│  │  ├─ generation/  models.py, schemas.py, router.py, retrieval.py, prompts.py, run.py
│  │  ├─ questions/   models.py, schemas.py, router.py      # bank soal + options
│  │  └─ seed.py
│  └─ tests/                   # pytest + TestClient (auth, RBAC, parser output LLM, segmentasi)
└─ client/                     # Vite + React + TS
   ├─ index.html, vite.config.ts
   └─ src/
      ├─ main.tsx, routes.tsx
      ├─ lib/       api.ts (axios + interceptor), auth.tsx (context), utils.ts
      ├─ components/ui/        # shadcn
      ├─ shared/               # shell/layout, komponen lintas-fitur
      └─ features/
         ├─ auth/ admin/ lecturer/ student/
         └─ (materials, topics, generation, question-bank di bawah lecturer/ atau fitur masing-masing)
```

Catatan: nama `class_.py` (karena `class` kata kunci) menjadi tidak perlu dengan folder `academic/`. Pemecahan modul **tidak menambah layer**; tiap folder hanya mengelompokkan file satu fitur.

---

## 8. Dependencies

### 8.1 Backend

`requirements.txt` saat ini ±60 baris hasil `pip freeze`. Paket langsung yang benar-benar diimpor kode: `fastapi`, `uvicorn`, `sqlalchemy`, `alembic`, `psycopg2-binary`, `pydantic` (+ `email-validator` untuk `EmailStr`), `PyJWT`, `pwdlib[argon2]`, `python-dotenv`, `python-multipart` (upload), `redis`, `rq`.

| Paket | Status | Keterangan |
|---|---|---|
| `redis`, `rq`, `croniter` | **Hapus** | Tergantikan `BackgroundTasks`; `croniter` hanya dependency transitif RQ |
| `passlib[bcrypt]`, `bcrypt` | **Hapus** | Tidak diimpor; hashing memakai `pwdlib` (argon2). Ada dua library hashing di file yang sama |
| `sentry-sdk` | **Hapus** | Tidak dipakai |
| `fastapi-cli`, `fastapi-cloud-cli`, `rich-toolkit`, `typer`, `rignore`, `fastar`, `detect-installer`, `rich`, `Pygments`, `shellingham`, `markdown-it-py`, `mdurl`, `click` | **Hapus** | Tooling CLI `fastapi[standard]`; container memakai `uvicorn` langsung |
| `Jinja2`, `MarkupSafe` | **Hapus** | Tidak ada template |
| `PyYAML`, `python-dateutil`, `six`, `dnspython`, `urllib3`, `certifi`, `idna`, `h11`, `httpcore`, `anyio`, `annotated-*`, `typing-*`, `greenlet`, `Mako`, `starlette`, `pydantic_core`, `uvloop`, `httptools`, `watchfiles`, `websockets` | **Jangan ditulis manual** | Dependency transitif; akan terpasang otomatis |
| `httpx` | Pertahankan **bila** dipakai (klien LLM atau `TestClient`) | Dibutuhkan TestClient; tulis eksplisit saat ada tes |
| `pwdlib[argon2]` | Pertahankan, **beri pin versi** | Saat ini satu-satunya baris tanpa versi |
| `python-dotenv` | Ganti dengan `pydantic-settings` | Satu mekanisme konfigurasi |

Target `requirements.txt` sekarang (±10 baris): `fastapi`, `uvicorn[standard]`, `sqlalchemy`, `alembic`, `psycopg2-binary`, `pydantic-settings`, `email-validator`, `PyJWT`, `pwdlib[argon2]`, `python-multipart`. Pin versi hanya pada paket langsung; jika ingin reproduksibilitas penuh, gunakan `pip-compile`/`uv pip compile` ke file terkunci terpisah (bukan `pip freeze` yang dicampur edit manual).

Ditambahkan nanti saat fitur dikerjakan (bukan sekarang): `pymupdf`, `python-docx`, `python-pptx`, `pgvector`, SDK satu provider LLM, `pytest`.

**Tidak ditambahkan:** LangChain, `unstructured`, `sentence-transformers`/PyTorch, Celery, Qdrant client, MinIO/boto3, tiktoken (hitung token dengan perkiraan karakter/4 atau metrik dari respons API).

### 8.2 Frontend

| Paket | Status | Keterangan |
|---|---|---|
| `cn` | **Ganti** | Dipakai sebagai `import { cn } from "cn"`. Util shadcn standar adalah `clsx` + `tailwind-merge`; paket npm bernama `cn` bukan itu dan kemungkinan salah ketik/instal. Saya tidak dapat memverifikasi isinya (`node_modules` tidak terpasang). Ganti dengan 3 baris `cn()` standar di `lib/utils.ts` |
| `shadcn` (CLI) di `dependencies` | **Pindah ke devDependencies atau hapus** | Itu CLI scaffold, bukan runtime |
| `next`, `eslint-config-next` | Dihapus jika memilih Vite (§7.1) | Diganti `vite`, `@vitejs/plugin-react`, `react-router` |
| `@base-ui/react`, `class-variance-authority`, `lucide-react`, `tw-animate-css`, `tailwindcss`, `@tailwindcss/postcss` (atau `@tailwindcss/vite`), `axios`, `react`, `react-dom`, `prettier*`, `eslint`, `typescript` | Pertahankan | Dipakai atau sesuai desain |
| `recharts` | Tambahkan **nanti**, hanya saat halaman statistik dikerjakan | Ada di prototype |
| `@types/node ^20` | Selaraskan dengan Node 22 | Kosmetik |

---

## 9. Bug, Risiko, dan Utang Teknis yang Ditemukan

Diurutkan menurut dampak.

| # | Lokasi | Temuan | Dampak |
|---|---|---|---|
| 1 | `core/config.py` | `JWT_SECRET_KEY` default `""`. Bila `.env`/compose lupa diisi, token ditandatangani dengan kunci kosong tanpa error | **Keamanan** — siapa pun dapat memalsukan token |
| 2 | `api/v1/endpoints/auth.py` | Endpoint `test-auth`, `test-admin`, `test-student`, `test-lecturer`, `test-lecturer-student` aktif; `test_lecturer` didefinisikan dua kali (nama fungsi menimpa) | Permukaan serangan kecil + kebingungan |
| 3 | `main.py`, `jobs.py` | `GET /` "Hello World" dan `/test-job` terbuka tanpa autentikasi; tiap POST mengantre job | Endpoint debug publik |
| 4 | `client/features/auth/use-auth.ts` | Setiap pemanggilan `useAuth()` menjalankan `verifySession()` → request `/auth/test-auth` berulang (`AuthGuard` + halaman + tombol) | Request berlebih, kedipan loading |
| 5 | `client/features/auth/storage.ts` | Access/refresh token di cookie non-HttpOnly (+ user JSON di cookie 7 hari) | Terbaca JS (XSS); data user bisa basi |
| 6 | `crud/class_.py::_build_class_name` | Bila `class_index ≥ 26`, mengembalikan seluruh string alfabet (`str(CLASS_INDEX_LABELS)`), bukan label | Nama kelas salah |
| 7 | `core/security.py::decode_token` | Anotasi `-> str` padahal mengembalikan `dict` | Menyesatkan type checker |
| 8 | `endpoints/auth.py::logout` | Access token sudah dicabut **sebelum** refresh token divalidasi; bila refresh invalid → 401 tetapi access terlanjur dicabut | Perilaku tidak atomik (hilang bila auth disederhanakan §4.4) |
| 9 | `endpoints/auth.py` | `get_user_by_id` diimpor dari `app.api.deps` (re-export tak sengaja) | Impor rapuh |
| 10 | `models/user.py` | Tidak ada `is_active`; email tidak dinormalisasi lowercase | Menyalahi PROJECT_CONTEXT §3.1 dan DATABASE_DESIGN |
| 11 | `db/seed.py` | Password default semua akun `password123`; password awal akun nyata = NIP/NRP | Wajar untuk dev; **jangan dipakai di lingkungan demo publik**. `must_change_password` sudah menolong |
| 12 | `docker-compose.yml` | Port Postgres/Redis dibuka ke host; API tanpa `CORS_ORIGINS`; tidak ada migrasi otomatis | Mudah salah konfigurasi |
| 13 | `.env.example` | Tidak memuat `JWT_*`, `REDIS_*` | Orang lain tidak dapat menjalankan project |
| 14 | `server/` | **Nol test** untuk auth/RBAC/CRUD | Refactoring §10 berisiko tanpa jaring pengaman |
| 15 | `client` `npm test` | `rm -rf /tmp/...` tidak berjalan di PowerShell/CMD | Test tidak portable di Windows |
| 16 | `docs/` | Belum di-commit; `PROJECT_CONTEXT §14` menyebut dokumen yang belum ada (`FEATURE_SCOPE.md`, `SYSTEM_FLOW.md`, `SYSTEM_ARCHITECTURE.md`, `DEVELOPMENT_PLAN.md`) | Dokumentasi tidak lengkap/konsisten |
| 17 | Proposal vs implementasi | NestJS, Qdrant, MinIO, Redis Queue, LangChain, Next.js, "PPT" semuanya berbeda dari yang akan dibangun | **Risiko akademik**: penguji membaca Bab 3 lalu melihat sistem yang berbeda |

### Risiko yang perlu diperhatikan (di luar daftar bug)

- **Risiko akademik/proposal (tertinggi).** Proposal mencantumkan stack yang akan berbeda dari implementasi. PROJECT_CONTEXT dan DATABASE_DESIGN sudah mengakui hal ini, tetapi proposal belum direvisi. Disarankan membuat tabel "Perbedaan Rancangan vs Implementasi" (alasan: kesederhanaan, skala, satu database) untuk Bab 3/4, dan menyampaikannya ke dosen pembimbing lebih awal. Konsekuensi jujur dari rekomendasi ini: LangChain, Qdrant, NestJS, MinIO, dan Redis Queue tidak akan ada.
- **Kualitas segmentasi topik adalah risiko teknis terbesar, bukan arsitektur.** Itu inti kontribusi PA. Mode full-LLM pada dokumen panjang masih dibatasi context window; prototipe segmentasi pada 3–5 materi asli (PDF/PPTX) perlu dilakukan **sebelum** UI materi dibangun penuh.
- **Konsistensi file ↔ DB**: file dan DB tidak satu transaksi. Ikuti urutan di DATABASE_DESIGN §11.1 (simpan file → insert; hapus: delete row → hapus file).
- **Biaya dan rate limit LLM**: semua tahap AI berbayar. Simpan `raw_output`, tangani 429 dengan backoff, dan sediakan mock LLM (fungsi `generate_json` yang bisa diganti di tes).
- **Task latar belakang yang crash tanpa log**: bungkus seluruh isi task dalam `try/except` yang menulis `error_message`; jika tidak, status akan menggantung di `processing`.
- **Satu proses uvicorn** adalah asumsi desain (§5.1 butir 5). Mencatatnya di README agar tidak diubah tanpa sadar.
- **Ketergantungan frontend Figma**: prototype memakai mock statis dan `RoleShell` berbeda untuk dosen/admin. Rencanakan penyatuan shell saat porting supaya tidak membawa utang UI_DESIGN §13.

---

## 10. Rencana Refactoring Bertahap

Prinsip: setiap tahap berdiri sendiri, aplikasi tetap bisa dijalankan, dan **tidak ada penghapusan data**. Semua tahap menunggu persetujuan Anda. Tahap 0 tidak mengubah perilaku.

### Tahap 0 — Pengaman (½ hari)

1. Commit perubahan Docker/requirements yang sedang berjalan dan folder `docs/` (agar ada titik kembali).
2. Tambahkan `pytest` + `TestClient` dengan DB tes: login, `require_role` (403), CRUD users/courses/classes (happy path + 409). Ini jaring pengaman untuk tahap 1–3.

### Tahap 1 — Hapus yang tak terpakai (½ hari)

1. Hapus `worker/`, `Dockerfile.worker`, service `worker`, `jobs.py`, halaman `/` percobaan, endpoint `test-*`.
2. Hapus Redis **setelah** auth disederhanakan (tahap 2); sebelum itu Redis masih dipakai blocklist.
3. Rapikan `requirements.txt` (§8.1) dan `.env.example` (semua variabel).

### Tahap 2 — Sederhanakan auth (½–1 hari)

1. Migration: `users.is_active` (default true). Normalisasi email lowercase.
2. `JWT_SECRET_KEY` wajib; hapus refresh token, `jti`, blocklist, `redis_client`; tambah `GET /auth/me`; `get_current_user` menolak user nonaktif.
3. Hapus service `redis` dari compose; ganti image Postgres ke `pgvector/pgvector:pg16`.
4. Frontend: `AuthProvider` + interceptor axios + token di `localStorage`; ganti `test-auth` → `/auth/me`; hapus alur refresh.
5. Perbaiki bug #6 dan #7.

### Tahap 3 — Rapikan struktur backend (½–1 hari)

1. Pindahkan ke modul per domain (§7.5), `config.py` tunggal, gabungkan `crud/` ke router. Dikerjakan modul demi modul dengan tes tahap 0 sebagai pegangan; kode logika dipindah, bukan ditulis ulang.
2. API `entrypoint`: `alembic upgrade head` sebelum uvicorn. Sederhanakan compose (3 service, port DB opsional hanya di profil dev).

### Tahap 4 — Keputusan frontend (jika disetujui: Vite) (½–1 hari)

1. Buat scaffold Vite + React Router; pindahkan login, `components/ui`, `lib`, design token.
2. Porting shell + halaman placeholder per peran; hapus Next.js.
3. Tidak melakukan porting halaman prototype yang lebih besar sebelum backend fiturnya siap.

### Tahap 5 — Fitur baru (urutan PROJECT_CONTEXT §12)

1. Admin: endpoint `class_students` (model sudah ada), `is_active`, UI admin.
2. **Spike segmentasi** (±2–3 hari): skrip lepas yang mengekstrak 3–5 materi nyata → segmentasi 3 mode → lihat hasil. Hasil spike menentukan desain tabel final `materials`/`material_segments`.
3. Materi: tabel + upload + `BackgroundTasks` + status + startup recovery + UI daftar/status.
4. Topik dan chunk: tampilan, koreksi segmen.
5. Generasi soal (topic-based retrieval) → review → bank soal.
6. pgvector + embedding + perbandingan retrieval (untuk Bab 4).
7. Ditunda: ujian, penilaian esai, statistik.

Estimasi tahap 0–4 (fondasi): ±3–4 hari kerja. Ini menyiapkan lahan; nilai produk baru ada di tahap 5.

---

## 11. Pertanyaan dan Asumsi yang Memerlukan Keputusan Anda

| # | Pertanyaan | Asumsi saya jika tidak dijawab |
|---|---|---|
| 1 | **Frontend: pindah ke Vite atau tetap Next.js?** (§7.1) | Pindah ke Vite |
| 2 | **Auth: setuju satu access token (±8 jam), tanpa refresh token dan tanpa Redis?** (§4.4) | Ya |
| 3 | **Apakah model `user_courses` + `classes.user_course_id` (satu dosen per kelas) cukup, atau perlu team teaching per kelas (`class_lecturers`)?** (§6.1) | Cukup satu dosen per kelas |
| 4 | **Untuk jejak RAG, cukup JSONB/array di `question_generations`, atau Anda ingin tabel `question_generation_chunks` dipertahankan sebagai bukti relasional?** (§6.2) | JSONB/array |
| 5 | **Apakah embedding + pgvector wajib agar sesuai proposal ("RAG"), atau topic-based retrieval saja dapat diterima dosen pembimbing?** Ini menentukan apakah tahap 5.6 wajib. Saya sarankan tetap diimplementasikan di akhir sebagai perbandingan | Diimplementasikan di akhir |
| 6 | **Provider LLM dan embedding mana yang akan dipakai (dan apakah ada anggaran/kuota)?** Menentukan SDK dan batas konkurensi | Belum dipilih; satu provider via `llm.py` |
| 7 | **Bank soal/materi: dibagi semua dosen dalam satu mata kuliah (asumsi A1), atau pribadi per dosen?** | Dibagi per mata kuliah |
| 8 | **Apakah dosen pembimbing sudah mengetahui bahwa stack akan berbeda dari proposal (NestJS, Qdrant, MinIO, Redis, LangChain)?** | Belum; disarankan diberitahu sebelum tahap 5 |
| 9 | **Lingkungan demo/sidang:** satu laptop (Docker Compose lokal) atau server? Memengaruhi apakah perlu nginx/HTTPS | Compose lokal |
| 10 | Jumlah materi/ukuran PDF terbesar yang realistis? Menentukan apakah segmentasi full-LLM perlu dipecah per bagian | Belum diketahui; diuji di spike |

---

## 12. Ringkasan Perubahan yang Diusulkan (sekilas)

| Sebelum | Sesudah |
|---|---|
| 5 container (postgres, redis, api, worker, client) | 3 (postgres+pgvector, api, client) |
| Redis + RQ + dummy worker | Hilang; `BackgroundTasks` + status DB |
| Access + refresh token + blocklist Redis | Satu access token + cek `is_active` di DB |
| `crud/` + exception per entitas | Langsung di router, helper hanya bila berulang |
| Struktur per tipe teknis | Modul per domain |
| ±60 dependency pip (freeze) | ±10 langsung, bertambah sesuai fitur |
| Next.js 16 (semua client component) | Vite + React Router (sesuai prototype) — menunggu keputusan |
| 23 tabel di rancangan | 13 tabel primary scope; 5 ujian ditunda; 5 dihapus |
| Rencana: Qdrant, MinIO, LangChain, unstructured | pgvector, folder lokal, SDK langsung, PyMuPDF/python-docx/python-pptx |

Tidak ada yang di atas dikerjakan. Menunggu persetujuan dan jawaban atas §11 sebelum Tahap 0 dimulai.


---

## 13. Keputusan Final dan Referensi (ditambahkan setelah konsolidasi)

Audit di atas adalah **masukan**; keputusan resmi ada di [`PROJECT_DECISIONS.md`](PROJECT_DECISIONS.md). Tabel berikut memetakan rekomendasi audit ke keputusan final dan menandai yang **berbeda**.

| Topik | Rekomendasi audit | Keputusan final | Status | Rujukan |
|---|---|---|---|---|
| Arsitektur | Modular monolith FastAPI | Sama | Sesuai | D-01 |
| Frontend | Vite (menunggu keputusan) | Vite + React 19 + React Router; migrasi di M1 | Sesuai | D-02 |
| Auth | Satu access token, tanpa refresh/Redis | Sama; JWT 8 jam, user nonaktif ditolak, `must_change_password` ditegakkan backend | Sesuai + diperketat | D-05 |
| Proses latar | `BackgroundTasks`, tanpa RQ/Redis | Sama, dengan recovery startup, Semaphore, satu proses | Sesuai | D-06 |
| Struktur backend | Per domain, tanpa `crud/` | Sama | Sesuai | D-07 |
| Vector | pgvector, dibuat di akhir | pgvector; embedding di M8; dua mode retrieval dicatat per generasi | Sesuai | D-08, D-15 |
| File | Disk lokal + volume | Sama; path diturunkan dari konvensi (tanpa kolom path) | Sesuai | D-09 |
| LLM | Satu provider, SDK langsung | Sama; provider default Gemini (asumsi) | Sesuai, perlu konfirmasi | D-10, A-02 |
| Dokumen | PyMuPDF, python-docx, python-pptx | Sama | Sesuai | D-11 |
| Tipe PK / enum | Tidak dibahas rinci | **UUID dan enum VARCHAR dipertahankan** (mengikuti kode), bukan BIGINT/native enum rancangan lama | **Berbeda dari rancangan lama** | D-12 |
| Penugasan dosen | `user_courses`; pertimbangkan `class_lecturers` | `user_courses`; `class_lecturers` **tidak dibuat** | Sesuai | D-13 |
| Jejak RAG | JSONB atau tabel junction (pertanyaan) | **JSONB** (`params`, `context`); 3 tabel junction dihapus | Sesuai asumsi audit | D-14 |
| Tabel ujian | Tunda, jangan migrasi | 5 tabel ujian ditunda; tidak ada di skema | Sesuai | D-16 |
| Hapus data | Tidak dibahas | Hard delete + FK RESTRICT/SET NULL/CASCADE | Baru | D-04 |
| `questions.status` / `points` | Tidak dibahas | **Dihapus** (status review ada di `generated_questions`; poin milik ujian) | Baru | DATABASE_DESIGN §2 |
| API | Tidak dibahas | `/api/v1` dipertahankan; kode error konsisten | Baru | D-17 |
| Token di klien | Tidak dibahas | `localStorage` (risiko XSS diterima) | Baru | D-18 |
| Docker | 3 container | 3 container; image `pgvector/pgvector:pg16` | Sesuai | D-20 |
| Pengujian | Tambah pytest | pytest, LLM selalu di-mock | Sesuai | D-21 |

Jawaban atas 10 pertanyaan §11: #1 Vite (D-02); #2 ya (D-05); #3 satu dosen per kelas (D-13); #4 JSONB (D-14); #5 embedding + pgvector dipertahankan (D-08, D-15); #6 Gemini sebagai asumsi (A-02, **perlu konfirmasi**); #7 konten milik mata kuliah, dibagi antar dosen pengampu (D-13; **diubah 2026-12-13**: konten pribadi per dosen); #8 **belum dikonfirmasi** — dosen pembimbing perlu diberi tahu bahwa stack berbeda dari proposal (PROJECT_DECISIONS §4); #9 Compose lokal (D-20); #10 diuji di spike M3.

Dokumen hasil konsolidasi: [`PROJECT_CONTEXT.md`](PROJECT_CONTEXT.md), [`FEATURE_SCOPE.md`](FEATURE_SCOPE.md), [`PROJECT_DECISIONS.md`](PROJECT_DECISIONS.md), [`SYSTEM_ARCHITECTURE.md`](SYSTEM_ARCHITECTURE.md), [`SYSTEM_FLOW.md`](SYSTEM_FLOW.md), [`DATABASE_DESIGN.md`](DATABASE_DESIGN.md) / [`.dbml`](DATABASE_DESIGN.dbml), [`UI_DESIGN.md`](UI_DESIGN.md), [`DEVELOPMENT_PLAN.md`](DEVELOPMENT_PLAN.md). Versi lama: `docs/archive/`.

---

## 14. Final Review / Validasi Dokumentasi

Dilakukan setelah seluruh dokumen ditulis. Tidak ada kode, dependency, database, migration, konfigurasi Docker, atau file proposal yang diubah.

| # | Pemeriksaan | Hasil |
|---|---|---|
| 1 | Seluruh Markdown: heading berurutan, blok kode tertutup | Lulus (diperiksa mekanis) |
| 2 | Nama tabel di dokumen = DBML (13 tabel) | Lulus; tabel lama (`course_lecturers`, `class_lecturers`, `refresh_tokens`, tabel ujian) hanya muncul sebagai catatan "tidak dipakai/ditunda" |
| 3 | Fitur ↔ DB (FEATURE_SCOPE vs tabel) | Lulus; fitur Core punya tabel; fitur Ditunda tidak punya tabel |
| 4 | UI ↔ scope (UI_DESIGN §5 vs FEATURE_SCOPE) | Lulus; halaman di luar scope ditandai dan disembunyikan (§5.6) |
| 5 | Flow ↔ DB/backend (status, kolom, endpoint) | Lulus setelah koreksi: status kandidat memakai `review_status` = pending/accepted/rejected, `created_by_user_id`, opsi hanya untuk `multiple_choice` |
| 6 | Plan ↔ arsitektur (milestone, migration M0–M8) | Lulus setelah koreksi: extension `vector` dibuat di M8, bukan M0 |
| 7 | Teknologi lama yang bertentangan | Tidak ada instruksi tersisa; Next.js/Redis/RQ/LangChain/Qdrant/MinIO hanya disebut sebagai "tidak dipakai" atau kondisi awal |
| 8 | Keputusan beralasan | Lulus; D-01..D-22 berisi alasan, alternatif, konsekuensi |

**Koreksi saat validasi:** kalimat `.ppt` di DATABASE_DESIGN §5.6; rujukan D-xx di FEATURE_SCOPE; rujukan silang "§RAG/§Background" menjadi nama bagian yang benar; penamaan status/kolom di SYSTEM_FLOW; M0 di DEVELOPMENT_PLAN.

**Keterbatasan:** DBML belum dikompilasi dengan tool DBML dan diagram Mermaid belum dirender; diperiksa manual. SQL migration belum ditulis atau dijalankan.

**Asumsi yang perlu konfirmasi:** A-01..A-16 (PROJECT_DECISIONS §3), terutama A-02 (provider LLM), A-04 (embedding 768 dimensi), A-11 (satu proses uvicorn), A-13 (parameter chunk/segmentasi, ditetapkan di M3), dan pemberitahuan ke dosen pembimbing tentang perbedaan dari proposal.
