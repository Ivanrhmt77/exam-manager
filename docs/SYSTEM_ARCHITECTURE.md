# ExamManager — System Architecture

> Arsitektur final (scope MVP). Setiap pilihan beralasan di [`PROJECT_DECISIONS.md`](PROJECT_DECISIONS.md) (ID `D-xx` dirujuk di bawah). Skema data: [`DATABASE_DESIGN.md`](DATABASE_DESIGN.md). Alur proses: [`SYSTEM_FLOW.md`](SYSTEM_FLOW.md).
> Bagian bertanda **[ada]** sudah terimplementasi di repository; **[rencana]** belum.

## 1. Gambaran keseluruhan

```mermaid
flowchart LR
    B["Browser<br/>React SPA (Vite)"] -- "HTTPS/JSON<br/>Bearer JWT" --> A
    subgraph S["Satu mesin (Docker Compose)"]
      A["API<br/>FastAPI (1 proses)"] --> P[("PostgreSQL 16")]
      A --> F[/"Volume: file materi"/]
      A -. "task latar<br/>BackgroundTasks" .-> A
    end
    A -- "HTTPS" --> L["LLM provider<br/>(generate JSON)"]
```

Tiga container: `postgres`, `api`, `client` (nginx menyajikan build statis). Tidak ada Redis, worker, MinIO, atau Qdrant (D-06, D-08, D-09).

Satu proses API menangani dua jenis beban: request–response cepat (CRUD, auth) dan tugas latar yang lama (pemrosesan materi, generasi soal). Keduanya berbagi kode dan database yang sama.

## 2. Frontend

**Stack (D-02):** React 19, TypeScript, Vite, React Router, Tailwind CSS 4, komponen shadcn/base-ui yang sudah ada, `axios`, `lucide-react`. `recharts` baru ditambahkan jika fitur statistik (ditunda) dikerjakan.

### 2.1 Struktur

```text
client/
├─ index.html, vite.config.ts, nginx.conf (untuk image produksi)
└─ src/
   ├─ main.tsx, routes.tsx
   ├─ lib/
   │  ├─ api.ts          # instance axios + interceptor (token, 401)
   │  ├─ auth.tsx        # AuthProvider, useAuth(), RequireAuth, RequireRole
   │  └─ utils.ts        # cn() = clsx + tailwind-merge
   ├─ components/ui/     # button, input, checkbox, label, + komponen yang diportasi
   ├─ shared/            # shell dan komponen lintas fitur (RoleShell, PageHeader, Modal, …)
   ├─ styles/            # globals.css (token warna/tipografi)
   └─ features/
      ├─ auth/           # halaman login, ganti password
      ├─ admin/          # dosen, mahasiswa, mata kuliah, kelas
      ├─ lecturer/       # dashboard, mata kuliah, kelas
      ├─ course/         # konteks satu mata kuliah: overview, materials, topics, generation, bank
      └─ student/        # dashboard, kelas, ujian, ruang ujian, hasil
```

Aturan: kode khusus satu fitur berada di folder fiturnya (halaman, komponen, fungsi panggilan API, tipe). `shared/` hanya untuk yang dipakai ≥ 2 fitur.

Sejak M1 yang **[ada]**: `index.html`, `vite.config.ts` (alias `@` → `src`, konfigurasi Vitest), `nginx.conf`, `main.tsx`, `routes.tsx`, `lib/{api.ts, auth.tsx, utils.ts}`, `components/ui/{button,checkbox,input,label}`, `shared/` (`RoleShell`, `navigation.ts`, `PageHeader`, `NotFoundPage`, `FormField`, `Alert`, `AppLogo`), `features/auth/` (login, ganti password, profil, validasi form), `features/student/` (dashboard ringkas). `features/course` dibuat pada M4.

Sejak M2 yang **[ada]**: `lib/useAsync.ts` (hook muat data: `data/error/loading/reload`), `lib/pagination.ts`; `shared/` `Modal` (base-ui Dialog), `ConfirmDialog`, `Toast` (`ToastProvider`/`useToast`), `DataState` (loading/empty/error), `Table`, `Pagination`, `SearchInput`, `SelectField`, `Badge`, `StatCard`, `ClassViews`, `academic.ts` (tipe dan label mata kuliah/kelas); `features/admin/` (dashboard, dosen, mahasiswa, mata kuliah + dosen pengampu, kelas, detail kelas + peserta); `features/lecturer/` (dashboard, Mata Kuliah Saya, Kelas Saya, detail kelas hanya baca). Seluruh kode Next.js (`src/app`, `proxy.ts`, auth lama berbasis cookie/refresh token, `next.config.ts`, ESLint Next, `client/CLAUDE.md`, `client/AGENTS.md`) sudah dihapus. Tes frontend: Vitest (`pnpm test`) untuk fungsi murni (pengalihan per role, klasifikasi error auth, pesan error API, validasi form).

Sejak M4 yang **[ada]**: `features/lecturer/CourseLayout.tsx` (memuat mata kuliah, `useCourse()` lewat outlet context), `shared/navigation.ts` `courseNavigation()` (sidebar konteks mata kuliah di `RoleShell`), `features/materials/` (`api.ts`, `materials.ts` tipe/label/validasi/`usePolling`, `MaterialsPage`, `MaterialDetailPage`, `UploadMaterialModal`, `EditMaterialModal`, `MaterialStatusBadge`, `MaterialPreview` (pratinjau PDF per halaman dengan `pdfjs-dist` yang dimuat lazy, D-36)).

Sejak M5 yang **[ada]**: `features/materials/` `TopicModeFields` (pilihan Otomatis/Manual + daftar nama topik, dipakai modal unggah dan Atur ulang topik), `ReorganizeTopicsModal`, `MaterialTopics` (topik materi berurutan + "Juga di N materi lain", aksi topik, isi chunk), `ChunkList`; `features/topics/` (`api.ts`, `topics.ts`, `TopicsPage` dengan mode Pilih dan hapus massal, `TopicMaterials` (materi + isi chunk per topik), `TopicActions` dan `useTopicDialogs` (Ubah/Gabungkan/Pisahkan, dipakai halaman Topik dan detail materi), `TopicFormModal`, `MergeTopicModal`, `SplitTopicModal`); menu Topik di `courseNavigation()`; varian `warning` pada `shared/Alert`.

Tahap Ujian (D-46, D-47) **[ada, M8]** menambah `features/question-sets/` (`QuestionSetsPage` daftar paket soal, `QuestionSetDetailPage` editor daftar soal lokal yang disimpan sekaligus dengan peringatan perubahan belum disimpan saat pindah halaman, `QuestionSetFormModal`, `QuestionPickerModal`, `AutoAssembleModal`; fungsi murni bobot, persen, urutan soal [acak, per tipe, per topik, per kesulitan], dan baris distribusi di `questionSets.ts`) dan `features/exams/` (`ExamsPage`, `ExamDetailPage` dengan info, panel Peserta (`ExamParticipants`), salinan soal read-only, ambil ulang dari paket; `ExamFormModal` (termasuk pilihan kelas peserta) juga dipakai tombol **Pakai untuk ujian** di paket; `DownloadModal`; `ExamStatusBadge` + `examStatus` (status dari jadwal, `lib/useNow`), `ClassExamsPanel` (detail kelas dosen), `UpcomingExamsPanel` (dashboard dosen), D-49; fungsi murni form jadwal WIB dan nama berkas di `exams.ts`). Pratinjau PDF memakai `shared/PdfPreview.tsx` yang dipakai bersama pratinjau materi. Fungsi murni diuji Vitest. Naskah dibuat di server; tanpa library PDF di frontend selain `pdfjs-dist` untuk pratinjau. **[ada, M9]** `ExamParticipants` (peserta dan nilai, polling 15 detik; M10: tanpa Terbitkan nilai, Unduh rekap CSV dibuat di browser), `AttemptReviewPage` (tinjau dan nilai jawaban; M10: usulan AI, Terima semua usulan AI, Nilai ulang dengan AI, muat ulang 4 detik selama AI menilai), `AnswerCard` (dipakai juga di hasil mahasiswa; kata kunci, keterangan salah ketik); `features/student/` (`StudentClassesPage`, `StudentClassDetailPage`, `StudentExamsPage`, `StudentExamDetailPage`, `ExamRoomPage` di luar `RoleShell`, `useExamGuard` [layar penuh, fokus, anti-salin, PrintScreen; D-50], `StudentResultPage`, halaman hasil yang berubah menjadi kunci dan pembahasan [D-52], fungsi murni fase/aksi/timer di `studentExams.ts`). **[ada, M10]** usulan nilai esai AI (D-55); kata kunci esai di form soal dan form ubah kandidat (`QuestionFields`, `parseKeywords`/`formatKeywords` di `questions.ts`).

Sejak D-63 **[ada]**: `shared/Layout.tsx` (`Page`, `Section`, `FormSection`, `DetailList`), `shared/RowActions.tsx` (`RowActions`, `ActionMenu` berbasis base-ui Menu), `shared/selection.tsx` (`useSelection` dengan mode pilih, kotak centang tabel, `SelectionControls` [D-64], `BulkDeleteDialog`, `deleteEach` untuk hapus massal lewat `DELETE` tunggal berurutan), `ConfirmDialog` dengan `consequences` dan `requirePhrase`, breadcrumb di `PageHeader` (`shared/BackLink.tsx` dihapus), token warna semantik + kelas `type-*` berbasis peran + token gerak di `styles/globals.css`. Tanpa dependency baru; rincian pola di UI_DESIGN §6–§9. Sejak D-66 **[ada]**: `Table` tanpa gulir horizontal dengan label sel otomatis untuk tampilan kartu di layar kecil (CSS `.data-table` di `styles/globals.css`), `usePaged` di `shared/Pagination.tsx` untuk paginasi semua tabel, `lib/truncateTitles.ts` (tooltip teks terpotong). Sejak D-67 **[ada]**: `lib/limits.ts` (batas `maxLength` input, sama dengan `server/app/limits.py` yang dipakai `max_length` skema Pydantic), `Table scroll` untuk tabel impor, latar login `assets/login-background.webp`. Sejak D-64 **[ada]**: `shared/AttentionList.tsx` (daftar Perlu tindakan), `features/lecturer/attention.ts` (item Perlu tindakan dari ringkasan dosen), Beranda admin/dosen/mahasiswa dan Ringkasan mata kuliah memakai endpoint ringkasan; konfirmasi Keluar di `RoleShell`.

### 2.2 Routing dan akses

Struktur rute mengikuti prototype Figma (UI_DESIGN §5) dengan nama rute berbahasa Inggris (D-23). Pada MVP hanya rute berikut yang aktif:

| Role | Rute aktif |
|---|---|
| Publik | `/login` |
| Semua yang login | `/change-password`; profil per role (`/profile`, `/admin/profile`, `/student/profile`) |
| Dosen | `/` (dashboard), `/courses`, `/classes`, `/classes/:id`, `/courses/:id/{overview,materials,topics,generations,bank,question-sets,exams}`, `/courses/:id/exams/:examId`, `/courses/:id/exams/:examId/attempts/:attemptId` |
| Mahasiswa | `/student`, `/student/{classes,exams}`, `/student/classes/:id`, `/student/exams/:examId`, `/student/exams/:examId/result`, `/student/exams/:examId/attempt` (tanpa shell), `/student/profile` |
| Admin | `/admin`, `/admin/{lecturers,students,courses,classes}`, `/admin/classes/:id`, `/admin/profile` |

`RequireAuth` memulihkan sesi (`GET /auth/me`) sekali saat aplikasi dimuat. `RequireRole` mengarahkan role yang salah ke beranda role-nya. **Guard frontend hanya kenyamanan; keamanan ada di API.**

### 2.3 Komunikasi dengan backend

- Satu instance `axios`; `baseURL` dari `VITE_API_BASE_URL` (variabel build-time).
- Token disimpan di `localStorage`. Interceptor request menempelkan `Authorization: Bearer`. Interceptor response: 401 pada request bertoken (bukan login) → hapus token, arahkan ke `/login` dengan pesan "Sesi Anda berakhir"; setelah login ulang pengguna dikembalikan ke halaman terakhir bila role-nya boleh membukanya. 403 `PASSWORD_CHANGE_REQUIRED` → arahkan ke `/change-password`. Pesan `detail` backend (bahasa Inggris) dipetakan ke pesan Indonesia di `getApiErrorMessage`; `detail` yang belum dipetakan ditampilkan apa adanya.
- Data dimuat lewat hook sederhana per fitur (state lokal, `useAsync`). Tanpa library state global (D-18).
- Daftar data master (pengguna, mata kuliah, kelas) dimuat utuh; pencarian, filter, dan pagination (10 baris) dilakukan di klien. Skala MVP (puluhan–ratusan baris) tidak membutuhkan pagination server; bila daftar tumbuh besar, tambahkan `limit/offset` pada endpoint terkait.
- Status proses panjang (materi, generasi): polling `GET` tiap 2–3 detik selama status bukan terminal (`ready`/`completed`/`failed`); polling berhenti saat halaman ditutup.
- Setiap halaman data memiliki state loading, empty, error, success (UI_DESIGN §9.3).

## 3. Backend

**Stack (D-01, D-03):** Python 3.12, FastAPI, SQLAlchemy 2 (sinkron), Alembic, Pydantic v2 + pydantic-settings, PyJWT, `pwdlib[argon2]`, `uvicorn`. Tahap AI (M3) menambah `pdfminer.six`, `pypdf`, python-docx, python-pptx, `pillow`, dan SDK satu provider LLM (`google-genai`).

### 3.1 Struktur **[rencana]** (D-07)

```text
server/
├─ Dockerfile, requirements.txt, alembic/, alembic.ini
├─ tests/
└─ app/
   ├─ main.py          # FastAPI(), CORS, include_router, hook startup (pemulihan status, tutup pengerjaan lewat batas)
   ├─ config.py        # Settings (satu-satunya pembaca environment)
   ├─ database.py      # engine, SessionLocal, Base, get_db, timestamps(), get_or_404, commit_or_409
   ├─ validators.py    # validator Pydantic bersama: reject_null, blank_to_none, non_blank, required_text
   ├─ security.py      # hash password, buat/baca JWT
   ├─ deps.py          # get_current_user, require_role, require_lecturer, assigned_to, require_course_access
   ├─ llm.py           # generate_json()                (tahap AI)
   ├─ storage.py       # material_dir(), original_path(), elements_path(), preview_path(), save_file(), delete_material_dir()
   ├─ auth/            # router, schemas
   ├─ users/           # models, schemas, router
   ├─ academic/        # models, schemas, period.py; router: courses.py, classes.py, calendar.py, me.py, dashboard.py (D-64)
   ├─ materials/       # models, schemas, router, extract.py, segment.py, figures.py, chunk.py, cli.py, pipeline.py
   ├─ topics/          # models, schemas, router
   ├─ questions/       # models, schemas, router   (bank soal + options)
   ├─ generation/      # models, schemas, router, retrieval.py, prompts.py, rules.py, run.py
   ├─ exams/           # models, schemas, router (ujian, dosen), sets.py (paket soal), assembly.py, document.py, assets/ (logo, opsional); M9: student.py, attempts.py, grading.py; M10: essay.py
   └─ seed.py
```

Sejak M0 yang **[ada]**: `config.py`, `database.py` (+ `get_or_404`, `commit_or_409`, `str_enum`, `enum_check`), `security.py`, `deps.py`, `auth/`, `users/`, `academic/`, `seed.py`, `tests/`. Sejak M3 **[ada]**: `llm.py` dan `materials/extract.py`, `segment.py`, `figures.py` (deskripsi gambar), `chunk.py`, `cli.py` (skrip uji tanpa DB). Sejak M4 **[ada]**: `deps.require_course_access` (dosen pengampu; selain itu 404), `storage.py`, `materials/{models,schemas,router,pipeline}.py` (tahap ekstraksi), pemulihan status saat startup di `main.py`. Sejak M7 **[ada]**: `generation/{models,schemas,router,prompts,rules,retrieval,run}.py` dan pemulihan generasi saat startup. Sejak M5 **[ada]**: `topics/{models,schemas,router}.py`, model `MaterialSegment`/`MaterialChunk` di `materials/models.py`, pipeline lengkap, dan `figures.add_figures` (tahap deskripsi gambar yang dipakai bersama CLI dan pipeline). Modul konten lain dibuat pada milestone masing-masing. Lapisan lama berbasis tipe (`api/v1/endpoints`, `crud`, `models`, `schemas`, `core`, `db`) dan `worker/` sudah dihapus. Refactor sebelum M6 (tanpa perubahan API maupun skema): router `academic` dipecah per sumber (`courses.py` mata kuliah + penugasan dosen, `classes.py` kelas + peserta, `calendar.py` ringkasan admin + kalender akademik + periode berjalan, `me.py` data milik dosen), validator Pydantic bersama dipindah ke `validators.py`, kolom `created_at`/`updated_at` memakai `database.timestamps()`, path file materi dipindah dari `pipeline.py` ke `storage.py`, dan kondisi "dosen pengampu" memakai `deps.assigned_to`.

### 3.2 Tanggung jawab modul

| Modul | Tanggung jawab | Ada logika non-CRUD? |
|---|---|---|
| `auth` | login, `me`, ganti password | tipis |
| `users` | CRUD dosen/mahasiswa, aktivasi, reset password | tidak |
| `academic` | mata kuliah, penugasan dosen, kelas, peserta kelas | tidak |
| `materials` | upload, daftar, detail, hapus, proses ulang; **pipeline** ekstraksi → segmentasi → deskripsi gambar → chunking | **ya** (`extract`, `segment`, `chunk`, `pipeline`) |
| `topics` | daftar, koreksi (ubah nama, tambah, hapus, pindah segmen, gabung) | sedikit |
| `questions` | bank soal: daftar+filter, CRUD manual, validasi per tipe | validasi tipe |
| `generation` | permintaan generasi, retrieval, prompt, parsing, review (edit/terima/tolak) | **ya** |
| `exams` (D-46, D-47) | paket soal (manual dan otomatis, merujuk bank soal), ujian dari paket dengan salinan soal, kelas peserta, naskah DOCX/PDF **[ada, M8]**; pengerjaan mahasiswa (`student.py`), penilaian dan tinjau (`attempts.py`, `grading.py`), rekap, terbit nilai **[ada, M9]**; penilaian esai LLM sebagai usulan, isian singkat toleran salah ketik, nilai terbit otomatis **[ada, M10, D-55]** | **ya** (`assembly`, `document`, `grading`; `essay` penilaian esai latar) |

Aturan:

- CRUD sederhana ditulis langsung di router dengan `Session` dari `Depends(get_db)`. Duplikasi ditangani oleh unique index dan `IntegrityError` → HTTP 409.
- Skema `*Update` (PATCH) menolak `null` untuk kolom NOT NULL (validator `reject_null` di `app/validators.py`) sehingga hasilnya 422, bukan `IntegrityError` → 409. Kolom yang boleh kosong (mis. `description`, `room`) tetap menerima `null`.
- File `service`/pipeline dibuat **hanya** ketika ada logika multi-langkah (materi, generasi). Tidak ada kelas repository, factory, atau manager.
- Dependency antar modul: `materials`, `topics`, `questions`, `generation` boleh mengimpor model `academic`; tidak sebaliknya. `generation` boleh mengimpor model `materials`, `topics`, `questions`. `exams` (rencana) boleh mengimpor model `academic` dan `questions`.
- Logika yang dipakai ≥ 2 tempat dijadikan fungsi bantu (contoh: `get_or_404`).

### 3.3 Endpoint

Awalan `/api/v1` (D-17). **[ada]** = sudah di kode; sisanya rencana.

| Modul | Endpoint | Akses |
|---|---|---|
| auth | `POST /auth/login`, `GET /auth/me`, `POST /auth/change-password` [ada] | publik / login |
| users | `POST/GET/PATCH/DELETE /users`, `/users/{id}` (PATCH juga untuk `is_active`); `POST /users/{id}/reset-password` (kembali ke NIP/NRP + wajib ganti) [ada]; `POST /users/import` (body `{role: lecturer|student, rows:[{line,name,email,number}]}`, `number` = NIP/NRP, 1–200 baris; balasan `{created, skipped:[{line,reason}]}`) [ada]. Akun admin tidak dapat diubah/dihapus/direset lewat endpoint ini (403) | admin |
| academic | `/courses` CRUD (respons memuat `lecturers`); `POST /courses/import` (body `{rows:[{line,code,name,description,credits,category,delivery_type}]}`, 1–200 baris; balasan `{created, skipped}`); `/classes` CRUD (respons memuat `course`, `lecturer`, `student_count`, dan `study_programs` = prodi unik peserta, D-54; `POST /classes` menerima `course_id` + `lecturer_id` dosen yang sudah ditugaskan (selain itu 400) dan menentukan `class_index` otomatis); `GET/POST /departments`, `PUT/DELETE /departments/{id}`, `GET/POST /study-programs`, `PUT/DELETE /study-programs/{id}` (`programs.py`, D-54; hapus yang masih dipakai → 409), `POST /study-programs/import` (body `{rows:[{line,department,level,name}]}`, 1–200 baris; balasan `{created, skipped}`, D-65); `GET/POST /assignments`, `DELETE /assignments/{id}` (penugasan dosen–mata kuliah dengan `course`, `user`, `class_count`; hapus ikut menghapus kelas, D-53); `POST /classes/import` (body `{rows:[{line,course_code,nip,academic_year,term,schedule_day,schedule_start_time,schedule_end_time,room}]}`, 1–200 baris; balasan `{created, skipped}`); `GET /classes/{id}/students`, `POST /classes/{id}/students` (`{nrps: [...]}` → `{added, already_enrolled, not_found}`; dipakai untuk tambah satu maupun massal), `DELETE /classes/{id}/students/{user_id}`; `GET /admin/summary` (jumlah dosen, mahasiswa, mata kuliah, kelas, kelas aktif; D-64: departemen, program studi, pengguna nonaktif, pengguna aktif yang belum mengganti kata sandi, mata kuliah tanpa dosen, kelas aktif tanpa peserta, mahasiswa aktif tanpa kelas aktif) [ada]; `GET /admin/academic-calendar?academic_year=` (empat semester satu tahun ajaran: tanggal mulai, tanggal bawaan, `custom`, `current`; `earliest_start` dan `next_year_start` sebagai batas; tanpa parameter = tahun ajaran berjalan), `PUT /admin/academic-calendar/{year}` (`{odd, odd_short, even, even_short}` disimpan sekaligus; 422 bila tidak berurutan, di luar batas, atau mengubah tanggal semester yang sudah selesai; tanggal sama dengan bawaan tidak disimpan, D-42); `GET /academic-period` untuk semua role (periode sekarang + berikutnya). `status` kelas di respons dihitung dari periode sekarang dan `study_programs` dari peserta (`with_class_info` di `app/academic/period.py`) | admin |
| academic | `GET /me/courses`, `GET /me/classes`, `GET /me/classes/{id}`, `GET /me/classes/{id}/students` (hanya kelas miliknya; lainnya 404) [ada] | dosen |
| academic | `GET /me/courses/{id}` (mata kuliah yang diampu; lainnya 404) [ada] | dosen |
| academic | `GET /me/summary`, `GET /me/courses/{id}/summary` (`dashboard.py`, D-64): jumlah mata kuliah, kelas aktif, mahasiswa di kelas aktif, materi per status, topik, soal [total, AI, per tipe, per kesulitan], generasi berjalan dan yang punya kandidat belum ditinjau, paket soal, ujian per status [draf, terjadwal, berlangsung, selesai], pengerjaan dengan jawaban perlu ditinjau, dan daftar singkat (maks. 5) generasi serta ujian yang perlu ditindaklanjuti; hanya data milik dosen pada mata kuliah yang diampu; mata kuliah lain 404 [ada] | dosen |
| materials | `POST /courses/{id}/materials` (multipart `file`, `title?`, `description?`, `manual_topics` berulang untuk mode manual → 202), `GET /courses/{id}/materials` (milik dosen, terbaru dahulu), `GET/PATCH/DELETE /materials/{id}` (`PATCH` judul/deskripsi), `POST /courses/{id}/materials/bulk-delete` (`{material_ids}` 1–500 → `{deleted}`; semua atau tidak sama sekali, D-41), `POST /materials/{id}/reprocess` (body opsional `{manual_topics: [..] \| null}`: tanpa body = pengaturan tetap, larik = mode manual/Atur ulang topik, `null` = kembali otomatis; segmen dan chunk lama dihapus; → 202), `GET /materials/{id}/segments` (segmen urut posisi + topik + chunk + rentang halaman dari chunk), `GET /materials/{id}/file` (unduh file asli, nama asli), `GET /materials/{id}/preview` (PDF pratinjau; 404 bila belum `ready` atau tidak ada, D-36) [ada]. Materi milik dosen lain → 404; hapus/proses ulang saat `pending`/`extracting`/`segmenting`/`chunking`, atau selama generasi `pending`/`processing` memakai topik materi itu (D-43) → 409; file `.ppt`/`.doc`, format lain, kosong, atau > `MAX_UPLOAD_MB` → 422; daftar topik manual kosong, berisi nama kosong, kembar (tanpa membedakan huruf besar/kecil), atau > 255 karakter → 422 | dosen pada mata kuliah tsb |
| topics | `GET /courses/{id}/topics` (array topik aktif + `material_count`, `chunk_count`, `question_count`, `materials` [judul, jumlah chunk, rentang halaman per materi], `merged` [topik yang digabung ke dalamnya: id, nama, judul materi]; diurutkan menurut kemunculan pertama di materi, topik tanpa materi di akhir), `GET /topics/{id}/chunks` (chunk dikelompokkan per materi), `PATCH/DELETE /topics/{id}` (hapus: bagian materi dan chunk-nya ikut terhapus, D-38; nama topik efektif disalin ke `questions.topic_name_snapshot` lebih dahulu, D-31), `POST /courses/{id}/topics/bulk-delete` (`{topic_ids}` 1–500 → `{deleted}`; ada id yang bukan milik dosen di mata kuliah itu → 404 tanpa menghapus apa pun), `POST /topics/{id}/merge` (`{target_topic_id, name?}`; topik asal dan riwayatnya disembunyikan di bawah tujuan, lalu nama tujuan diganti bila `name` diisi; → 204), `POST /topics/{id}/split` (`{merged_topic_id, name}` → 200 topik yang dikembalikan; bukan bagian gabungan itu → 422) [ada]. Topik tersembunyi (D-40) → 404 pada semua endpoint topik. Topik hanya dibuat dari pemrosesan materi dan Pisahkan (D-39). Nama kembar per mata kuliah dan dosen (tanpa membedakan huruf besar/kecil) → 409; gabung ke diri sendiri atau ke topik mata kuliah lain → 422; topik milik dosen lain → 404 | dosen |
| questions | `GET /courses/{id}/questions` (filter `topic_id` [topik efektif, termasuk topik yang digabung ke dalamnya, D-40], `material_id`, `question_type`, `difficulty`, `source`, `q` [`ILIKE` pada teks soal]; paginasi `page`, `page_size` ≤ 100 → `{items, total, page, page_size}`, terbaru dahulu), `POST /courses/{id}/questions` (→ 201, `source=manual`), `GET/PUT/DELETE /questions/{id}` (`PUT` menerima isi soal lengkap dan mengganti opsi; `source` tidak berubah), `POST /courses/{id}/questions/bulk-delete` (`{question_ids}` 1–500 → `{deleted}`; ada id yang bukan milik dosen di mata kuliah itu → 404 tanpa menghapus apa pun) [ada]. Respons memuat `options`, `topic` (topik efektif + `in_materials`), `material`, dan salinan nama D-31. Validasi per tipe: PG 2–10 opsi unik dengan tepat satu benar dan tanpa `answer_key`; BS `answer_key` `true`/`false`; isian singkat `answer_key` wajib ≤ 255 karakter dan `accepted_answers` opsional (≤ 10, masing-masing ≤ 255 karakter, unik tanpa memandang huruf besar/kecil, berbeda dari kunci; tipe lain harus kosong; M8); esai `keywords` opsional (`[{keyword, synonyms}]`, ≤ 15 kata kunci, ≤ 10 sinonim, ≤ 100 karakter, unik tanpa memandang huruf besar/kecil; tipe lain harus kosong; M10, D-55); opsi hanya untuk PG, rubrik hanya untuk esai → 422. `topic_id`/`material_id` harus milik dosen di mata kuliah itu (topik tersembunyi D-40 ditolak) → 422. Soal dosen lain → 404 | dosen |
| generation | `POST /courses/{id}/generations` (`{topic_id`, `question_type`, `difficulty`, `bloom_level?`, `question_count` 1–10`}` → 202, D-45), `GET /courses/{id}/generations` (riwayat milik dosen, terbaru dahulu, dengan jumlah kandidat/diterima/ditolak), `GET /generations/{id}` (detail + kandidat + peringatan), `DELETE /generations/{id}` (→ 204; generasi berjalan → 409; kandidat ikut terhapus, soal bank tetap), `POST /generations/{id}/accept-all` (→ `{accepted}`), `POST /generations/{id}/reject-all` (→ `{rejected}`), `PUT /generated-questions/{id}` (edit isi lengkap; validasi aturan bank soal), `POST /generated-questions/{id}/accept`, `POST /generated-questions/{id}/reject` [ada]. Topik bukan milik dosen di mata kuliah itu atau topik tersembunyi → 422; topik tanpa chunk → 422; generasi/kandidat dosen lain → 404; kandidat yang sudah direview → 409 | dosen |
| question-sets **[ada, M8]** | `POST/GET /courses/{id}/question-sets` (daftar: judul, deskripsi, `question_count`, `total_points`, `exam_count`, terbaru diperbarui dahulu), `GET/PUT/DELETE /question-sets/{id}` (`PUT {title, description}`; detail memuat `assembly_rules` dan `items` dengan isi soal bank terkini dan nama topik efektif; hapus tidak menghapus ujian), `PUT /question-sets/{id}/items` (`{items: [{question_id, points}]}` berurutan, ≤ 200, mengganti seluruh daftar; soal ganda atau `question_id` bukan milik dosen di mata kuliah itu → 422; bobot > 0, ≤ 999, dua desimal), `POST /question-sets/{id}/assemble` (`{rules: [{topic_id?, question_type, difficulty?, count, points}] 1–30, dry_run}` → `{available}` per baris; tanpa `dry_run` juga `items` usulan acak tanpa duplikat yang mendahulukan soal yang belum ada di paket soal lain milik dosen, dan menyimpan `assembly_rules`; kurang → 422; daftar disimpan lewat `PUT .../items`). Paket dosen lain → 404 | dosen |
| exams **[ada, M8]** | `POST/GET /courses/{id}/exams` (daftar: ringkasan + `question_set` asal, `question_count`, `total_points`, `classes`; buat dengan `question_set_id` paket milik dosen di mata kuliah itu yang berisi ≥ 1 soal, selain itu 422; soal paket disalin), `GET/PUT/DELETE /exams/{id}` (`PUT` mengganti seluruh info ujian; jadwal `starts_at`/`ends_at` diisi berdua atau kosong berdua, harus bertimezone, `ends_at > starts_at`, durasi muat di rentang jadwal; `class_ids` wajib 1–100 = kelas dosen pada mata kuliah dan periode ujian, kelas yang belum tertaut harus kelas Aktif [periode berjalan], selain itu 422, D-48), `POST /exams/{id}/sync-questions` (ganti salinan soal dengan isi paket terbaru; paket sudah dihapus atau kosong → 422), `GET /exams/{id}/participants` (mahasiswa di kelas peserta: id, nama, NRP, kelas; urut kelas lalu NRP), `GET /me/upcoming-exams` (ujian dosen yang belum selesai menurut `ends_at`, dengan mata kuliah, urut waktu mulai), `GET /me/classes/{id}/exams` (ujian dosen untuk kelas miliknya; kelas lain 404) (D-49), `GET /exams/{id}/document?version=questions\|key&format=pdf\|docx` (naskah dibuat saat diminta, `Content-Disposition` UTF-8; konversi gagal → 503). Ujian dosen lain → 404. `courses` (admin, termasuk impor) menerima `study_program`, `department`. **[rencana M9]** ambil ulang, kelas, jadwal, dan hapus ditolak 409 bila sudah ada pengerjaan | dosen |
| exams **[ada, M9]** | `POST /exams/{id}/publish` (`{show_answer_key}`, D-52; jadwal wajib dan belum berakhir, selain itu 422), `POST /exams/{id}/unpublish`, `GET /exams/{id}/participants` (ditambah `attempt_id`, `state`, `started_at`, `submitted_at`, `violation_count`, `score`, `pending_review`), `GET /exams/{id}/attempts/{attempt_id}` (jawaban + salinan soal + kunci + penilaian), `PUT /exams/{id}/attempts/{attempt_id}/answers/{answer_id}` (`{score, feedback}`; semua tipe, umpan balik hanya disimpan untuk esai [D-52]; 0 ≤ score ≤ bobot; pengerjaan belum dikumpulkan → 409; status `reviewed`, metode `manual`). `ExamInput` memuat `show_answer_key` (D-52). Ringkasan ujian memuat `status`, `show_answer_key`, `attempt_count`. Setelah ada pengerjaan: `PUT /exams/{id}`, ambil ulang, batal terbit, hapus → 409 (D-51). **[ada, M10, D-55]** Jawaban esai di tinjauan memuat `ai` (`suggested_score`, `llm_score`, `keyword_score`, `matched_keywords`, `reason`, `error_message`); `POST /exams/{id}/attempts/{attempt_id}/accept-ai` (semua esai `needs_review` yang punya usulan → `reviewed`, `method=ai`, nilai = usulan), `POST /exams/{id}/attempts/{attempt_id}/ai-grading` (esai `failed` dikembalikan ke `needs_review` dan dinilai ulang di latar); keduanya 409 bila belum dikumpulkan. `publish-results` dan `results_published_at` dihapus; rekap CSV dibuat di frontend dari `GET /exams/{id}/participants` | dosen |
| student **[ada, M9]** | `GET /student/classes`, `GET /student/classes/{id}` (kelas yang diikuti; lainnya 404); `GET /student/exams?class_id=` (ujian terbit untuk kelas mahasiswa + status pengerjaan; skor hanya setelah semua jawaban dinilai), `GET /student/exams/{id}`, `POST /student/exams/{id}/start` (→ pengerjaan + soal tanpa kunci + `deadline_at` + `server_time`; di luar jendela atau sudah pernah mulai → 409), `GET /student/exams/{id}/attempt` (lanjutkan; sudah ditutup → 409), `PUT /student/attempts/{id}/answers/{exam_question_id}` (`{selected_position, answer_text}` sesuai tipe, selain itu 422; setelah batas atau dikumpulkan → 409), `POST /student/attempts/{id}/submit`, `POST /student/attempts/{id}/violations` (D-50), `GET /student/exams/{id}/result` (setelah pengerjaan tidak memiliki jawaban `ungraded`/`needs_review`/`failed`, D-55; ujian tanpa esai langsung setelah dikumpulkan; memuat `starts_at`/`ends_at` untuk status ujian; `answers` hanya soal + jawaban mahasiswa tanpa skor/status/umpan balik; sebelumnya 409; `answer_key` [kunci, jawaban alternatif, pembahasan tanpa rubrik, kata kunci, dan usulan AI] hanya terisi bila `show_answer_key`, jadwal berakhir, dan hasil terlihat, D-52). `AttemptOut` memuat `nature` (ruang ujian Terbuka tanpa kunci layar penuh, D-52). Bukan peserta kelas atau ujian draf → 404 | mahasiswa |

Endpoint debug `test-*`, `/test-job`, dan `GET /` dihapus pada M0.

## 4. Authentication dan authorization (D-05)

**Autentikasi.** `POST /auth/login` memverifikasi email+password (argon2) dan mengembalikan `{access_token, token_type, must_change_password, user}`. Token JWT HS256: `sub` (user id), `iat`, `exp` (8 jam). `JWT_SECRET_KEY` wajib. Setiap request terotentikasi memuat user dari DB; user tidak ada atau `is_active = false` → 401.

**Wajib ganti password.** Jika `must_change_password = true`, semua endpoint selain `GET /auth/me` dan `POST /auth/change-password` membalas 403 (`PASSWORD_CHANGE_REQUIRED`). Diterapkan di dependency `get_current_user`/`require_role`, sehingga tidak bisa dilewati lewat klien.

**Otorisasi (tiga lapis):**

1. **Role** — `require_role(...)` per endpoint.
2. **Akses mata kuliah** — `require_course_access(db, user, course_id)` memastikan dosen ada di `user_courses` mata kuliah tersebut (404 bila bukan, agar keberadaan tidak bocor). Endpoint yang menerima `material_id`, `topic_id`, `question_id`, dst. menurunkan `course_id` dari objeknya lalu memanggil fungsi yang sama.
3. **Kepemilikan data** — dosen hanya konten miliknya (`uploaded_by_user_id`, `created_by_user_id`, `requested_by_user_id`; segmen, chunk, dan kandidat mengikuti induknya), 404 bila bukan. Daftar difilter dengan `course_id` **dan** pemilik. Mahasiswa hanya data dirinya.

| Sumber daya | Admin | Dosen | Mahasiswa |
|---|---|---|---|
| Akun, mata kuliah, penugasan, kelas, peserta (kelola) | ✔ | — | — |
| Mata kuliah/kelas sendiri (baca) | — | ✔ (yang ditugaskan) | — |
| Materi, topik, generasi, bank soal | ✘ | ✔ (miliknya sendiri, pada mata kuliah yang ditugaskan) | ✘ |
| Profil sendiri, ganti password | ✔ | ✔ | ✔ |

## 5. Database

PostgreSQL 16 (tanpa pgvector, D-33); 13 tabel; UUID; hard delete; migration Alembic. Seluruh rincian di [`DATABASE_DESIGN.md`](DATABASE_DESIGN.md). Hal yang berdampak ke arsitektur:

- Konfigurasi koneksi dari `Settings.DATABASE_URL`. Session per request via `get_db`; **task latar membuka `SessionLocal()` sendiri**.
- Migration dijalankan otomatis saat container `api` start (`alembic upgrade head`).
- Semua state proses (status materi/generasi) ada di database sehingga dapat dipantau tanpa komponen lain.

## 6. File storage (D-09)

`STORAGE_DIR` (bawaan `<repo>/storage` untuk pengembangan lokal, diabaikan git; container `api` memakai `/data` dari volume `storage_data`, D-35). Tata letak: `materials/{course_id}/{material_id}/original.{ext}`, `elements.json`, dan `preview.pdf` (hanya non-PDF; untuk PDF pratinjau = `original.pdf`, D-36). Nama file pengguna **tidak** dipakai di path (dicatat di `materials.original_filename` saja), sehingga tidak ada path traversal. `storage.py`: `material_dir`, `original_path`, `elements_path`, `preview_path`, `save_file`, `delete_material_dir`. `elements.json` berisi hasil `preprocess` (`format`, `layout`, `n_pages`, `overview`, `low_text_pages`, `elements`, `removed`); bila deskripsi gambar ditambahkan, berkas ditulis ulang dengan elemen bergambar, sehingga `material_segments.start_element_index`/`end_element_index` merujuk ke larik `elements` di berkas ini. Urutan operasi dan konsistensi file ↔ DB: DATABASE_DESIGN §10.1.

## 7. Integrasi LLM (D-10)

`app/llm.py` **[ada, M3]** adalah **satu-satunya** modul yang mengimpor SDK provider (Gemini, `google-genai`). Hanya satu fungsi publik; embedding tidak dipakai (D-33).

```python
def generate_json(prompt: str, schema: type[T], *, parts: list | None = None,
                  temperature: float = 0.0, check: Callable[[T], None] | None = None,
                  grading: bool = False) -> T: ...
```

- **Output terstruktur:** `response_mime_type="application/json"` + `response_schema=schema`, `seed` 42, lalu validasi Pydantic. `check` (opsional) adalah pemeriksaan tambahan pemanggil yang melempar `ValueError` (mis. daftar topik kosong). Gagal parse/validasi/`check` → satu percobaan ulang dengan catatan "Jawaban sebelumnya tidak valid (…). Kembalikan JSON persis sesuai format." di akhir prompt → tetap gagal = `LLMInvalidOutput`.
- **Lampiran:** `parts` berisi teks atau tuple `(bytes, mime_type)` (potongan PDF, gambar PNG/JPEG) yang dikirim sebelum prompt; dipakai deskripsi gambar.
- **Timeout** 90 detik per panggilan (`HttpOptions`). 500/502/503/504 dan galat jaringan (timeout, koneksi putus) memblokir pasangan model × key itu 10 menit lalu langsung pindah ke pasangan berikutnya (D-61, menggantikan retry 30 × n detik pada model yang sama dari D-32).
- **Rantai cadangan (D-61):** pasangan model × key dicoba urut (model 1 key 1, model 1 key 2, model 2 key 1, …), selalu mulai dari yang terbaik. 429 memblokir pasangan itu (per menit: `retryDelay`; harian: sampai tengah malam waktu Pasifik); 403/404 diblokir sampai reset harian. Semua terblokir → tunggu bila ≤ 90 detik, selain itu `LLMUnavailable`. `grading=True` memakai `LLM_GRADING_MODELS`. `last_model()` mengembalikan model yang menjawab panggilan terakhir di thread itu. Galat lain (mis. 400) langsung gagal. Di PoC-2 terjadi 503 berkepanjangan (> 3 menit) dan permintaan yang menggantung tanpa jawaban.
- **Galat:** `LLMError` (dasar; gagal setelah retry), `LLMUnavailable` (`LLM_API_KEY`/`LLM_MODELS` kosong atau kuota semua model habis), `LLMInvalidOutput`.
- **Konkurensi:** setiap panggilan provider dilindungi `threading.Semaphore(MAX_CONCURRENT_AI_TASKS)` (default 2) di dalam `llm.py`.
- **Konfigurasi** dari `Settings`: `LLM_API_KEY`, `LLM_API_KEY_2`, `LLM_MODELS`, `LLM_GRADING_MODELS` (D-61), `MAX_CONCURRENT_AI_TASKS`. Provider dan model dicatat ke `question_generations.llm_provider/llm_model` dan `exam_answers.ai_model`.
- **Pengujian:** tes mengganti `llm.generate_json` dengan pengganti (monkeypatch), atau klien SDK palsu untuk menguji `llm.py` sendiri; tidak ada panggilan jaringan di tes.
- **Prompt:** disimpan sebagai konstanta berbahasa Indonesia di `materials/segment.py` (`seg-v2`, `seg-manual-v2`), `materials/figures.py` (`fig-v4`), dan `generation/prompts.py` (M7). Versi prompt segmentasi dan gambar dicatat di dokumen ini (§8.5), bukan di kode, karena tidak disimpan ke database; versi prompt generasi disimpan ke `question_generations.prompt_version` (M7).

## 8. Pemrosesan dokumen

Dijalankan oleh `materials/pipeline.py` sebagai task latar. Tahap dan status:

```mermaid
stateDiagram-v2
    [*] --> pending
    pending --> extracting
    extracting --> segmenting
    segmenting --> chunking
    chunking --> ready
    extracting --> failed
    segmenting --> failed
    chunking --> failed
    failed --> pending : Proses ulang
    ready --> pending : Proses ulang
```

Urutan fungsi (M3 **[ada]**; `pipeline.py` sejak M5 memanggil urutan yang sama; status `extracting` → `segmenting` → `chunking` di-commit per tahap; topik, segmen, dan chunk disimpan dalam **satu transaksi di akhir tahap `chunking`**, karena penyisipan deskripsi gambar menggeser indeks elemen, sehingga materi gagal tidak meninggalkan segmen setengah jadi; nama topik dicocokkan/dibuat dengan `INSERT … ON CONFLICT DO NOTHING` pada index unik `lower(name)`; posisi chunk dinomori ulang per segmen): `extract.extract(path)` → `extract.preprocess(raw)` → `segment.segment(clean, manual_topics)` → `figures.figure_candidates` + `figures.describe_figures` → `figures.with_figures` + `preprocess` ulang → `segment.align_segments` (batas topik dipindahkan ke elemen versi bergambar) → `chunk.chunk_segments`. Kode modul disalin dari notebook 01 tanpa perubahan logika; keluaran deterministiknya diuji identik dengan keluaran notebook untuk 6 dokumen uji (§8.6).

### 8.1 Ekstraksi (`extract.py`)

Menghasilkan daftar elemen terurut dan menyimpannya sebagai `elements.json`:

```json
[{"i": 0, "type": "title", "text": "1. Pendahuluan", "page": 1},
 {"i": 1, "type": "text",  "text": "Basis data adalah ...", "page": 1}]
```

| Format | Library | Deteksi `title` |
|---|---|---|
| PDF dokumen | `pdfminer.six` (+ `pypdf` untuk memotong halaman) | baris berfont ≥ 1,15 × font isi |
| PDF slide (landscape) | `pdfminer.six` | font terbesar di 25 % bagian atas halaman; bila kosong, baris pendek berfont terbesar di halaman |
| DOCX | python-docx | paragraf bergaya `Heading N` |
| PPTX | python-pptx | judul slide; isi slide sebagai `text`; `page` = nomor slide |
| TXT | bawaan | baris pendek yang bernomor atau seluruhnya kapital |

Bila hasil ekstraksi kosong (mis. PDF pindai) → `failed` dengan pesan "Dokumen tidak berisi teks yang dapat dibaca".

**Tabel PDF** disusun ulang per baris: baris non-judul dikelompokkan menurut posisi vertikal, potongan yang berdekatan digabung menjadi satu sel, dan rangkaian baris bersel banyak dengan sel pendek ditulis sebagai `a | b | c` (sama seperti tabel DOCX/PPTX).

**Pre-processing** (hasilnya `elements` yang bersih; yang dibuang dicatat beserta alasannya): normalisasi karakter → buang baris yang hanya berisi link atau email → buang elemen tanpa huruf/angka dan nomor halaman → buang header/footer (teks berulang di margin) → buang sampul → kecualikan latihan, jawaban, referensi, penutup, dan ringkasan/kesimpulan (dari judulnya sampai judul berikutnya; judul yang terbelah dua baris dianggap satu) → ambil daftar topik dari halaman overview → gabungkan teks berurutan pada halaman yang sama.

Gambar yang digambar dengan shape, SmartArt, dan chart bawaan PPTX/DOCX bukan berkas gambar dan tidak terbaca; ini keterbatasan yang diketahui (D-29).

### 8.2 Segmentasi topik (`segment.py`)

Tiga mode dicoba berurutan; masing-masing menghasilkan daftar `(nama topik, start_index, end_index)`. Ketiganya fungsi biasa.

1. **`numbering`** — elemen `title` dicek terhadap pola penomoran (`1.`, `1.1`, `BAB 1`, `I.`). Dipakai bila pola konsisten: minimal 3 title cocok dan ≥ 60 % title cocok (ambang disetel di PoC-1, notebook 01). Batas topik = title pada tingkat penomoran terdangkal yang menghasilkan ≥ 2 segmen; tingkat lebih dalam tetap di dalam segmen. Tanpa LLM untuk penentuan batas.
2. **`overview`** — bila ada bagian daftar topik pada elemen awal (5 halaman pertama; judul atau baris pertama blok teks, mis. "Daftar Isi", "Outline", "Contents", "Pokok Bahasan", "Agenda"): daftar nama topik diekstrak, lalu LLM diminta menetapkan rentang elemen untuk tiap topik. Daftar hanya acuan nama dan cakupan: urutan topik mengikuti urutan materi, butir tanpa isi (mis. "Praktikum") dilewati, setiap butir yang ada isinya menjadi satu topik, dan butir yang berupa bagian besar boleh dipecah menjadi beberapa konsep.
3. **`full_llm`** — LLM menerima ringkasan seluruh elemen (title penuh, teks dipotong 160 karakter) dan menetapkan nama topik beserta rentang elemen. Hasilnya paling peka terhadap perubahan masukan, sehingga diperlakukan sebagai usulan yang dapat diedit dosen di halaman Topics (gabung, pindah segmen, ubah nama).

Mode `overview` dan `full_llm` memanggil `llm.generate_json` dengan skema `[{topic, description, start, end}]`. Aturan prompt (`seg-v2`): satu topik adalah satu konsep utama beserta penjelasan lanjutannya (cara kerja, langkah, rumus, contoh, kelebihan dan kekurangan); ilustrasi dan contoh tidak menjadi topik sendiri; topik baru hanya saat materi pindah ke konsep utama lain yang setara; slide pembatas dan penutup ikut topik di dekatnya.

**Mode `manual` (D-30).** Bila dosen memilih Manual saat unggah, ketiga mode di atas dilewati. Daftar nama topik dari dosen (`materials.manual_topics`) diperlakukan seperti daftar `overview`: LLM menetapkan rentang elemen untuk setiap nama. Bedanya, daftar bersifat tetap: satu nama = satu topik, tidak dipecah atau ditambah; nama yang tidak ditemukan di materi dilewati. Pre-processing, validasi rentang, dan langkah sesudahnya sama dengan mode otomatis. Berlaku untuk semua format. Prompt `seg-manual-v2` (D-37; menggantikan `seg-manual-v1` dari M3) memakai pengantar, aturan rentang, dan aturan pembagian topik yang sama dengan `seg-v2`, ditambah aturan daftar tetap, "name: tulis persis seperti di daftar", serta pemeriksaan per nama: `found` (dibahas atau tidak; nama acak atau yang tidak dibahas → `false`) dan `evidence` (kutipan 2–15 kata dari rentangnya). Nama dibuang bila `found = false` atau < 80 % kata kutipan ada di teks rentangnya; nama dari LLM dicocokkan kembali ke daftar dosen (tanpa membedakan huruf besar/kecil), nama di luar daftar dibuang, dan rentang yang dibuang digabung ke topik di dekatnya oleh validasi rentang. Hasil segmentasi memuat `skipped` (nama yang dilewati) yang disimpan pipeline sebagai `materials.warning`; bila semua nama dilewati, materi `failed`.

Segmentasi hanya memakai teks. **Deskripsi gambar** (D-32, prompt `fig-v4`) dibuat sesudah segmentasi, pada tahap `chunking`, lalu disisipkan pada halaman terkait sebagai elemen `[Deskripsi gambar] …`; deskripsi tidak mengubah batas topik. Sumbernya: potongan halaman PDF (`pypdf`) serta berkas gambar asli PPTX/DOCX beserta teks sekitarnya; TXT dan dokumen tanpa gambar dilewati. Biaya sekitar 1–3 panggilan LLM per materi. Kegagalan deskripsi tidak membatalkan materi: chunk dibuat dari teks saja dan peringatan disimpan di `materials.warning` untuk ditampilkan ke dosen (D-34).

Validasi hasil: rentang berurutan, tidak tumpang tindih, dalam batas; celah digabung ke segmen sebelumnya. Dokumen yang terlalu panjang untuk satu panggilan dibagi menjadi jendela elemen dan hasilnya digabung. Jika tetap tidak valid setelah satu percobaan ulang → `failed`.

Nama topik berbahasa Indonesia (istilah teknis dipertahankan) walaupun materinya berbahasa lain; teks elemen dan chunk tetap dalam bahasa asli. Sampul, latihan, daftar referensi, penutup, dan ringkasan/kesimpulan tidak dijadikan topik (D-27).

Hasil disimpan: nama topik dicocokkan (case-insensitive) dengan `topics` milik dosen pengunggah pada mata kuliah itu; jika belum ada, dibuat. Satu baris `material_segments` per rentang. `materials.segmentation_mode` dicatat.

### 8.3 Chunking (`chunk.py`)

Per segmen: paragraf (`text`) digabung sampai ± 350 token (estimasi karakter / 4), **tanpa melintasi batas segmen**. Overlap berupa kalimat utuh terakhir dari chunk sebelumnya (maksimal 50 token), sehingga chunk tidak dimulai di tengah kalimat. Elemen yang terlalu panjang dipecah per kalimat atau baris (baris tabel tidak digabung). Deskripsi gambar tidak dipecah dan tidak menjadi overlap, kecuali lebih panjang dari ukuran chunk. `page_number` diambil dari elemen pertama chunk. Chunk disimpan permanen; **tidak** diproses ulang saat generasi soal (perbaikan terhadap penelitian Khanza). Ukuran 350 token ditetapkan di PoC-2 (D-32; menutup A-13).

### 8.4 Tanpa embedding (D-33)

Chunk tidak di-embed. Retrieval memakai topik hasil segmentasi saja (§9.1).

### 8.5 Parameter hasil PoC (D-29, D-32)

Konstanta di modul, bukan variabel environment:

| Modul | Parameter | Nilai |
|---|---|---|
| `extract.py` | judul PDF dokumen: font ≥ × font isi (`TITLE_FONT_RATIO`); panjang maks. judul | 1,15; 150 karakter |
| | judul PDF slide: pita atas (`SLIDE_TITLE_TOP_BAND`); panjang maks. | 25 % tinggi halaman; 80 karakter |
| | tabel PDF: baris min.; jarak antar-sel; rata-rata kata per sel maks. | 2; 0,05 lebar; 6 |
| | kandidat gambar: luas gambar min.; jumlah kurva min. | 5 % halaman; 8 |
| | header/footer: pita margin; muncul di ≥ halaman | 10 %; maks(3, 50 % halaman) |
| | sampul (halaman 1) bila teks < ; halaman bertext sedikit bila < ; gabung teks bila < | 300; 40; 800 karakter |
| | pencarian overview | 5 halaman pertama |
| `segment.py` | `numbering` dipakai bila judul bernomor ≥ … dan rasio ≥ … | 3; 0,6 |
| | ringkasan elemen untuk LLM; ukuran jendela | teks 160 karakter; 300 elemen |
| | urutan mode otomatis; prompt | `numbering` → `overview` → `full_llm`; `seg-v2`, manual `seg-manual-v2`; temperature 0, seed 42 |
| | bukti nama topik manual: kata kutipan min.; cakupan kata min. (D-37) | 2; 0,8 |
| `figures.py` | prompt; halaman per panggilan; konteks teks per gambar (PPTX/DOCX) | `fig-v4`; 5; 1500 karakter |
| `chunk.py` | ukuran chunk; overlap; estimasi token | 350 token; ≤ 50 token kalimat utuh; karakter / 4 |
| `llm.py` | timeout; retry; jeda | 90 detik; 5 kali; 30 × n detik |

### 8.6 CLI dan uji kesetaraan (M3)

`python -m app.materials.cli <file> --out <folder> [--manual "Topik A;Topik B"] [--no-figures]` (dari `server/`, dengan `LLM_API_KEY`/`LLM_MODEL` di environment atau `.env`) menjalankan urutan di atas tanpa database dan menulis `elements.json` (elemen bersih + yang dibuang), `segments.json` (mode, catatan fallback, segmen, info gambar, peringatan), dan `chunks.json`. Dipakai untuk menguji modul pada dokumen nyata; bukan bagian dari API.

Uji kesetaraan M3 terhadap `notebooks/outputs/segmentation/` (6 dokumen: 5 PDF, 1 PPTX): ekstraksi, pre-processing, struktur, segmen `numbering`, prompt `seg-v2`/`fig-v4`, kandidat gambar, penyisipan deskripsi, penyelarasan segmen, dan chunk 350 **identik**; jalur lengkap dengan jawaban LLM yang diputar ulang dari cache notebook juga identik. Run nyata dengan Gemini menghasilkan mode, jumlah topik, nama, dan batas topik yang sama dengan notebook; jumlah chunk dapat berbeda sedikit karena deskripsi gambar tidak deterministik.

## 9. RAG Pipeline

```mermaid
flowchart LR
    U["Unggah materi"] --> E["Ekstraksi"] --> S["Segmentasi topik"] --> C["Chunking"] --> D[("material_chunks<br/>+ topik")]
    D --> R["Retrieval<br/>(per topik)"] --> P["Prompt"] --> L["LLM"] --> Q["Kandidat soal"] --> H["Review dosen"] --> B[("Bank soal")]
```

Indeks (kiri) berjalan **sekali saat unggah**; generasi (kanan) memakai hasilnya berulang kali.

### 9.1 Retrieval (`generation/retrieval.py`)

Masukan: satu `material_id`, `topic_ids` opsional, dan `question_count` (D-57). Satu panggilan LLM menghasilkan **5 soal** dari **`k` = 5 chunk** (D-32; sekitar 2.400 token prompt). Satu mode, **`topic`** (D-33; di PoC-2 mode vektor `topic_vector` tidak berbeda terukur sehingga tidak dibuat): chunk dari segmen materi terpilih, dibatasi pada topik efektif (`coalesce(merged_into_topic_id, id)`, D-40) yang dipilih bila ada, chunk yang sudah dipakai batch ini paling belakang, lalu `last_sampled_at ASC NULLS FIRST, random()` (D-60: chunk yang paling lama tidak masuk prompt didahulukan, dicatat saat dipilih sehingga tetap berlaku walaupun generasinya dihapus), `LIMIT k`. Prompt memuat **PEMBAGIAN KONTEKS**: tiap soal dalam batch diarahkan ke nomor konteks berbeda (urutan acak) dan diminta mengambil fakta yang khas dari konteks itu; konteks berisi rumus atau contoh hitungan diutamakan menjadi soal hitungan dengan angka baru, dan kandidat yang semua angkanya (≥ 2) disalin dari chunk sumber dibuang (D-60). Topik kandidat = topik efektif chunk sumbernya.

Hasil dicatat ke `question_generations.context` (`chunk_id`, `position` di prompt, `batch`). Permintaan lebih dari 5 soal dibagi per 5 soal (D-32: 10 soal per panggilan menggandakan pelanggaran kaidah dan menurunkan validitas); tiap panggilan LLM memakai set chunk sendiri agar soal beragam: chunk yang sudah dipakai batch sebelumnya diletakkan paling belakang (D-43). Kandidat disimpan dan di-commit per batch sehingga muncul bertahap di layar review. Kandidat yang dibuang validasi diganti: task meminta lagi sebanyak kekurangannya sampai jumlah sesuai permintaan, paling banyak 3 putaran tambahan (D-59). Untuk isian singkat, `rules.apply_unit` menambahkan petunjuk satuan dari field `unit` sebelum validasi dan kandidat yang kuncinya rumus atau simbol (di luar keyboard, `^`, sin/cos/akar/theta/derajat, dan sejenisnya) dibuang; kandidat isian singkat/pilihan ganda yang kuncinya sama dengan kandidat lain di generasi itu dibuang kecuali kunci angka (D-58).

### 9.2 Prompt dan keluaran

Prompt `gen-C-v9` (D-62) = `gen-C-v8` dengan esai selalu konsep tanpa rumus/simbol; `gen-C-v8` = `gen-C-v7` dengan jenis soal hitungan/konsep seimbang per soal di PEMBAGIAN KONTEKS; `gen-C-v7` (D-58) = `gen-C-v6` ditambah persamaan ditulis langsung di soal, kata tanya sesuai jenis jawaban, dan aturan satuan jawaban angka; `gen-C-v6` (D-57) = `gen-C-v5` ditambah aturan bahasa sederhana, isian singkat berjawaban pasti dengan alternatif opsional, pemilihan konteks acak, dan notasi rumus `^`/`_`; `gen-C-v5` (D-55) = `gen-C-v4` (D-44) ditambah jawaban alternatif isian singkat dan kata kunci esai; `gen-C-v4` = `gen-C-v3` (D-32; teks lengkap di sel prompt `notebooks/03_final_generation.ipynb`; `v1` di notebook 02) ditambah daftar soal yang sudah ada. Isinya: peran, kaidah penulisan soal Puspendik per tipe (aspek materi, konstruksi, bahasa; `docs/QUESTION_CRITERIA.md`), larangan memakai pengetahuan di luar konteks, soal hitungan memakai angka baru (bukan angka contoh dari materi) dengan langkah hitung lengkap di pembahasan, definisi tingkat kesulitan, level Bloom, satu contoh soal per tipe, jumlah, daftar **soal yang sudah ada** (≤ 40: batch sebelumnya, bank soal, dan kandidat generasi lain pada topik terpilih atau semua topik materi; jangan menanyakan hal yang sama), dan konteks chunk bernomor. Model dipanggil dengan keluaran terstruktur (skema Pydantic) dan temperature 0,7 (D-57; sebelumnya 0,2). Setiap soal wajib menyertakan `source_chunk` (nomor chunk) dan `source_quote` (kutipan persis pendukung kunci). Skema keluaran per tipe:

| Tipe | Keluaran |
|---|---|
| `multiple_choice` | teks soal, 4 opsi (tepat satu benar), pembahasan |
| `true_false` | pernyataan, kunci `true`/`false`, pembahasan |
| `short_answer` | pertanyaan, jawaban **singkat** (kata/frasa/angka/simbol, ≤ 3 kata; spasi di sekitar operator kode diabaikan sehingga `x = x + 2` dihitung satu ungkapan), `accepted_answers` (sinonim, padanan bahasa, penulisan lain; kepanjangan singkatan atau sebaliknya **wajib** walaupun > 3 kata; batas kata hanya untuk kunci), pembahasan |
| `essay` | pertanyaan, jawaban model, rubrik, `keywords` (3–8 kata kunci, masing-masing dengan sinonim) |

Jawaban alternatif dan kata kunci dibersihkan di `run.py` (kosong, kembar, dan alternatif yang sama dengan kunci dibuang; batas jumlah bank soal), disimpan di kandidat, dapat diubah di form ubah kandidat, dan ikut disalin saat diterima. Peringatan "Jawaban tertulis di soal" juga memeriksa jawaban alternatif.

Setiap kandidat divalidasi (aturan per tipe di DATABASE_DESIGN §5.12) sebelum disimpan; kandidat tidak valid dibuang dan dicatat di `error_message`. Soal ditampilkan tanpa gambar, sehingga kandidat yang merujuk gambar, ilustrasi, diagram, grafik, bagan, tabel, slide, atau visualisasi (mis. "perhatikan gambar", "berdasarkan ilustrasi", "di dalam tabel", "yang didemonstrasikan") juga **ditolak**. Grafik sebagai konsep tetap boleh (mis. "kemiringan grafik posisi terhadap waktu", "luas di bawah grafik v-t"); kata "grafik" hanya ditolak bila menunjuk grafik tertentu ("perhatikan grafik", "berdasarkan grafik vy-t", "grafik berikut/tersebut"); prompt melarangnya secara eksplisit dan isi deskripsi gambar tetap boleh dipakai sebagai fakta (D-32). Kandidat yang teks soalnya mirip ≥ 85 % dengan soal yang sudah ada atau kandidat lain dalam generasi itu juga **dibuang** ("mirip soal yang sudah ada", D-44). Soal **wajib berbahasa Indonesia**: kandidat yang memuat ≥ 3 kata fungsi bahasa Inggris (`the`, `is`, `what`, …) tanpa satu pun kata fungsi bahasa Indonesia juga ditolak. Hasil di bawah jumlah yang diminta tetap `completed` dengan catatan.

Pemeriksaan tambahan berupa **peringatan** (kandidat tetap disimpan, peringatan dihitung ulang setiap `GET /generations/{id}` sehingga mengikuti hasil edit, D-43; ditampilkan di layar review; D-32). Kode: `generation/rules.py`:
- kunci PG adalah satu-satunya pilihan terpanjang (> 1,3 × median panjang pilihan);
- pilihan angka tidak terurut; pilihan "semua benar/salah";
- soal merujuk "menurut materi" atau "pada slide";
- kata mutlak pada BS; jawaban JS tertulis di soal;
- dua kandidat dalam satu generasi mirip ≥ 85 % (`difflib.SequenceMatcher` pada teks soal + kunci), misalnya setelah diedit;
- `source_quote` tidak ditemukan di konteks (kecocokan < 80 %; dicocokkan dengan chunk `context` yang masih ada). Kutipan yang menggabungkan beberapa bagian materi (dipisah baris baru, ` | `, atau `...`) dinilai per bagian terhadap seluruh konteks, dan skor tertinggi dari cara per chunk dan cara per bagian yang dipakai.

### 9.3 Review dan penerimaan

Dosen mengedit, menolak, atau menerima kandidat. Layar review menampilkan `source_quote` dan chunk sumbernya agar dosen dapat memeriksa kunci terhadap materi. Penerimaan satu transaksi: salin ke `questions` (+ `question_options`; `source=ai`, tipe/kesulitan/Bloom dari generasi, `topic_id` topik generasi, `material_id` materi chunk sumber), tautkan `question_id`, tambah `used_count` dan set `last_used_at` pada chunk sumber soal (D-43; DATABASE_DESIGN §12.3). Edit kandidat memakai validasi bank soal yang sama dan menandai `is_edited` bila isi berubah. **Terima semua** dan **Tolak semua** memproses semua kandidat yang belum direview. AI tidak pernah menulis langsung ke bank soal.

### 9.4 Naskah **[ada, M8]** dan penilaian jawaban **[ada, M9–M10]**

**Naskah (`exams/document.py`, M8).** DOCX A4 (margin 2 cm, Arial) disusun dengan `python-docx`: kop rata tengah berisi jenis ujian + "Semester Ganjil/Genap Tahun Akademik ‹tahun›/‹tahun+1›" dari label periode aplikasi (UTS/UAS: "Ujian Tengah/Akhir Semester ‹term›"; Kuis/Lainnya: "‹nama› Semester ‹term›", nama Lainnya = judul paket), program studi dan departemen dari mata kuliah (baris dilewati bila kosong), nama dan alamat kampus tetap (konstanta di kode, A-18), garis bawah; bila `app/exams/assets/logo.png` ada, kop menjadi tabel tanpa garis dengan logo di kiri. Lalu tabel info (Mata Kuliah, Dosen, Kelas, Sifat, Durasi + jam WIB, Hari/tanggal), "Awali dengan membaca doa", Catatan, soal bernomor dengan bobot persen (PG dengan opsi A–D…, BS dengan "Benar / Salah"), penutup. Versi kunci menambahkan "KUNCI JAWABAN" dan baris miring kunci, jawaban alternatif, jawaban model, rubrik, kata kunci (beserta sinonim), pembahasan. Nama berkas "‹UTS/UAS/Kuis atau judul› - ‹mata kuliah›[ - Kunci Jawaban].‹ext›". PDF dibuat dengan mengonversi DOCX memakai LibreOffice di image `api`, sama dengan pratinjau materi (D-36). Berkas dibuat saat diminta dan tidak disimpan.

**Penilaian** bukan RAG: masukannya salinan soal (teks, kunci, alternatif, rubrik) dan jawaban mahasiswa.

1. **PG/BS** dicocokkan dengan kunci saat dikumpulkan (`method=key`).
2. **Isian singkat** (`exams/grading.py` + `exams/typos.py`, tanpa LLM): normalisasi (NFKC, huruf kecil, spasi dirapikan, tanda baca di tepi dibuang) → sama dengan kunci (`exact`) atau salah satu `accepted_answers` (`alternative`) → poin penuh. Selain itu dihitung jumlah salah ketik terkecil terhadap kunci dan semua alternatif (jarak Damerau–Levenshtein OSA: sisip, hapus, ganti, tukar dua huruf bersebelahan = 1), diambil yang terkecil antara urutan kata asli dan kata yang diurutkan + 1 (susunan kata berbeda = 1 kesalahan, D-56). Toleransi per target = `min(3, (jumlah huruf tanpa spasi − 1) // 4)`, jadi target ≤ 4 huruf dan target yang memuat angka harus persis. Dalam toleransi → `approximate`, poin × (1 − 0,25 × salah ketik); di luar → 0 (`exact`). Semua `auto_graded` (D-55). Dosen dapat mengubah nilai (D-52) dan menambah alternatif di bank soal.
3. **Esai** (`exams/essay.py`, M10, satu-satunya yang memakai LLM, D-55, mengikuti PA Salsabilla): pra-proses huruf kecil + tanda baca dibuang; skor kata kunci = kata kunci yang muncul (kata kunci atau sinonimnya sebagai kata/frasa utuh, toleran salah ketik dengan aturan isian singkat per jendela kata, `typos.contains`, D-56) ÷ jumlah × 5, NULL bila soal tanpa kata kunci. LLM selalu dipanggil walaupun tidak ada kata kunci yang muncul (D-56): `llm.generate_json(prompt, EssayGrade, temperature=0, check=0..5)` dengan prompt `grade-essay-v1` (skala 0–5 berdeskripsi, contoh few-shot KDD PA Salsabilla, soal, jawaban model, pedoman penskoran, kata kunci ditemukan/tidak dengan catatan bahwa pencocokan harfiah dan konsep berkata lain tetap dinilai dari maknanya, jawaban mahasiswa sebagai data) → `{score, reason}`. Jawaban kosong → `ai_score` 0 tanpa LLM. **Usulan poin** = (0,3 · kata kunci + 0,7 · LLM, atau LLM saja bila tanpa kata kunci) ÷ 5 × bobot, dihitung saat dibaca; `score` tetap NULL sampai dosen menilai.
4. Penilaian esai berjalan sebagai task latar per pengerjaan (`essay.grade_attempt`) setelah dikumpulkan atau difinalisasi saat dibaca (`grading.settle` menjadwalkan lewat `BackgroundTasks` endpoint yang membacanya), dengan pola §10: fungsi `def`, session sendiri, semaphore di `llm.py`, commit per jawaban, `LLMError`/galat lain → `failed` + `error_message`. Hasil ditulis dengan `UPDATE` bersyarat (`status = needs_review` dan `ai_score IS NULL`) sehingga nilai dosen tidak ditimpa. Saat startup, setelah pengerjaan lewat batas ditutup, esai `needs_review` tanpa `ai_score` ditandai `failed` ("terhenti karena server restart") agar dosen dapat menekan **Nilai ulang dengan AI**.
5. Nilai AI adalah usulan: dosen menyimpan nilai lewat form (terisi usulan, `method=manual`) atau **Terima semua usulan AI** (`method=ai`). Hasil mahasiswa terlihat otomatis begitu pengerjaannya tidak memiliki jawaban `ungraded`/`needs_review`/`failed` (tanpa langkah terbit nilai, D-55).

## 10. Background Processing (D-06)

```mermaid
sequenceDiagram
    participant C as Client
    participant A as API (request)
    participant T as Task latar (threadpool)
    participant D as PostgreSQL
    C->>A: POST /courses/{id}/materials
    A->>D: INSERT materials (pending)
    A-->>C: 202 {id}
    A->>T: add_task(process_material, id)
    T->>D: status = extracting / segmenting / ...
    loop polling 2-3 detik
        C->>A: GET /materials/{id}
        A-->>C: status
    end
    T->>D: status = ready atau failed (+ error_message)
```

**Aturan implementasi**

1. Fungsi task berupa `def` biasa (dijalankan di threadpool; tidak memblokir event loop).
2. Task membuka `SessionLocal()` sendiri dan menutupnya di `finally`.
3. Commit di setiap tahap agar status terlihat dan kemajuan parsial aman.
4. Seluruh isi task dibungkus `try/except` → `status='failed'` + `error_message` + log.
5. Pemanggilan LLM dibatasi `Semaphore(MAX_CONCURRENT_AI_TASKS)`.
6. **Startup:** semua `materials.status IN (extracting, segmenting, chunking)` dan `question_generations.status IN (pending, processing)` dipindah ke `failed` ("Terhenti karena server restart"). `pending` yang tertinggal juga ditandai `failed` agar dosen menekan "Proses ulang" (lebih jelas daripada otomatis diulang). Begitu pula jawaban esai `needs_review` tanpa `ai_score` pada pengerjaan yang sudah dikumpulkan (M10, dosen menekan "Nilai ulang dengan AI").
7. Satu proses uvicorn; **jangan** `--workers N` (A-11).

**Batasan dan konsekuensi**

| Situasi | Perilaku |
|---|---|
| Server restart saat memproses | Tugas hilang; ditandai `failed`; dosen memproses ulang manual |
| Banyak upload bersamaan | Antre di Semaphore; sisanya menunggu; tidak ada prioritas |
| Error di tengah pipeline | `failed` + pesan; bisa diproses ulang (hapus segmen → `pending`) |
| Rate limit provider | Retry + backoff; bila habis → `failed` |
| Kebutuhan retry otomatis lintas restart, banyak pengguna, atau job > 10 menit rutin | Naik ke poller DB dalam proses (`FOR UPDATE SKIP LOCKED`); skema tidak berubah |

## 11. Docker deployment (D-20)

| Service | Image | Isi | Volume | Port (demo) |
|---|---|---|---|---|
| `postgres` | `postgres:16` | database | `postgres_data` | `127.0.0.1:5432` (hanya mesin lokal, untuk API/pytest di luar Docker) |
| `api` | build `server/` (+ LibreOffice Writer/Impress dan font untuk pratinjau, D-36) | FastAPI; start: `alembic upgrade head && uvicorn app.main:app` | `storage_data` → `/data` | 8000 |
| `client` | build `client/` (multi-stage: Node build → nginx) | file statis | — | 3000 → 80 |

Development: `docker compose up postgres` saja; API dengan `uvicorn --reload`, klien dengan `pnpm dev`.

Variabel environment (satu `.env`, semuanya terdokumentasi di `.env.example`):

| Variabel | Fungsi |
|---|---|
| `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB` | kredensial database |
| `DATABASE_URL` | dibentuk dari variabel di atas |
| `JWT_SECRET_KEY` | **wajib**, minimal 32 karakter; aplikasi gagal start bila kosong/terlalu pendek. Buat dengan `python -c "import secrets; print(secrets.token_urlsafe(48))"` |
| `JWT_EXPIRE_MINUTES` | default 480 |
| `CORS_ORIGINS` | origin klien |
| `STORAGE_DIR`, `MAX_UPLOAD_MB` | storage (lihat §6) dan batas unggah (default 20) [ada, M4] |
| `LLM_API_KEY`, `LLM_API_KEY_2`, `LLM_MODELS`, `LLM_GRADING_MODELS` | integrasi LLM (dibaca `Settings` sejak M3; diteruskan ke service `api` mulai M5, D-35); key kedua dan rantai model D-61 |
| `MAX_CONCURRENT_AI_TASKS` | default 2 |
| `VITE_API_BASE_URL` | build-time klien |

Tidak ada variabel `REDIS_*`.

## 12. Keamanan, logging, pengujian

- **Keamanan:** password argon2; CORS dari environment; validasi ekstensi, ukuran, dan keterbacaan file saat upload; nama file pengguna tidak masuk path; role dan akses mata kuliah diperiksa di server; frontend tidak memakai `dangerouslySetInnerHTML`; teks materi dan hasil LLM diperlakukan sebagai data tidak tepercaya (ditampilkan sebagai teks). Tidak ada pembatasan laju login pada MVP (risiko diterima).
- **Logging:** logger standar Python ke stdout; log awal/akhir tiap tahap pipeline dengan `material_id`/`generation_id` dan durasi.
- **Pengujian (D-21):** `pytest` + `TestClient`; LLM di-mock; prioritas auth/RBAC, akses mata kuliah, segmentasi tiga mode, retrieval, parser keluaran LLM, transaksi terima-kandidat. Database tes = nama database utama + `_test` di server Postgres yang sama; dibuat otomatis, skemanya dibangun ulang dengan `alembic upgrade head` tiap sesi (migration ikut teruji), dan tiap tes di-rollback. Dependency tes di `server/requirements-dev.txt`; jalankan `pytest` dari `server/`.
