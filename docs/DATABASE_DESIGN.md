# ExamManager — Database Design

> Acuan tunggal untuk skema database **scope MVP**. Representasi ERD yang setara: [`DATABASE_DESIGN.dbml`](DATABASE_DESIGN.dbml) (buka di dbdiagram.io). Jika keduanya berbeda, perbaiki salah satunya, jangan dibiarkan.
> Keputusan dan alasan: [`PROJECT_DECISIONS.md`](PROJECT_DECISIONS.md). Alur data: [`SYSTEM_FLOW.md`](SYSTEM_FLOW.md). Fitur: [`FEATURE_SCOPE.md`](FEATURE_SCOPE.md).
> Versi sebelumnya (23 tabel, ID `BIGINT`, enum native) diarsipkan di [`archive/DATABASE_DESIGN.v1.md`](archive/DATABASE_DESIGN.v1.md).

## Daftar Isi

1. [Overview](#1-overview)
2. [Rekonsiliasi: desain v1 vs kode vs keputusan final](#2-rekonsiliasi-desain-v1-vs-kode-vs-keputusan-final)
3. [Konvensi](#3-konvensi)
4. [Daftar tabel](#4-daftar-tabel)
5. [Struktur tabel](#5-struktur-tabel)
6. [Relasi dan cardinality](#6-relasi-dan-cardinality)
7. [Normalisasi dan denormalisasi](#7-normalisasi-dan-denormalisasi)
8. [Strategi indexing](#8-strategi-indexing)
9. [CHECK constraint dan aturan integritas](#9-check-constraint-dan-aturan-integritas)
10. [File storage dan retrieval](#10-file-storage-dan-retrieval)
11. [Hard delete dan referential integrity](#11-hard-delete-dan-referential-integrity)
12. [Contoh alur data](#12-contoh-alur-data)
13. [Rancangan Tahap Ujian (rencana, D-46)](#13-rancangan-tahap-ujian-rencana-d-46)
14. [Rencana migration](#14-rencana-migration)

---

## 1. Overview

Satu database PostgreSQL 16 tanpa ekstensi tambahan (tanpa pgvector, D-33). Isi file materi tidak disimpan di database, melainkan di folder lokal (§10).

**13 tabel** dalam empat kelompok:

| Kelompok | Tabel | Status |
|---|---|---|
| Users & Academic | `users`, `courses`, `user_courses`, `classes`, `class_students` | **Sudah ada** (migration tersedia), dengan perubahan kecil di §14 |
| Material & RAG | `materials`, `topics`, `material_segments`, `material_chunks` | Baru |
| AI Generation | `question_generations`, `generated_questions` | Baru |
| Question Bank | `questions`, `question_options` | Baru |
| Exams | `question_sets`, `question_set_items`, `exams`, `exam_classes`, `exam_questions` (M8, ada); `exam_attempts`, `exam_answers` (M9, ada; kolom penilaian AI M10, ada) | D-46, D-47, §13; belum termasuk dalam 13 tabel |

Prinsip:

- **Satu tabel `users` untuk semua role**; role berupa satu kolom, tanpa tabel RBAC.
- **Konten pribadi per dosen** di dalam mata kuliah: `course_id` + kolom pemilik. Dosen mengaksesnya jika ia pemiliknya **dan** ada barisnya di `user_courses`.
- **Topik per dosen per mata kuliah.** Hubungan materi ↔ topik terbentuk lewat `material_segments`.
- **Soal hasil AI dipisah dari bank soal.** Kandidat hidup di `generated_questions`; hanya yang diterima dosen disalin ke `questions`.
- **Tanpa embedding dan vector database** (D-33); retrieval memilih chunk berdasarkan topik.
- **Hard delete** dengan perilaku `ON DELETE` yang eksplisit (§11).
- **Tidak ada tabel untuk fitur yang ditunda.** Tabel Tahap Ujian (D-46) dirancang di §13 dan dibuat per milestone: M8 (5 tabel), M9 (2 tabel), dan M10 (kolom) sudah dibuat.

---

## 2. Rekonsiliasi: desain v1 vs kode vs keputusan final

Tiga sumber berbeda ditemukan saat audit. Setiap konflik di bawah sudah diputuskan; yang berlaku adalah kolom **Final**.

| # | Topik | Desain v1 | Kode saat ini | **Final** |
|---|---|---|---|---|
| 1 | Tipe primary key | `BIGINT identity` | **`UUID`** (commit `0da955f`, semua migration) | **UUID**, dibuat aplikasi (`uuid.uuid4`). Mengubah ke BIGINT berarti menulis ulang semua migration dan relasi tanpa manfaat nyata |
| 2 | Enum | PostgreSQL native `ENUM` | `Enum(native_enum=False)` → `VARCHAR` | **VARCHAR + CHECK** (`ck_<tabel>_<kolom>`) + validasi SQLAlchemy/Pydantic. Menambah nilai cukup mengganti CHECK lewat migration, tanpa `ALTER TYPE` |
| 3 | Penugasan dosen–matkul | `course_lecturers` | `user_courses` | **`user_courses`** |
| 4 | Dosen pengajar kelas | `classes.course_id` + `class_lecturers` (M:N) | `classes.user_course_id` (satu dosen per kelas) | **`classes.user_course_id`**; tabel `class_lecturers` dihapus |
| 5 | Kolom user | `password_hash`, `full_name`, `identity_number`, `department`, `last_login_at` | `hashed_password`, `name`, `nip`, `nrp`, `must_change_password` | **Nama kolom kode dipertahankan.** `department` dan `last_login_at` tidak dipakai di MVP |
| 6 | `users.is_active` | Ada | Tidak ada | **Tambah** (migration) |
| 7 | Atribut course | `code`, `name`, `description` | + `credits`, `category`, `delivery_type` | **Kode dipertahankan** |
| 8 | Atribut class | `name`, `academic_year` (`YYYY/YYYY`), `semester` | `class_index`, `name`, `academic_year` (int), `term`, `status`, jadwal, ruang | **Kode dipertahankan** |
| 9 | Primary key tabel penghubung | Composite PK | `id` UUID + unique index | **`id` + unique index** (seragam dengan kode) |
| 10 | `refresh_tokens` | Ada | — | **Dihapus** (tanpa refresh token) |
| 11 | Tabel junction generasi (`question_generation_materials/_topics/_chunks`) | 3 tabel | — | **Dihapus**; diganti kolom JSONB `params` dan `context` di `question_generations` |
| 12 | Tabel ujian (5 tabel) | Dirancang | — | **Dikeluarkan dari dokumen ini**; ditunda (§13) |
| 13 | `questions.status` (`archived`), `questions.points` | Ada, untuk ujian | — | **Dihapus**; baru relevan saat fitur ujian dikerjakan |
| 14 | Lokasi file materi | Kolom `storage_key`, `extracted_storage_key` | — | **Tanpa kolom**; path diturunkan dari konvensi (§10) |
| 15 | Status materi | `pending → extracting → segmenting → embedding → ready` | — | Ditambah tahap **`chunking`** agar sesuai alur proposal dan memudahkan diagnosa; tahap `embedding` dihapus (D-33): `pending → extracting → segmenting → chunking → ready` |
| 16 | Kepemilikan konten | Milik mata kuliah (asumsi A1) | — | **Pribadi per dosen** per mata kuliah (D-13) |
| 17 | Normalisasi email | Wajib lowercase | Tidak | **Wajib lowercase** (schema + CHECK) |
| 18 | Unique `classes` | `(course_id, academic_year, semester, name)` | `(user_course_id, class_index)` **tanpa periode** | **`(user_course_id, academic_year, term, class_index)`**. Aturan lama membuat satu dosen tidak bisa mengajar "Kelas A" yang sama di semester berikutnya |

---

## 3. Konvensi

| Elemen | Aturan | Contoh |
|---|---|---|
| Tabel | `snake_case`, plural | `users`, `material_chunks` |
| Tabel penghubung | `<owner>_<child plural>` | `user_courses`, `class_students` |
| Kolom | `snake_case`, deskriptif | `original_filename`, `file_size_bytes` |
| Primary key | `id uuid`, dibuat aplikasi | |
| Foreign key | `<referenced_singular>_id` | `course_id`, `material_segment_id` |
| FK dengan peran | `<peran>_<referenced_singular>_id` | `uploaded_by_user_id`, `requested_by_user_id`, `reviewed_by_user_id`, `created_by_user_id` |
| Boolean | awalan `is_` | `is_active`, `is_correct`, `is_edited` |
| Timestamp | `TIMESTAMPTZ`, akhiran `_at` | `created_at`, `started_at` |
| Status proses | kolom `status` | `materials.status`, `question_generations.status` |
| Urutan | `position` (integer, mulai 1) | `material_segments.position` |
| Enum | VARCHAR + CHECK `ck_<tabel>_<kolom>`; nilai `snake_case` Inggris | `multiple_choice` |
| Index | `ix_<table>_<kolom>`; unik: `ux_<table>_<kolom>` (index unik lama `ix_*_unique` dipertahankan namanya) | `ix_questions_course_type_difficulty` |

- Nama tabel/kolom/nilai enum memakai **bahasa Inggris**. Label UI berbahasa Indonesia dipetakan di frontend (`multiple_choice` → "Pilihan Ganda", `odd` → "Ganjil").
- `created_at` dan `updated_at` ada pada semua tabel entitas (`updated_at` diisi `onupdate=func.now()`). Pengecualian: `question_generations` (memakai `created_at`/`started_at`/`completed_at`) dan `question_options` (anak murni).
- Semua timestamp disimpan UTC; ditampilkan WIB di frontend.

---

## 4. Daftar tabel

| # | Tabel | Fungsi | Status |
|---|---|---|---|
| 1 | `users` | Akun semua role | Ada (+`is_active`) |
| 2 | `courses` | Master mata kuliah | Ada |
| 3 | `user_courses` | Penugasan dosen ke mata kuliah; syarat akses konten | Ada |
| 4 | `classes` | Kelas: satu dosen + satu mata kuliah + satu periode | Ada (ubah unique) |
| 5 | `class_students` | Mahasiswa peserta kelas | Ada (belum ada endpoint) |
| 5a | `academic_period_starts` | Tanggal mulai periode yang dijadwalkan admin (D-42) | Baru |
| 6 | `materials` | Metadata file materi + status pemrosesan | Baru |
| 7 | `topics` | Topik pembelajaran per dosen per mata kuliah | Baru |
| 8 | `material_segments` | Bagian materi yang dipetakan ke satu topik | Baru |
| 9 | `material_chunks` | Potongan teks + statistik pemakaian | Baru |
| 10 | `question_generations` | Satu permintaan generasi: parameter, status, metadata LLM, jejak RAG | Baru |
| 11 | `generated_questions` | Kandidat soal hasil LLM + keputusan review | Baru |
| 12 | `questions` | Bank soal (soal final, manual atau hasil AI yang diterima) | Baru |
| 13 | `question_options` | Opsi soal pilihan ganda | Baru |

---

## 5. Struktur tabel

Keterangan: **PK** primary key · **FK** foreign key · **UQ** unique. "Null" menunjukkan apakah kolom boleh NULL. Tipe `uuid` selalu dibuat aplikasi.

### 5.1 `users` *(ada; `is_active` baru)*

| Kolom | Tipe | Null | Default | Keterangan |
|---|---|---|---|---|
| `id` | `uuid` PK | | | |
| `email` | `varchar` UQ | NOT NULL | | Login. Huruf kecil (CHECK) |
| `hashed_password` | `varchar` | NOT NULL | | Argon2 (`pwdlib`) |
| `name` | `varchar` | NOT NULL | | |
| `role` | `varchar(20)` | NOT NULL | | `admin` / `lecturer` / `student` |
| `nip` | `varchar` | NULL | | Dosen. Unik jika terisi |
| `nrp` | `varchar` | NULL | | Mahasiswa. Unik jika terisi |
| `is_active` | `boolean` | NOT NULL | `true` | **Baru.** Nonaktif → ditolak di semua endpoint |
| `must_change_password` | `boolean` | NOT NULL | `true` | Password awal = NIP/NRP; wajib diganti pada login pertama |
| `created_at`, `updated_at` | `timestamptz` | NOT NULL | `now()` | |

Akun admin hanya dibuat lewat seed/skrip, tidak lewat API (sudah demikian di `UserCreate`).

### 5.2 `courses` *(ada)*

| Kolom | Tipe | Null | Keterangan |
|---|---|---|---|
| `id` | `uuid` PK | | |
| `code` | `varchar` UQ | NOT NULL | Kode mata kuliah |
| `name` | `varchar` | NOT NULL | |
| `description` | `varchar` | NULL | |
| `credits` | `integer` | NOT NULL | SKS |
| `category` | `varchar(10)` | NOT NULL | `MW`, `MPP`, `MPI`, `MPK`, `MBKM` |
| `delivery_type` | `varchar(20)` | NOT NULL | `theoretical`, `practicum`, `workshop` |
| `created_at`, `updated_at` | `timestamptz` | NOT NULL | |

### 5.3 `user_courses` *(ada)*

Penugasan dosen ke mata kuliah. **Syarat hak akses**: dosen hanya boleh mengakses konten miliknya pada mata kuliah yang ada di tabel ini. Sejak D-53 baris dikelola di halaman Pengampu Mata Kuliah (dulu Penugasan Dosen, D-66) dan menjadi syarat membuat kelas (tidak dibuat otomatis oleh kelas).

| Kolom | Tipe | Null | Keterangan |
|---|---|---|---|
| `id` | `uuid` PK | | |
| `user_id` | `uuid` FK → `users.id` | NOT NULL | Harus `role = lecturer` (aplikasi) |
| `course_id` | `uuid` FK → `courses.id` | NOT NULL | |
| `created_at`, `updated_at` | `timestamptz` | NOT NULL | |

Unique `(user_id, course_id)`.

### 5.4 `classes` *(ada; unique diubah)*

| Kolom | Tipe | Null | Keterangan |
|---|---|---|---|
| `id` | `uuid` PK | | |
| `user_course_id` | `uuid` FK → `user_courses.id` | NOT NULL | Menentukan dosen **dan** mata kuliah kelas ini |
| `class_index` | `integer` | NOT NULL | 0 = A, 1 = B, …; ditentukan server: indeks terkecil yang belum dipakai untuk (`user_course_id`, `academic_year`, `term`) (D-25) |
| `name` | `varchar` | NOT NULL | Dibentuk otomatis: "{mata kuliah} - Class {A..}" |
| `academic_year` | `integer` | NOT NULL | Tahun mulai, mis. `2026` |
| `term` | `varchar(20)` | NOT NULL | `odd`, `even`, `odd_short`, `even_short` |
| `schedule_day` | `varchar` | NULL | |
| `schedule_start_time`, `schedule_end_time` | `time` | NULL | |
| `room` | `varchar` | NULL | |
| `created_at`, `updated_at` | `timestamptz` | NOT NULL | |

Unique final `(user_course_id, academic_year, term, class_index)`.

Status kelas (Aktif/Selesai/Mendatang) tidak disimpan: dihitung dari (`academic_year`, `term`) terhadap periode sekarang (D-42). Kolom `status` dihapus oleh migration `b7d4e2f9a1c6`.

### 5.4a `academic_period_starts` *(baru, D-42)*

| Kolom | Tipe | Null | Keterangan |
|---|---|---|---|
| `id` | `uuid` PK | | |
| `academic_year` | `integer` | NOT NULL | Tahun mulai periode |
| `term` | `varchar(20)` | NOT NULL | `odd`, `even`, `odd_short`, `even_short` (CHECK `ck_academic_period_starts_term`) |
| `start_date` | `date` | NOT NULL | Tanggal mulai yang dijadwalkan admin |
| `created_at`, `updated_at` | `timestamptz` | NOT NULL | |

Unique `(academic_year, term)`. Hanya periode yang tanggal mulainya diubah admin yang punya baris; periode lain memakai tanggal bawaan (D-42). Urutan tanggal antarperiode dijaga backend.

### 5.5 `class_students` *(ada)*

| Kolom | Tipe | Null | Keterangan |
|---|---|---|---|
| `id` | `uuid` PK | | |
| `class_id` | `uuid` FK → `classes.id` | NOT NULL | |
| `user_id` | `uuid` FK → `users.id` | NOT NULL | Harus `role = student` (aplikasi) |
| `created_at`, `updated_at` | `timestamptz` | NOT NULL | Tanggal didaftarkan |

Unique `(class_id, user_id)`.

### 5.6 `materials` *(baru)*

| Kolom | Tipe | Null | Default | Keterangan |
|---|---|---|---|---|
| `id` | `uuid` PK | | | Juga dipakai menyusun path file (§10) |
| `course_id` | `uuid` FK → `courses.id` | NOT NULL | | Mata kuliah materi ini |
| `uploaded_by_user_id` | `uuid` FK → `users.id` | NOT NULL | | Pengunggah sekaligus pemilik |
| `title` | `varchar(255)` | NOT NULL | | Dapat diedit dosen |
| `description` | `text` | NULL | | |
| `original_filename` | `varchar(255)` | NOT NULL | | Nama file saat upload |
| `file_type` | `varchar(10)` | NOT NULL | | `pdf`, `docx`, `pptx`, `txt` |
| `file_size_bytes` | `bigint` | NOT NULL | | CHECK > 0 |
| `status` | `varchar(20)` | NOT NULL | `'pending'` | `pending`, `extracting`, `segmenting`, `chunking`, `ready`, `failed` |
| `segmentation_mode` | `varchar(20)` | NULL | | `numbering` / `overview` / `full_llm` / `manual` (data evaluasi; D-30) |
| `manual_topics` | `jsonb` | NULL | | Hanya mode manual (D-30): larik nama topik isian dosen; NULL = otomatis. Dipakai ulang saat proses ulang |
| `error_message` | `text` | NULL | | Alasan jika `failed` |
| `warning` | `text` | NULL | | Peringatan yang tidak menggagalkan materi: deskripsi gambar gagal (D-34) atau nama topik manual yang dilewati karena tidak ditemukan di materi (D-37). Diisi saat `ready`, dikosongkan saat proses ulang |
| `processed_at` | `timestamptz` | NULL | | Saat `ready` |
| `created_at`, `updated_at` | `timestamptz` | NOT NULL | `now()` | |

"Edit materi" = ubah `title`/`description`. Mengganti file = hapus + upload ulang. Memproses ulang = menghapus segmen materi lalu status kembali `pending` (§12.2).

Format `.ppt` (lama) tidak didukung; hanya `pptx`.

Kolom `segmentation_mode`, `manual_topics`, `warning` dan nilai status `segmenting`/`chunking` dibuat di migration M5 (D-35); migration M4 hanya membuat kolom lainnya.

### 5.7 `topics` *(baru)*

| Kolom | Tipe | Null | Keterangan |
|---|---|---|---|
| `id` | `uuid` PK | | |
| `course_id` | `uuid` FK → `courses.id` | NOT NULL | |
| `created_by_user_id` | `uuid` FK → `users.id` | NOT NULL | Dosen pemilik topik |
| `name` | `varchar(255)` | NOT NULL | Unik per mata kuliah dan dosen, tanpa membedakan huruf besar/kecil |
| `description` | `text` | NULL | Ringkasan (dari LLM atau dosen) |
| `merged_into_topic_id` | `uuid` FK → `topics.id` | NULL | Topik gabungan yang memuat topik ini (D-40); NULL = topik aktif. CHECK ≠ `id` |
| `created_at`, `updated_at` | `timestamptz` | NOT NULL | |

Unique `(course_id, created_by_user_id, lower(name)) WHERE merged_into_topic_id IS NULL` (hanya topik aktif). Topik yang digabung disembunyikan, bukan dihapus; bagian materinya tetap menunjuk topik itu dan dihitung ke topik efektif `coalesce(merged_into_topic_id, id)`. Riwayat hanya satu tingkat. Semua mode segmentasi (termasuk `manual`) menghasilkan pasangan *(nama topik, rentang elemen)*; nama dicocokkan dengan topik milik dosen pengunggah pada mata kuliah itu (case-insensitive) sebelum membuat topik baru.

### 5.8 `material_segments` *(baru)*

Hasil segmentasi: satu bagian materi untuk satu topik. Inilah penghubung M:N antara materi dan topik, sekaligus tempat koreksi dosen.

| Kolom | Tipe | Null | Keterangan |
|---|---|---|---|
| `id` | `uuid` PK | | |
| `material_id` | `uuid` FK → `materials.id` | NOT NULL | |
| `topic_id` | `uuid` FK → `topics.id` | NOT NULL | Hapus topik ikut menghapus baris ini beserta chunk-nya (D-38) |
| `position` | `integer` | NOT NULL | Urutan dalam materi (≥ 1) |
| `start_element_index`, `end_element_index` | `integer` | NOT NULL | Rentang elemen di `elements.json` (inklusif) |
| `created_at`, `updated_at` | `timestamptz` | NOT NULL | `updated_at` berubah saat dosen mengoreksi |

Unique `(material_id, position)`.

### 5.9 `material_chunks` *(baru)*

| Kolom | Tipe | Null | Default | Keterangan |
|---|---|---|---|---|
| `id` | `uuid` PK | | | |
| `material_segment_id` | `uuid` FK → `material_segments.id` | NOT NULL | | Topik dan materi chunk **diturunkan** lewat segmen |
| `position` | `integer` | NOT NULL | | Urutan dalam segmen (≥ 1) |
| `content` | `text` | NOT NULL | | |
| `token_count` | `integer` | NOT NULL | | **Estimasi** (karakter / 4); CHECK > 0 |
| `page_number` | `integer` | NULL | | Halaman PDF / nomor slide awal |
| `used_count` | `integer` | NOT NULL | `0` | Bertambah ketika soal dari chunk ini **diterima** dosen |
| `last_used_at` | `timestamptz` | NULL | | |
| `last_sampled_at` | `timestamptz` | NULL | | Terakhir dimasukkan ke prompt generasi (D-60); urutan retrieval, tidak ikut hilang saat generasi dihapus. Migration `e4a7c2f9b1d3` |
| `created_at`, `updated_at` | `timestamptz` | NOT NULL | `now()` | |

Unique `(material_segment_id, position)`.

### 5.10 `question_generations` *(baru)*

Satu baris = satu permintaan generasi sekaligus jejak eksperimen. Memakai satu tipe soal dan satu tingkat kesulitan per permintaan (asumsi A-06).

| Kolom | Tipe | Null | Default | Keterangan |
|---|---|---|---|---|
| `id` | `uuid` PK | | | |
| `course_id` | `uuid` FK → `courses.id` | NOT NULL | | |
| `requested_by_user_id` | `uuid` FK → `users.id` | NOT NULL | | Dosen peminta sekaligus pemilik |
| `question_type` | `varchar(20)` | NOT NULL | | `multiple_choice`, `true_false`, `short_answer`, `essay` |
| `difficulty` | `varchar(10)` | NOT NULL | | `easy`, `medium`, `hard` |
| `bloom_level` | `varchar(20)` | NULL | | `remember` … `create` (opsional) |
| `question_count` | `smallint` | NOT NULL | | CHECK 1–20 (API membatasi 1–10 sejak D-45; CHECK dibiarkan untuk riwayat lama) |
| `params` | `jsonb` | NOT NULL | | `{"material_id": id, "topic_ids": [id…]}`; `topic_ids` kosong = semua topik materi itu (D-57) |
| `context` | `jsonb` | NULL | | `[{"chunk_id":"…","position":1,"batch":1}, …]`, chunk yang benar-benar masuk prompt per batch 5 soal (D-43) |
| `status` | `varchar(20)` | NOT NULL | `'pending'` | `pending`, `processing`, `completed`, `failed` |
| `llm_provider`, `llm_model` | `varchar` | NULL | | Provider dan model yang dipakai |
| `prompt_version` | `varchar(50)` | NULL | | Versi template prompt (reproduksibilitas) |
| `raw_output` | `text` | NULL | | Keluaran LLM per batch (larik JSON hasil parse skema; debug dan evaluasi) |
| `error_message` | `text` | NULL | | |
| `created_at` | `timestamptz` | NOT NULL | `now()` | |
| `started_at`, `completed_at` | `timestamptz` | NULL | | Selisihnya = waktu respons (kebutuhan non-fungsional kinerja) |

JSONB dipilih menggantikan tiga tabel junction karena `params` dan `context` hanya dibaca utuh (riwayat, evaluasi), tidak pernah di-join. Konsekuensi: jika chunk atau topik dihapus, id di JSON menjadi yatim (tidak ada FK); dapat diterima karena hanya berfungsi sebagai catatan sejarah.

### 5.11 `generated_questions` *(baru)*

| Kolom | Tipe | Null | Default | Keterangan |
|---|---|---|---|---|
| `id` | `uuid` PK | | | |
| `question_generation_id` | `uuid` FK → `question_generations.id` | NOT NULL | | |
| `topic_id` | `uuid` FK → `topics.id` | NULL | | Topik konteks kandidat |
| `question_id` | `uuid` FK → `questions.id` UQ | NULL | | Diisi saat diterima (relasi 1 : 0..1) |
| `reviewed_by_user_id` | `uuid` FK → `users.id` | NULL | | |
| `position` | `smallint` | NOT NULL | | Urutan dalam satu generasi |
| `question_text` | `text` | NOT NULL | | |
| `options` | `jsonb` | NULL | | Khusus `multiple_choice`: `[{"position":1,"content":"…","is_correct":true}, …]` |
| `answer_key` | `text` | NULL | | Semantik sama dengan `questions.answer_key` |
| `explanation` | `text` | NULL | | |
| `rubric` | `text` | NULL | | Khusus esai |
| `accepted_answers` | `jsonb` | NULL | | M10 (D-55): jawaban alternatif isian singkat dari LLM (dibersihkan; disalin ke `questions` saat diterima) |
| `keywords` | `jsonb` | NULL | | M10 (D-55): kata kunci esai `[{"keyword", "synonyms"}]` dari LLM |
| `source_quote` | `text` | NULL | | D-32: kutipan materi pendukung kunci dari LLM, ditampilkan di layar review |
| `source_chunk_id` | `uuid` FK → `material_chunks.id` | NULL | | D-32: chunk sumber kutipan; NULL bila chunk dihapus |
| `review_status` | `varchar(20)` | NOT NULL | `'pending'` | `pending`, `accepted`, `rejected` |
| `is_edited` | `boolean` | NOT NULL | `false` | `true` jika dosen mengedit sebelum menerima (metrik evaluasi) |
| `reviewed_at` | `timestamptz` | NULL | | |
| `created_at`, `updated_at` | `timestamptz` | NOT NULL | `now()` | |

Unique `(question_generation_id, position)`. Tipe, kesulitan, dan Bloom level kandidat dibaca dari `question_generations` (tidak diduplikasi). `options` berupa JSONB karena ini data staging yang mengikuti keluaran LLM dan dibaca/diedit utuh di layar review; setelah diterima dinormalisasi ke `question_options`.

### 5.12 `questions` *(baru)*

| Kolom | Tipe | Null | Keterangan |
|---|---|---|---|
| `id` | `uuid` PK | | |
| `course_id` | `uuid` FK → `courses.id` | NOT NULL | Bank soal per dosen per mata kuliah |
| `topic_id` | `uuid` FK → `topics.id` | NULL | NULL jika belum diklasifikasi atau topiknya dihapus |
| `material_id` | `uuid` FK → `materials.id` | NULL | Materi acuan (opsional) |
| `topic_name_snapshot` | `varchar(255)` | NULL | D-31: nama topik, diisi sesaat sebelum topik dihapus; dikosongkan bila dosen memilih topik baru |
| `material_title_snapshot` | `varchar(255)` | NULL | D-31: judul materi, diisi sesaat sebelum materi dihapus; dikosongkan bila dosen memilih materi baru |
| `created_by_user_id` | `uuid` FK → `users.id` | NOT NULL | Pemilik: pembuat, atau dosen yang menerima kandidat AI |
| `question_type` | `varchar(20)` | NOT NULL | |
| `difficulty` | `varchar(10)` | NOT NULL | |
| `bloom_level` | `varchar(20)` | NULL | |
| `question_text` | `text` | NOT NULL | |
| `answer_key` | `text` | NULL | Aturan per tipe di bawah |
| `explanation` | `text` | NULL | Pembahasan |
| `rubric` | `text` | NULL | Khusus esai |
| `source` | `varchar(10)` | NOT NULL | `ai` / `manual`. Tetap `ai` walau diedit setelah diterima |
| `created_at`, `updated_at` | `timestamptz` | NOT NULL | |

Semantik per tipe (dijaga CHECK, §9):

| Tipe | `question_options` | `answer_key` | `rubric` |
|---|---|---|---|
| `multiple_choice` | ≥ 2 opsi, tepat 1 `is_correct` | `NULL` | `NULL` |
| `true_false` | tidak ada | `'true'` / `'false'` | `NULL` |
| `short_answer` | tidak ada | jawaban singkat (kata, frasa, angka, simbol) | `NULL` |
| `essay` | tidak ada | jawaban model (opsional) | rubrik (opsional) |

### 5.13 `question_options` *(baru)*

| Kolom | Tipe | Null | Default | Keterangan |
|---|---|---|---|---|
| `id` | `uuid` PK | | | |
| `question_id` | `uuid` FK → `questions.id` | NOT NULL | | |
| `position` | `smallint` | NOT NULL | | Label A/B/C… diturunkan dari posisi, tidak disimpan |
| `content` | `text` | NOT NULL | | |
| `is_correct` | `boolean` | NOT NULL | `false` | |

Unique `(question_id, position)`.

---

## 6. Relasi dan cardinality

```text
users ─┬─< user_courses >─ courses ─┬─< materials ─< material_segments >─ topics
       │         │                  │                     └─< material_chunks
       │         └─< classes ─< class_students >─ users   ├─< topics
       │                                                  ├─< question_generations ─< generated_questions ─o─ questions
       │                                                  └─< questions ─< question_options
```

`─<` satu-ke-banyak · `>─` banyak-ke-satu · `─o─` satu-ke-nol-atau-satu.

| Relasi | Cardinality | Melalui | Catatan |
|---|---|---|---|
| users (lecturer) – courses | M : N | `user_courses` | Satu dosen mengampu banyak mata kuliah; satu mata kuliah dapat diampu beberapa dosen |
| user_courses – classes | 1 : N | `classes.user_course_id` | Satu kelas = satu dosen untuk satu mata kuliah. Satu penugasan dapat punya banyak kelas/periode |
| users (student) – classes | M : N | `class_students` | |
| courses – materials | 1 : N | `materials.course_id` | |
| courses – topics | 1 : N | `topics.course_id` | |
| materials – topics | M : N | `material_segments` | Satu materi banyak topik; satu topik bisa dari banyak materi |
| materials – material_segments | 1 : N | `material_segments.material_id` | |
| topics – material_segments | 1 : N | `material_segments.topic_id` | |
| material_segments – material_chunks | 1 : N | `material_chunks.material_segment_id` | |
| courses – question_generations | 1 : N | `question_generations.course_id` | |
| question_generations – generated_questions | 1 : N | `generated_questions.question_generation_id` | |
| generated_questions – questions | 1 : 0..1 | `generated_questions.question_id` (UQ) | Kandidat diterima → tepat satu soal bank |
| courses / topics / materials – questions | 1 : N | `questions.course_id/topic_id/material_id` | `topic_id`, `material_id` opsional |
| questions – question_options | 1 : N | `question_options.question_id` | Hanya pilihan ganda |

---

## 7. Normalisasi dan denormalisasi

**3NF** terpenuhi. Contoh keputusan yang menjaganya:

- `material_chunks` tidak menyimpan `topic_id`/`material_id` (ditentukan `material_segment_id`). Koreksi topik cukup mengubah satu baris segmen.
- `generated_questions` tidak menyimpan tipe/kesulitan (ditentukan oleh `question_generation_id`).
- Label opsi A/B/C tidak disimpan (ditentukan `position`).

**Kolom turunan yang sengaja tidak disimpan** (berbeda dari ERD proposal): `materials.topic_count`, `topics.excerpt_count`, `topics.question_count`. Hitung dengan query (`COUNT(DISTINCT topic_id)`, dll.). Skala ratusan hingga ribuan baris per mata kuliah membuat agregasi murah.

**Denormalisasi yang dipertahankan:**

| Kolom | Alasan |
|---|---|
| `material_chunks.used_count`, `last_used_at` | Statistik penggunaan chunk sebagai sumber soal yang diterima, bagian eksplisit metode penelitian (proposal 3.2.3); sejak D-57 tidak lagi dipakai untuk urutan retrieval (diganti `last_sampled_at`, D-60). Diperbarui dalam transaksi yang sama dengan penerimaan kandidat |
| `questions.material_id`, `questions.topic_id` | Filter bank soal per materi/topik tanpa join 4 tabel |
| `questions.source` | Tetap benar walaupun riwayat generasi dihapus |
| `question_generations.params`, `context`, `generated_questions.options` (JSONB) | Data riwayat/staging yang tidak di-join dan dibaca utuh |

---

## 8. Strategi indexing

PostgreSQL tidak membuat index otomatis untuk FK. Setiap FK yang dipakai join/filter atau pemeriksaan `ON DELETE` diberi index, kecuali sudah tercakup sebagai kolom pertama index lain.

| Tabel | Index | Jenis | Untuk |
|---|---|---|---|
| `users` | `email` | UNIQUE (ada) | Login |
| `users` | `nip`, `nrp` | UNIQUE parsial `WHERE … IS NOT NULL` (baru) | Mencegah duplikasi identitas |
| `users` | `role` | B-tree | Daftar dosen/mahasiswa |
| `courses` | `code` | UNIQUE (ada) | |
| `user_courses` | `(user_id, course_id)` | UNIQUE (ada) | **Cek akses dosen**, "Mata Kuliah Saya" |
| `user_courses` | `course_id` | B-tree | Daftar dosen per mata kuliah, cascade |
| `classes` | `(user_course_id, academic_year, term, class_index)` | UNIQUE (ubah) | |
| `classes` | `(academic_year, term)` | B-tree | Filter periode |
| `class_students` | `(class_id, user_id)` | UNIQUE (ada) | |
| `class_students` | `user_id` | B-tree | "Kelas Saya" mahasiswa |
| `materials` | `(course_id, uploaded_by_user_id, created_at)` | B-tree | Daftar materi terbaru milik dosen |
| `materials` | `uploaded_by_user_id` | B-tree | FK (`RESTRICT`) |
| `materials` | `status` | B-tree | Pemulihan saat startup (SYSTEM_ARCHITECTURE, bagian Background Processing) |
| `topics` | `(course_id, created_by_user_id, lower(name))` WHERE `merged_into_topic_id IS NULL` | UNIQUE ekspresi parsial | Pencocokan topik, cegah duplikat topik aktif |
| `topics` | `merged_into_topic_id` | B-tree | Riwayat gabung (D-40) |
| `topics` | `created_by_user_id` | B-tree | FK (`RESTRICT`) |
| `material_segments` | `(material_id, position)` | UNIQUE | Struktur materi |
| `material_segments` | `topic_id` | B-tree | **Retrieval per topik** |
| `material_chunks` | `(material_segment_id, position)` | UNIQUE | |
| `question_generations` | `(course_id, requested_by_user_id, created_at)`, `status` | B-tree | Riwayat dan pemulihan startup |
| `question_generations` | `requested_by_user_id` | B-tree | FK (`RESTRICT`) |
| `generated_questions` | `(question_generation_id, position)` | UNIQUE | Layar review |
| `generated_questions` | `question_id` | UNIQUE | 1 : 0..1 |
| `generated_questions` | `topic_id` | B-tree | FK |
| `questions` | `(course_id, created_by_user_id, question_type, difficulty)` | B-tree | **Filter bank soal** |
| `questions` | `created_by_user_id` | B-tree | FK (`RESTRICT`) |
| `questions` | `topic_id`, `material_id` | B-tree | Filter, FK |
| `question_options` | `(question_id, position)` | UNIQUE | |
| `question_options` | `(question_id) WHERE is_correct` | UNIQUE parsial | Maksimal satu jawaban benar |

Pencarian teks soal: mulai dengan `ILIKE`. Tambahkan `pg_trgm` + GIN hanya jika terbukti lambat (`EXPLAIN ANALYZE`). Jangan menambah index lain tanpa bukti.

---

## 9. CHECK constraint dan aturan integritas

### 9.1 CHECK constraint (ditulis eksplisit di migration; tidak terlihat di DBML)

| Tabel | Constraint |
|---|---|
| Semua kolom enum | `ck_<tabel>_<kolom>`: `kolom IN (nilai enum)`. Ada sejak M2 untuk `users.role`, `courses.category`, `courses.delivery_type`, `classes.term` (`ck_classes_status` dihapus di D-42), `academic_period_starts.term`; kolom enum di tabel baru (M4–M7) dibuat bersama CHECK-nya |
| `users` | `email = lower(email)`; `role <> 'lecturer' OR nip IS NOT NULL`; `role <> 'student' OR nrp IS NOT NULL` |
| `materials` | `file_size_bytes > 0` |
| `material_segments` | `position >= 1`; `end_element_index >= start_element_index` |
| `material_chunks` | `position >= 1`; `token_count > 0`; `used_count >= 0` |
| `question_generations` | `question_count BETWEEN 1 AND 20` |
| `questions` | `ck_questions_answer_key_by_type`; `ck_questions_rubric_essay_only`: `question_type = 'essay' OR rubric IS NULL` |

```sql
-- ck_questions_answer_key_by_type
(question_type = 'multiple_choice' AND answer_key IS NULL)
OR (question_type = 'true_false'   AND answer_key IN ('true', 'false'))
OR (question_type = 'short_answer' AND answer_key IS NOT NULL)
OR (question_type = 'essay')
```

### 9.2 Aturan lintas tabel (ditegakkan di backend, dalam satu transaksi)

1. `user_courses.user_id` harus `lecturer`; `class_students.user_id` harus `student`.
2. `material_segments.topic_id` harus milik `course_id` yang sama dengan materinya. Berlaku juga untuk topik/materi pada generasi dan soal. Pemiliknya juga harus sama: topik, materi, generasi, dan soal yang saling merujuk milik dosen yang sama.
3. Soal pilihan ganda: ≥ 2 opsi dan tepat satu `is_correct`.
4. Akses dosen: **hanya konten miliknya, pada mata kuliah yang ada di `user_courses` miliknya**. Segmen, chunk, kandidat, dan opsi mengikuti pemilik induknya. Admin mengelola data master, tetapi **tidak** mengakses materi/soal (PROJECT_CONTEXT §3).
5. Mahasiswa hanya mengakses data dirinya sendiri.
6. Jumlah soal per generasi 1–10 di API (CHECK DB 1–20); `params.material_id` materi milik dosen peminta pada mata kuliah tersebut dan `params.topic_ids` topik efektif materi itu, boleh kosong (D-57).
7. Penghapusan mata kuliah yang masih memiliki materi atau soal ditolak (`RESTRICT` → endpoint memetakan ke HTTP 409).

---

## 10. File storage dan retrieval

### 10.1 File storage

| Data | Lokasi |
|---|---|
| Data relasional | PostgreSQL |
| File materi asli | Folder lokal (volume Docker): `{STORAGE_DIR}/materials/{course_id}/{material_id}/original.{ext}` |
| Elemen hasil ekstraksi | `{STORAGE_DIR}/materials/{course_id}/{material_id}/elements.json` |
| Teks chunk + relasi topik | PostgreSQL (`material_chunks`) |

Path **diturunkan** dari `course_id`, `material_id`, dan `file_type`, sehingga tidak ada kolom path di `materials`. `storage.py` hanya berisi fungsi path (`material_dir`, `original_path`, `elements_path`, `preview_path`), `save_file`, dan `delete_material_dir`.

Konsistensi file ↔ database (tidak satu transaksi):

- **Upload:** buat `material_id` di aplikasi → simpan file → `INSERT materials`. Jika insert gagal, hapus file.
- **Hapus:** `DELETE materials` (commit) → hapus folder. Jika penghapusan folder gagal, tersisa file yatim yang aman.

### 10.2 Retrieval yang didukung skema

Detail algoritma ada di SYSTEM_ARCHITECTURE, bagian RAG Pipeline. Satu mode, `topic` (D-33): chunk dari segmen materi terpilih (D-57) dan, bila ada, topik efektif terpilih (`coalesce(merged_into_topic_id, id)`, D-40), diurutkan chunk yang sudah dipakai batch ini paling belakang, lalu `last_sampled_at ASC NULLS FIRST, random()` (D-60). Tanpa embedding; index B-tree `material_segments.topic_id` cukup.

```sql
-- mode topic
SELECT c.*
FROM material_chunks c
JOIN material_segments s ON s.id = c.material_segment_id
JOIN topics t ON t.id = s.topic_id
WHERE s.material_id = :material_id
  AND (cardinality(:topic_ids) = 0 OR coalesce(t.merged_into_topic_id, t.id) = ANY(:topic_ids))
ORDER BY c.id = ANY(:used_in_this_generation), c.last_sampled_at ASC NULLS FIRST, random()
LIMIT :k;
```

---

## 11. Hard delete dan referential integrity

Tidak ada `deleted_at`/`is_deleted`. `is_active` pada user adalah status bisnis, bukan soft delete.

- **CASCADE**: data turunan yang tak bermakna tanpa induk (komposisi).
- **RESTRICT**: aset utama yang tidak boleh hilang diam-diam (materi dan bank soal pada mata kuliah; konten milik dosen).
- **SET NULL**: atribusi dan referensi opsional.

| FK | ON DELETE | Alasan |
|---|---|---|
| `user_courses.user_id`, `.course_id` | CASCADE | Penugasan hilang bersama salah satu pihak *(sudah di migration)* |
| `classes.user_course_id` | CASCADE | Kelas bergantung pada penugasan *(sudah)* |
| `class_students.class_id`, `.user_id` | CASCADE | Keanggotaan *(sudah)* |
| `materials.course_id` | **RESTRICT** | Hapus mata kuliah tidak boleh menghilangkan materi |
| `materials.uploaded_by_user_id` | **RESTRICT** | Materi pribadi; tanpa pemilik tidak bisa diakses siapa pun |
| `topics.course_id` | CASCADE | Topik tak berarti tanpa mata kuliah (mata kuliah baru dapat dihapus jika materi dan soalnya sudah kosong) |
| `topics.created_by_user_id` | **RESTRICT** | Topik pribadi |
| `material_segments.material_id` | CASCADE | Komposisi materi |
| `material_segments.topic_id` | CASCADE | Hapus topik → bagian materi bertopik itu dan chunk-nya ikut terhapus (D-38) |
| `topics.merged_into_topic_id` | CASCADE | Hapus topik gabungan → topik yang digabung ke dalamnya ikut terhapus (D-40) |
| `material_chunks.material_segment_id` | CASCADE | Komposisi |
| `question_generations.course_id` | CASCADE | Riwayat ikut hilang bersama mata kuliah |
| `question_generations.requested_by_user_id` | **RESTRICT** | Riwayat pribadi |
| `generated_questions.question_generation_id` | CASCADE | Kandidat milik generasi |
| `generated_questions.topic_id`, `.reviewed_by_user_id` | SET NULL | |
| `generated_questions.source_chunk_id` | SET NULL | Hapus materi atau atur ulang topik menghapus chunk; kutipan tetap tersimpan (D-31, D-32) |
| `generated_questions.question_id` | SET NULL | Hapus soal bank tidak menghapus catatan penerimaan |
| `questions.course_id` | **RESTRICT** | Bank soal adalah aset utama |
| `questions.topic_id`, `.material_id` | SET NULL | Soal tetap valid tanpa topik/materi |
| `questions.created_by_user_id` | **RESTRICT** | Bank soal pribadi |
| `question_options.question_id` | CASCADE | Komposisi |

Konsekuensi per entitas:

| Dihapus | Ikut terhapus | Diblokir jika | Menjadi NULL |
|---|---|---|---|
| User (dosen) | `user_courses` → `classes` → `class_students` | masih memiliki materi, topik, generasi, atau soal (nonaktifkan saja) | `reviewed_by` |
| User (mahasiswa) | `class_students` | — | — |
| Course | `user_courses`, kelas, topik, riwayat generasi | masih ada materi atau soal | — |
| Material | segmen → chunk | ada generasi `pending`/`processing` dari topiknya (aplikasi, D-31) | `questions.material_id` (judul disalin ke `material_title_snapshot` lebih dahulu) |
| Topic | segmen → chunk (D-38) | — | `questions.topic_id` (nama disalin ke `topic_name_snapshot` lebih dahulu), `generated_questions.topic_id` |
| Question generation | kandidat | — | — (soal bank yang sudah diterima tetap ada) |
| Question | opsi | — | `generated_questions.question_id` |

> **Perhatian:** menghapus `user_courses` (Lepas penugasan di halaman Pengampu Mata Kuliah) ikut menghapus **kelas** dosen tersebut dan keanggotaan mahasiswanya, tetapi tidak menghapus materi/soal (tetap milik dosen tersebut dan dapat diakses lagi bila ditugaskan kembali). UI wajib menampilkan *confirmation modal* yang menyebut dampak ini, begitu pula saat menghapus materi (chunk dan jejak RAG hilang).

---

## 12. Contoh alur data

Alur lengkap dan diagramnya ada di [`SYSTEM_FLOW.md`](SYSTEM_FLOW.md). Berikut efek ke database.

### 12.1 Admin menyiapkan data akademik

1. `INSERT users` (dosen: `role='lecturer'`, `nip`; mahasiswa: `role='student'`, `nrp`; password awal = NIP/NRP, `must_change_password=true`).
2. `INSERT courses` → `INSERT user_courses (user_id, course_id)`.
3. `INSERT classes (user_course_id, class_index, academic_year, term, …)` (dosen harus sudah ada di `user_courses`, D-53; `class_index` dihitung otomatis) → `INSERT class_students` (banyak baris).

### 12.2 Upload dan pemrosesan materi

1. API: simpan file → `INSERT materials (status='pending')` → jadwalkan background task.
2. Task: `status='extracting'` → tulis `elements.json` (elemen hasil pre-processing).
3. `status='segmenting'` → tentukan mode dan rentang topik (belum ada tulisan ke DB).
4. `status='chunking'` → deskripsi gambar (bila ada, `elements.json` ditulis ulang) → chunking → dalam **satu transaksi**: cari/buat `topics` (`course_id`, `created_by_user_id`, `lower(name)`), `INSERT material_segments`, `INSERT material_chunks`,
5. … lalu `status='ready'`, `segmentation_mode`, `processed_at`, `warning` (bila ada, D-34) pada transaksi yang sama.
7. Gagal di tahap mana pun → `status='failed'`, `error_message`.
8. **Koreksi dosen:** gabung = `UPDATE topics SET merged_into_topic_id=:tujuan WHERE id=:asal OR merged_into_topic_id=:asal`, lalu nama opsional pada tujuan; pisahkan = `UPDATE topics SET merged_into_topic_id=NULL, name=:nama WHERE id=:asal` (D-40); bagian materi tidak diubah; ganti nama = `UPDATE topics SET name`; hapus topik (satu atau massal) = `DELETE topics WHERE id = ANY(:ids)` (segmen dan chunk ikut terhapus).
9. **Proses ulang:** `DELETE material_segments WHERE material_id=:m` (chunk ikut terhapus), `status='pending'`, jadwalkan ulang. Topik yang menjadi kosong tidak dihapus otomatis.

### 12.3 Generasi dan review

1. `INSERT question_generations (status='pending', params, …)` → background task.
2. Task: `status='processing', started_at` → retrieval → `context` diisi → panggil LLM → `raw_output` → `INSERT generated_questions` (N baris, `review_status='pending'`) → `status='completed', completed_at`.
3. Dosen: **edit** (`is_edited=true`), **tolak** (`review_status='rejected'`), atau **terima**, dalam satu transaksi:
   - `INSERT questions (source='ai', course_id, topic_id, material_id, …)` + `INSERT question_options` dari `generated_questions.options`;
   - `UPDATE generated_questions SET review_status='accepted', question_id=:id, reviewed_at, reviewed_by_user_id`;
   - `UPDATE material_chunks SET used_count = used_count + 1, last_used_at = now() WHERE id = :source_chunk_id`.

   Catatan: `used_count` bertambah **per soal diterima**, hanya pada chunk sumber soal itu (D-43). Chunk lain yang ikut di prompt tetapi tidak menjadi sumber soal tetap diprioritaskan pada generasi berikutnya.

### 12.4 Soal manual

`INSERT questions (source='manual', …)` + `INSERT question_options` bila pilihan ganda.

---

## 13. Rancangan Tahap Ujian (D-46, D-47)

> **Migration M8 ada** (revisi `a6d2c8e4f1b3`): §13.1 kolom M8, `question_sets`, `question_set_items`, `exams`, `exam_classes`, `exam_questions` tanpa `keywords`. **Migration M9 ada** (revisi `c4f7a1e9b2d6`): `exams.status`, `exams.results_published_at`, `exam_attempts` (dengan `violation_count`, D-50), `exam_answers` tanpa kolom LLM; revisi kedua `e2a9d4b7c3f8` menambah `exams.show_answer_key` (D-52). **Migration M10 ada** (revisi `d8c3f5a2e7b1`, D-55): `keywords` di `questions`/`exam_questions`/`generated_questions`, `generated_questions.accepted_answers`, kolom penilaian AI `exam_answers`, status `failed`, metode `approximate`/`ai`, dan `exams.results_published_at` dihapus. Statistik lanjutan, duplikat paket soal, dan input jawaban ujian cetak tetap ditunda dan tidak punya tabel.

Prinsip:

- **Paket soal merujuk, ujian menyalin (D-47).** `question_set_items` merujuk soal bank langsung (CASCADE): edit soal terlihat di paket, soal yang dihapus keluar dari paket. Paket soal tidak punya tanggal, kelas, atau periode dan dapat dipakai untuk banyak ujian. Saat ujian dibuat (atau diambil ulang), soal paket disalin ke `exam_questions` (teks, opsi, kunci, alternatif, rubrik, bobot, urutan); `question_id` hanya rujukan asal (SET NULL). Bank soal dan paket tetap bebas diubah tanpa mengubah ujian maupun jawaban mahasiswa. Menggantikan usulan v1 (`questions.status = archived` + RESTRICT) dan kebutuhan `questions.points`: bobot ada di `exam_questions.points`.
- **Terkunci setelah dikerjakan.** Begitu ada `exam_attempts`, info ujian (termasuk kelas dan jadwal) dan salinan soal (termasuk ambil ulang dari paket) tidak dapat diubah, terbit tidak dapat dibatalkan, dan ujian tidak dapat dihapus (backend → 409 `Exam already has attempts`; FK RESTRICT sebagai pengaman).
- **Periode dan kelas.** Ujian (bukan paket soal) menyimpan `academic_year` + `term` (default periode berjalan, D-42); kelas peserta harus milik dosen (lewat `user_courses`) pada mata kuliah dan periode yang sama. Kop naskah memakai periode ini.
- **Tanpa kolom turunan.** Nilai akhir pengerjaan = Σ `exam_answers.score` ÷ Σ `exam_questions.points` × 100, dihitung saat dibaca. Status pengerjaan (mengerjakan/dikumpulkan) diturunkan dari `submitted_at`. Urutan soal hanya `exam_questions.position`; mode urutan (acak, per tipe, …) adalah aksi di UI, tidak disimpan.

### 13.1 Perubahan tabel yang ada

| Tabel | Kolom | Tipe | Null | Milestone | Keterangan |
|---|---|---|---|---|---|
| `courses` | `study_program`, `department` | `varchar(255)` | — | M8, **dihapus D-54** | Dulu teks kop naskah; kini kop diambil dari program studi kelas peserta ujian |
| `users` | `study_program_id` | `uuid` FK → `study_programs.id` RESTRICT | NULL | D-54 | Program studi mahasiswa; CHECK `role = 'student' OR study_program_id IS NULL` |
| `users` | `department_id` | `uuid` FK → `departments.id` RESTRICT | NULL | D-54 | Departemen dosen; CHECK `role = 'lecturer' OR department_id IS NULL` |
| `questions` | `accepted_answers` | `jsonb` | NULL | M8 | Larik string jawaban alternatif isian singkat (≤ 10, masing-masing ≤ 255 karakter, divalidasi backend). CHECK: NULL bila `question_type <> 'short_answer'` |
| `questions` | `keywords` | `jsonb` | NULL | M10 (D-55) | Kata kunci esai beserta sinonim, mis. `[{"keyword": "klaster", "synonyms": ["cluster", "kelompok"]}, {"keyword": "centroid", "synonyms": []}]` (≤ 15 kata kunci, ≤ 10 sinonim, ≤ 100 karakter, unik tanpa membedakan huruf besar/kecil; divalidasi backend). CHECK `ck_questions_keywords_essay`: NULL bila bukan `essay` |

`generated_questions` mendapat `accepted_answers` dan `keywords` di M10 (§5.11) karena keduanya kini dibuat LLM saat generasi (D-55).

### 13.1a `question_sets` *(M8, D-47)*

| Kolom | Tipe | Null | Keterangan |
|---|---|---|---|
| `id` | `uuid` PK | | |
| `course_id` | `uuid` FK → `courses.id` | NOT NULL | RESTRICT |
| `created_by_user_id` | `uuid` FK → `users.id` | NOT NULL | Pemilik; RESTRICT |
| `title` | `varchar(255)` | NOT NULL | |
| `description` | `text` | NULL | ≤ 2000 karakter (backend) |
| `assembly_rules` | `jsonb` | NULL | Distribusi susun otomatis terakhir: `[{"topic_id": uuid\|null, "question_type", "difficulty": str\|null, "count", "points"}]` |
| `created_at`, `updated_at` | `timestamptz` | NOT NULL | `updated_at` juga diperbarui saat daftar soal diganti |

Index `ix_question_sets_course_owner (course_id, created_by_user_id)`.

### 13.1b `question_set_items` *(M8, D-47)*

| Kolom | Tipe | Null | Keterangan |
|---|---|---|---|
| `id` | `uuid` PK | | |
| `question_set_id` | `uuid` FK → `question_sets.id` | NOT NULL | CASCADE |
| `question_id` | `uuid` FK → `questions.id` | NOT NULL | CASCADE (soal yang dihapus keluar dari paket) |
| `position` | `smallint` | NOT NULL | Urutan, mulai 1 |
| `points` | `numeric(5,2)` | NOT NULL | Bobot > 0 |
| `created_at` | `timestamptz` | NOT NULL | |

Unique `(question_set_id, position)` dan `(question_set_id, question_id)`; index `question_id`; CHECK `ck_question_set_items_points` (`points > 0`). Daftar diganti utuh saat disimpan (≤ 200 soal, backend).

### 13.2 `exams` *(M8; `status` M9; `results_published_at` M9, dihapus M10)*

| Kolom | Tipe | Null | Default | Keterangan |
|---|---|---|---|---|
| `id` | `uuid` PK | | | |
| `course_id` | `uuid` FK → `courses.id` | NOT NULL | | RESTRICT |
| `created_by_user_id` | `uuid` FK → `users.id` | NOT NULL | | Pemilik; RESTRICT |
| `question_set_id` | `uuid` FK → `question_sets.id` | NULL | | Paket soal asal; SET NULL bila paket dihapus (ambil ulang tidak tersedia lagi) |
| `title` | `varchar(255)` | NOT NULL | | Judul ujian; untuk jenis `other` dipakai sebagai nama ujian di kop |
| `exam_type` | `varchar(10)` | NOT NULL | | `uts`, `uas`, `quiz`, `other` |
| `academic_year` | `integer` | NOT NULL | | Tahun mulai tahun akademik |
| `term` | `varchar(20)` | NOT NULL | | `odd`, `even`, `odd_short`, `even_short` |
| `nature` | `varchar(10)` | NOT NULL | `'closed'` | `open` (Terbuka) / `closed` (Tertutup) |
| `starts_at` | `timestamptz` | NULL | | Awal jendela pengerjaan; juga Hari/tanggal dan jam di kop. Wajib sebelum terbit |
| `ends_at` | `timestamptz` | NULL | | Akhir jendela pengerjaan. Wajib sebelum terbit |
| `duration_minutes` | `smallint` | NOT NULL | | 1–600 |
| `instructions` | `text` | NULL | | Catatan di naskah dan halaman ujian |
| `status` | `varchar(10)` | NOT NULL | `'draft'` | `draft`, `published` |
| `show_answer_key` | `boolean` | NOT NULL | `false` | D-52: kunci jawaban dan pembahasan ditampilkan ke mahasiswa setelah jadwal berakhir (M9, revisi `e2a9d4b7c3f8`) |
| `created_at`, `updated_at` | `timestamptz` | NOT NULL | | |

CHECK `ck_exams_exam_type`, `ck_exams_term`, `ck_exams_nature`, `ck_exams_duration_minutes` (1–600), `ck_exams_schedule` (`ends_at > starts_at`). Backend juga mewajibkan `starts_at`/`ends_at` diisi bersama dan durasi muat di rentangnya. Terbit (M9) mensyaratkan jadwal yang belum berakhir; soal dan kelas sudah dijamin ada sejak ujian dibuat (backend). CHECK `ck_exams_status`. Index `ix_exams_course_owner (course_id, created_by_user_id)` dan `ix_exams_question_set_id`. Ujian dibuat hanya dari paket soal yang berisi ≥ 1 soal (backend). Kolom `results_published_at` (M9, tombol Terbitkan nilai) dihapus di M10 (D-55): hasil mahasiswa terlihat begitu pengerjaannya tidak memiliki jawaban `ungraded`/`needs_review`/`failed`, dihitung saat dibaca.

### 13.3 `exam_classes` *(M8)*

| Kolom | Tipe | Null | Keterangan |
|---|---|---|---|
| `id` | `uuid` PK | | |
| `exam_id` | `uuid` FK → `exams.id` | NOT NULL | CASCADE |
| `class_id` | `uuid` FK → `classes.id` | NOT NULL | CASCADE |

Unique `(exam_id, class_id)`; index `class_id` (daftar ujian mahasiswa).

### 13.4 `exam_questions` *(M8; `keywords` M10)*

| Kolom | Tipe | Null | Keterangan |
|---|---|---|---|
| `id` | `uuid` PK | | |
| `exam_id` | `uuid` FK → `exams.id` | NOT NULL | CASCADE |
| `question_id` | `uuid` FK → `questions.id` | NULL | Asal salinan; SET NULL |
| `position` | `smallint` | NOT NULL | Nomor soal, mulai 1 |
| `points` | `numeric(5,2)` | NOT NULL | Bobot > 0; persen di naskah = bobot ÷ total × 100 |
| `question_type` | `varchar(20)` | NOT NULL | Salinan |
| `difficulty` | `varchar(10)` | NOT NULL | Salinan (untuk urutan per kesulitan) |
| `topic_name` | `varchar(255)` | NULL | Salinan nama topik efektif (untuk urutan per topik dan rekap) |
| `question_text` | `text` | NOT NULL | Salinan |
| `options` | `jsonb` | NULL | Salinan opsi PG `[{"content", "is_correct"}]` urut posisi; NULL untuk tipe lain |
| `answer_key` | `text` | NULL | Salinan |
| `accepted_answers` | `jsonb` | NULL | Salinan |
| `rubric` | `text` | NULL | Salinan |
| `explanation` | `text` | NULL | Salinan |
| `keywords` | `jsonb` | NULL | Salinan `questions.keywords` (M10); CHECK `ck_exam_questions_keywords_essay` |
| `created_at` | `timestamptz` | NOT NULL | |

Unique `(exam_id, position)`; index `question_id`. CHECK `points > 0`, `question_type` dan `difficulty` sama dengan `questions`. Aturan isi per tipe sudah dijaga saat soal masuk bank; backend memvalidasi ulang saat menyalin.

### 13.5 `exam_attempts` *(M9)*

| Kolom | Tipe | Null | Keterangan |
|---|---|---|---|
| `id` | `uuid` PK | | |
| `exam_id` | `uuid` FK → `exams.id` | NOT NULL | RESTRICT (paket yang sudah dikerjakan tidak dapat dihapus) |
| `student_user_id` | `uuid` FK → `users.id` | NOT NULL | RESTRICT (hapus mahasiswa yang punya pengerjaan → 409; nonaktifkan saja) |
| `started_at` | `timestamptz` | NOT NULL | |
| `deadline_at` | `timestamptz` | NOT NULL | min(`started_at` + durasi, `exams.ends_at`) |
| `submitted_at` | `timestamptz` | NULL | Saat dikumpulkan; = `deadline_at` bila difinalisasi setelah batas lewat |
| `violation_count` | `smallint` | NOT NULL, default 0 | Jumlah kejadian keluar layar penuh, pindah tab/jendela, atau PrintScreen selama pengerjaan (D-50); CHECK ≥ 0 |

Unique `(exam_id, student_user_id)` (satu pengerjaan, A-19); index `student_user_id`. Tanpa `created_at`: `started_at` adalah waktu dibuat.

### 13.6 `exam_answers` *(M9; kolom penilaian AI M10)*

Satu baris per soal dibuat saat pengerjaan dimulai, sehingga simpan otomatis cukup `UPDATE`.

| Kolom | Tipe | Null | Default | Keterangan |
|---|---|---|---|---|
| `id` | `uuid` PK | | | |
| `attempt_id` | `uuid` FK → `exam_attempts.id` | NOT NULL | | CASCADE |
| `exam_question_id` | `uuid` FK → `exam_questions.id` | NOT NULL | | RESTRICT |
| `selected_position` | `smallint` | NULL | | PG: posisi opsi yang dipilih |
| `answer_text` | `text` | NULL | | BS `true`/`false`, isian singkat, esai |
| `status` | `varchar(15)` | NOT NULL | `'ungraded'` | `ungraded`, `auto_graded`, `needs_review`, `reviewed` (M9); `failed` (M10: penilaian AI esai gagal) |
| `method` | `varchar(15)` | NULL | | `key` (PG/BS), `exact` (isian singkat sama dengan kunci, termasuk tidak cocok → 0), `alternative`, `manual` (M9); `approximate` (isian singkat dalam toleransi salah ketik, nilai bertahap) dan `ai` (usulan AI diterima lewat Terima semua) ditambah M10 |
| `score` | `numeric(5,2)` | NULL | | Poin final, 0 ≤ `score` ≤ `points` (backend). Esai: NULL sampai ditinjau dosen; usulan AI tidak disimpan di sini |
| `ai_score` | `smallint` | NULL | | M10: skor LLM 0–5 (0 tanpa LLM bila jawaban kosong). CHECK `ck_exam_answers_ai_score` |
| `keyword_score` | `numeric(3,2)` | NULL | | M10: skor kata kunci 0–5; NULL bila soal tanpa kata kunci. CHECK `ck_exam_answers_keyword_score`. Usulan poin = (0,3 · `keyword_score` + 0,7 · `ai_score`) ÷ 5 × `points`, dihitung saat dibaca |
| `ai_reason` | `text` | NULL | | M10: alasan skor dari LLM |
| `prompt_version` | `varchar(50)` | NULL | | M10: `grade-essay-v1`; NULL bila LLM tidak dipanggil |
| `ai_model` | `varchar(100)` | NULL | | D-61: model LLM yang menilai esai. Migration `f1b6d8a3c5e2` |
| `error_message` | `text` | NULL | | M10: alasan bila `status = 'failed'` |
| `feedback` | `text` | NULL | | Umpan balik dosen |
| `graded_by_user_id` | `uuid` FK → `users.id` | NULL | | Dosen yang menilai/mengubah; NULL = otomatis; SET NULL |
| `created_at`, `updated_at` | `timestamptz` | NOT NULL | | |

Unique `(attempt_id, exam_question_id)`. CHECK `ck_exam_answers_status`, `ck_exam_answers_method`, `ck_exam_answers_score` (`score >= 0`), `ck_exam_answers_ai_score`, `ck_exam_answers_keyword_score`; batas atas `score ≤ points` dijaga backend.

### 13.7 Perilaku `ON DELETE`

| FK | Aksi | Alasan |
|---|---|---|
| `exams.course_id` | RESTRICT | Sama dengan konten dosen lain (§11) |
| `exams.created_by_user_id`, `question_sets.created_by_user_id`, `question_sets.course_id` | RESTRICT | Dosen yang punya paket atau ujian tidak dapat dihapus (409) |
| `exams.question_set_id` | SET NULL | Ujian tetap utuh saat paket soal dihapus |
| `question_set_items.question_set_id`, `question_set_items.question_id` | CASCADE | Item ikut hilang bersama paket atau soal bank |
| `exam_classes.exam_id`, `exam_classes.class_id` | CASCADE | Penugasan ikut hilang; pengerjaan tidak bergantung pada kelas |
| `exam_questions.exam_id` | CASCADE | Ujian tanpa pengerjaan boleh dihapus |
| `exam_questions.question_id` | SET NULL | Salinan tetap utuh |
| `exam_attempts.exam_id` | RESTRICT | Menjaga nilai |
| `exam_attempts.student_user_id` | RESTRICT | Menjaga nilai |
| `exam_answers.attempt_id` | CASCADE | |
| `exam_answers.exam_question_id` | RESTRICT | Soal terkunci setelah dikerjakan |
| `exam_answers.graded_by_user_id` | SET NULL | |

---

## 14. Rencana migration

Tidak ada migration yang dibuat pada tahap dokumentasi ini. Berikut daftar yang akan dibuat (Alembic, satu per milestone, lihat `DEVELOPMENT_PLAN.md`).

| Milestone | Migration | Isi | Risiko |
|---|---|---|---|
| M0 | `users` | `ADD COLUMN is_active boolean NOT NULL DEFAULT true`; normalisasi email ke huruf kecil (data) + `CHECK email = lower(email)`; unique parsial `nip` dan `nrp`; CHECK identitas per role; index `role` | Data lama dengan email huruf besar atau NIP/NRP ganda akan membuat migration gagal. Periksa dulu (`SELECT lower(email), count(*) … HAVING count(*) > 1`) |
| M0 | `classes` | Ganti unique `(user_course_id, class_index)` → `(user_course_id, academic_year, term, class_index)`; index `(academic_year, term)`; default `status = 'active'` | Longgar, tidak ada data yang melanggar |
| M0 | nilai enum, index FK | Kolom enum lama menyimpan **nama** anggota Python (`LECTURER`, `ODD`, `THEORETICAL`); dikonversi ke **value** huruf kecil sesuai dokumen ini (`users.role`, `courses.delivery_type`, `classes.term`, `classes.status`). Index `user_courses.course_id`, `class_students.user_id` (§8) | Model memakai `values_callable`, jadi kode dan data harus naik bersama |
| M2 | CHECK enum | `ck_users_role`, `ck_courses_category`, `ck_courses_delivery_type`, `ck_classes_term`, `ck_classes_status` (revisi `7c1e4b2a9d55`) | Gagal bila ada data dengan nilai di luar daftar; periksa dengan `SELECT DISTINCT` per kolom dahulu |
| M4 | `materials` | Tabel `materials` + index, tanpa `segmentation_mode`, `manual_topics`, `warning`; CHECK status `pending`/`extracting`/`ready`/`failed` (D-35). Revisi `84bceed0758c` | — |
| M5 | `topics`, `material_segments`, `material_chunks`; kolom materi | `material_segments` tanpa `heading` (D-34). Tambah `materials.segmentation_mode` (termasuk nilai `manual`, D-30), `materials.manual_topics`, `materials.warning` (D-34), dan nilai status `segmenting`, `chunking` (D-35). Revisi `5d2f9a7c3e61`; `9e4b1c7a2f08` menjadikan `material_segments.topic_id` NOT NULL ON DELETE CASCADE (D-38); `c3a8e5d1b7f4` menambah `topics.merged_into_topic_id` dan unique nama parsial (D-40) | Mengganti CHECK `ck_materials_status`; materi `ready` dari M4 belum punya segmen dan perlu Proses ulang |
| Pra-M6 | `academic_period_starts`; `classes` | Tabel jadwal tanggal mulai periode + CHECK term + unique `(academic_year, term)`; hapus `classes.status` dan `ck_classes_status` (D-42). Revisi `b7d4e2f9a1c6` | Nilai status manual hilang; downgrade mengisi `active` |
| M6 | `questions`, `question_options` | + CHECK, unique parsial `is_correct` (`ux_question_options_correct`); kolom salinan `topic_name_snapshot`, `material_title_snapshot` (D-31). Revisi `e5f1a9c3d7b2` | — |
| M7 | `question_generations`, `generated_questions` | + FK `generated_questions.question_id` (unique `uq_generated_questions_question_id`); `source_quote`, `source_chunk_id` (D-32); CHECK enum dan `question_count`. Revisi `f3b8d2a6c4e9` | — |
| M8 | `question_sets`, `question_set_items`, `exams` (dengan `question_set_id`), `exam_classes`, `exam_questions`; `questions.accepted_answers`; `courses.study_program`, `courses.department` | §13.1–§13.4 (tanpa kolom M9/M10) + CHECK `exam_type`, `term`, `nature`, `duration_minutes`, `question_type`, `difficulty`, `points > 0`, `ends_at > starts_at`, `ck_questions_accepted_answers_short_answer`. Revisi `a6d2c8e4f1b3` | — |
| M9 | `exam_attempts` (+ `violation_count`, D-50), `exam_answers`; `exams.status`, `exams.results_published_at` | §13.2, §13.5, §13.6 tanpa kolom LLM + CHECK `status`, `method`, `score`, `violation_count`. Revisi `c4f7a1e9b2d6`; `exams.show_answer_key` revisi `e2a9d4b7c3f8` (D-52) | — |
| D-54 | `departments`, `study_programs`; `users.study_program_id`, `users.department_id` (prodi kelas diturunkan dari peserta, tanpa kolom); hapus `courses.study_program`, `courses.department` | Unique `departments.code`, `departments.name`, `study_programs (level, name)`; CHECK `level` (`d3`, `str`, `lj`), `ck_users_study_program_student`, `ck_users_department_lecturer`; semua FK RESTRICT. Revisi `b9e3f1a7c5d2` | Teks prodi/departemen mata kuliah hilang |
| M10 | `questions.keywords`, `exam_questions.keywords`, `generated_questions.accepted_answers`/`keywords`; `exam_answers.ai_score`, `keyword_score`, `ai_reason`, `prompt_version`, `error_message`; status `failed`, metode `approximate`/`ai`; drop `exams.results_published_at` | §5.11, §13.1, §13.2, §13.4, §13.6 + CHECK `ck_questions_keywords_essay`, `ck_exam_questions_keywords_essay`, `ck_exam_answers_ai_score`, `ck_exam_answers_keyword_score`. Revisi `d8c3f5a2e7b1` (D-55) | — |
| M10 (D-60) | `material_chunks.last_sampled_at` | §5.9, §10.2. Revisi `e4a7c2f9b1d3` | — |
| M10 (D-61) | `exam_answers.ai_model` | §13.6. Revisi `f1b6d8a3c5e2` | — |

**Perubahan image Postgres.** `postgres:16-alpine` (musl) → `pgvector/pgvector:pg16` (Debian, glibc) memiliki perbedaan collation; data directory dari image lama **tidak boleh** langsung dipakai ulang. Karena data saat ini hanya data seed/dev, cukup `docker compose down -v` lalu migrasi ulang dan seed. Jika ada data berharga, gunakan `pg_dump` → restore. D-33 (2026-12-17) mengganti `pgvector/pgvector:pg16` → `postgres:16` tanpa reset volume: keduanya Debian dengan PostgreSQL 16 yang sama, dan tidak ada database yang memasang ekstensi `vector`.

**Endpoint yang terdampak (kode, bukan migration):** `DELETE /courses/{id}` harus memetakan `IntegrityError` akibat `RESTRICT` menjadi HTTP 409 setelah M4 dan M6. `DELETE /users/{id}` juga harus memetakannya menjadi 409 sejak M4 (dosen yang memiliki konten).

Setiap migration diuji: `alembic upgrade head` pada database kosong, lalu `downgrade -1`, lalu `upgrade head` lagi.
