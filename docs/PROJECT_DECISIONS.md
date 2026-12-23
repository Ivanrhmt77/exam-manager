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
| D-08 | Vector retrieval: pgvector di PostgreSQL (bukan Qdrant). **Digantikan oleh D-33** |
| D-09 | Penyimpanan file: disk lokal + Docker volume (bukan MinIO/S3) |
| D-10 | LLM: satu provider, SDK langsung, satu file `llm.py` (tanpa LangChain) |
| D-11 | Pemrosesan dokumen: python-docx, python-pptx, dan library PDF (PyMuPDF digantikan `pdfminer.six` + `pypdf` oleh D-29; tanpa `unstructured`) |
| D-12 | Primary key UUID; enum sebagai VARCHAR |
| D-13 | Model akademik: `user_courses`; konten pribadi per dosen |
| D-14 | Hasil AI masuk tabel staging; jejak RAG disimpan sebagai JSONB |
| D-15 | Retrieval: dua mode (`topic`, `topic_vector`) untuk eksperimen. **Digantikan oleh D-33** |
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
| D-30 | Dosen memilih segmentasi otomatis atau manual (dosen mengisi daftar nama topik; LLM memetakan seperti `overview`) saat unggah materi; "Atur ulang topik" memproses ulang materi dengan daftar baru (segmentasi + chunking ulang) |
| D-31 | Hapus materi / atur ulang topik tidak menghapus soal; nama materi/topik disalin ke soal dan diberi tanda; dosen dapat mengganti materi/topik soal |
| D-32 | Hasil PoC-2: chunk 350 token, deskripsi gambar dipakai, retrieval bawaan `topic`, prompt `gen-C-v3` (soal tanpa rujukan gambar/tabel, soal hitungan memakai angka baru), 5 soal per panggilan (`k` = 5), `source_quote`, timeout/retry, peringatan validasi |
| D-33 | Tanpa embedding dan vektor: retrieval hanya mode `topic`; pgvector, `embed()`, `topic_vector`, dan M8 dihapus; kode hanya berisi yang dipakai |
| D-34 | Kolom `material_segments.heading` dihapus; peringatan pemrosesan materi disimpan di `materials.warning` dan ditampilkan ke dosen |
| D-35 | Kolom, nilai enum, dan variabel konfigurasi dibuat di milestone yang memakainya; `materials` di M4 tanpa kolom segmentasi/peringatan |
| D-36 | Detail materi menampilkan pratinjau file asli per halaman dan tombol unduh; DOCX/PPTX/TXT dikonversi ke PDF dengan LibreOffice di container `api` |
| D-37 | Mode manual memeriksa relevansi setiap nama topik (`found` + kutipan bukti, prompt `seg-manual-v2`); nama tanpa bukti dilewati dan dilaporkan sebagai peringatan materi. Segmen dipindahkan lewat tombol Pindahkan (modal), bukan dropdown. Diubah oleh D-38 |
| D-38 | Segmen dan topik disatukan di UI: hanya istilah "Topik"; `material_segments.topic_id` NOT NULL ON DELETE CASCADE (hapus topik ikut menghapus bagian materi dan chunk-nya, tanpa "Belum terklasifikasi"); hapus topik massal dan hapus topik tanpa materi. Diubah oleh D-39 |
| D-39 | Topik hanya lahir dari materi (tanpa Tambah topik); aksi topik sama di halaman Topik dan detail materi (Ubah, Gabungkan dengan pilihan nama, Pisahkan); Ganti topik per bagian dihapus; mode Pilih untuk hapus massal; isi chunk dapat dilihat di halaman Topik. Diubah oleh D-40 |
| D-40 | Gabung topik mencatat riwayat: topik asal disembunyikan (`topics.merged_into_topic_id`), bukan dihapus; Pisahkan mengembalikan topik yang pernah digabung (menggantikan pisah per materi) |
| D-41 | Hapus materi massal lewat mode Pilih di halaman Materi; pesan sukses pemrosesan hanya tampil sekali setelah pemrosesan yang diamati di halaman selesai |
| D-42 | Periode akademik berjalan otomatis menurut tanggal mulai bawaan; admin dapat menjadwalkan tanggal mulai lain per periode; periode tampil di topbar semua role; status kelas dihitung dari periode, kolom `classes.status` dihapus; halaman Ringkasan mata kuliah dan jumlah kelas aktif di kartu mata kuliah |
| D-43 | Implementasi M7: prompt `gen-C-v3` tanpa kalibrasi baru; batch 5 soal dengan set chunk sendiri; kandidat disimpan per batch; peringatan dihitung saat dibaca; `used_count` hanya pada chunk sumber soal yang diterima; edit kandidat `PUT`; Terima semua |
| D-44 | Variasi soal: prompt `gen-C-v4` memuat daftar soal yang sudah ada (bank soal, kandidat generasi lain, batch sebelumnya) dan kandidat yang mirip ≥ 85 % dibuang; instruksi tambahan dihapus dari form (generasi berbasis pilihan); Tolak semua |
| D-45 | Satu generasi = satu topik, tanpa pilihan materi (**diganti D-57**: satu materi + topik opsional), jumlah 1–10 soal; riwayat generasi dapat dihapus (kandidat ikut terhapus, soal yang sudah diterima tetap di bank soal); tombol kembali ke atas di layar review |
| D-46 | Perluasan scope **Tahap Ujian**: paket ujian disusun manual atau otomatis (distribusi topik, tipe, kesulitan; urutan acak/per kelompok) dari bank soal dengan salinan isi soal dan bobot per soal; unduh naskah PDF/DOCX dengan template institusi; ujian online mahasiswa; PG/BS dengan kunci, isian singkat dengan jawaban alternatif (tanpa LLM), esai LLM skor 0–5 mengikuti PA Salsabilla (PoC-3 dibatalkan, D-55); milestone berurutan M8–M10, evaluasi menjadi M11 (sebagian menggantikan D-16) |
| D-47 | **Paket Soal** dipisah dari **Ujian**: paket soal (judul, deskripsi, daftar soal + bobot + urutan, distribusi susun otomatis) merujuk soal bank secara langsung dan dapat dipakai berulang; ujian (jenis, periode, sifat, jadwal, durasi, catatan, kelas peserta) dibuat dari satu paket dengan menyalin soalnya, dapat mengambil ulang dari paket, dan menjadi sumber naskah dan ujian online |
| D-48 | Kelas peserta wajib dipilih langsung di form ujian (hanya kelas Aktif) dan disimpan bersama info ujian; periode ujian mengikuti kelas terpilih (tanpa isian Periode); kelas Mendatang/Selesai ditolak; detail ujian menampilkan daftar peserta |
| D-49 | Status ujian (Draf, Terjadwal, Berlangsung, Selesai) dihitung dari status terbit dan jadwal; Berlangsung hanya untuk ujian terbit; tanpa kolom baru; tampil di Ujian, detail kelas dosen, dan dashboard dosen |
| D-50 | Penjagaan ruang ujian: wajib layar penuh, soal disembunyikan saat keluar layar penuh/pindah tab/jendela tidak fokus dan kejadiannya dicatat (`exam_attempts.violation_count`) untuk dosen; salin/tempel/klik kanan diblokir; clipboard dikosongkan saat PrintScreen. Screenshot tidak dapat dicegah sepenuhnya dari browser. Menggantikan bagian "tanpa pengawasan" pada A-19 |
| D-51 | M9: ujian online diterbitkan dosen; mahasiswa membuka ujian dari menu Kelas Saya dan Ujian; pengerjaan sekali dengan batas waktu server; PG/BS/isian singkat dinilai otomatis, esai dinilai dosen; nilai ujian berisi esai terbit setelah jadwal berakhir dan semua jawaban dinilai (**diganti D-55**: terlihat otomatis tanpa tombol terbit), ujian tanpa esai langsung terlihat setelah dikumpulkan; ujian terkunci setelah ada pengerjaan |
| D-52 | Ujian Tertutup dikunci layar penuh, ujian Terbuka tanpa kunci layar penuh tetapi meninggalkan halaman tetap dicatat; nilai manual hanya untuk esai (PG/BS/isian singkat murni dari kunci); dosen memilih apakah kunci jawaban dan pembahasan ditampilkan ke mahasiswa (`exams.show_answer_key`), dan bila ya halaman hasil mahasiswa berubah dari "soal + jawaban Anda" menjadi kunci dan pembahasan setelah jadwal ujian berakhir |
| D-53 | Penugasan dosen ke mata kuliah dikelola di halaman baru **Penugasan Dosen** (semua pasangan dosen–mata kuliah), bukan di halaman Mata Kuliah; form kelas hanya untuk dosen yang sudah ditugaskan; impor kelas dari CSV/JSON (kode mata kuliah + NIP dosen) menambahkan penugasan yang belum ada |
| D-55 | M10 tanpa PoC-3: penilaian esai mengikuti PA Salsabilla (kata kunci + sinonim dan LLM few-shot 0–5, akhir 0,3·kata kunci + 0,7·LLM; aturan "tanpa kata kunci cocok → 0" dihapus D-56) sebagai **usulan** yang ditinjau dosen; kata kunci esai dan jawaban alternatif isian singkat (termasuk kepanjangan singkatan) dibuat saat generasi; isian singkat toleran salah ketik (−25 % per salah ketik, toleransi 1 per 4 huruf, maks. 3); tombol Terbitkan nilai dihapus, hasil terlihat otomatis setelah semua jawaban ditinjau; evaluasi AI vs dosen di M11 |
| D-54 | Departemen dan program studi menjadi data master yang dikelola admin (halaman Program Studi; jenjang D3, S.Tr., LJ); mahasiswa memiliki program studi dan dosen memiliki departemen (wajib di form/impor); program studi kelas tidak disimpan, melainkan diturunkan dari peserta (kelas gabungan lintas prodi); isian teks prodi/departemen di mata kuliah dihapus dan kop naskah mengambil prodi mahasiswa peserta |
| D-56 | Revisi D-55 setelah uji coba: isian singkat dengan susunan kata berbeda dihitung 1 kesalahan (−25 %) dan jawaban yang memuat angka harus persis; kata kunci esai dicocokkan toleran salah ketik; LLM selalu menilai esai walaupun tidak ada kata kunci yang cocok; sinonim kata kunci hasil generasi memuat ungkapan sehari-hari |
| D-57 | Generasi memilih satu materi lalu topik opsional (boleh banyak; kosong = semua topik materi itu); prompt `gen-C-v6`: bahasa sederhana seperti dosen, isian singkat utamakan jawaban pasti dengan alternatif opsional, notasi rumus `^`/`_`; chunk dipilih acak dan temperature 0,7 agar soal lebih bervariasi; rumus tampil sebagai pangkat/indeks di web dan naskah |
| D-58 | Prompt `gen-C-v7`: persamaan ditulis langsung di soal, "berapa" hanya untuk jawaban angka, LLM mengisi `unit`, server menambahkan "(tulis beserta satuannya)" untuk satuan biasa (kunci memuat satuan) atau "(dalam satuan)" untuk satuan berpangkat (kunci hanya angka); kandidat yang melanggar dibuang; penilaian menyamakan koma/titik desimal dan spasi angka–satuan, jawaban tanpa satuan salah; alternatif tanpa satuan dibuang; isian singkat tidak berjawaban rumus/simbol dan tidak memakai "bagaimana"/"mengapa" (dibuang dan diganti); kunci tidak boleh sama dalam satu generasi kecuali angka |
| D-59 | Kandidat yang dibuang diganti dalam generasi yang sama (paling banyak 3 putaran tambahan) sehingga jumlah soal sesuai permintaan; ringkasan kandidat dibuang hanya bila tetap kurang |
| D-60 | Variasi soal: chunk yang paling lama tidak masuk prompt didahulukan (`material_chunks.last_sampled_at`, tetap tercatat walau generasi dihapus) dan tiap soal dalam batch diarahkan ke konteks berbeda; soal hitungan diutamakan dengan angka baru, kandidat yang menyalin semua angka contoh dibuang |
| D-61 | Panggilan LLM memakai rantai cadangan model × API key (`LLM_MODELS`, `LLM_API_KEY`, `LLM_API_KEY_2`): model terbaik key 1 → model terbaik key 2 → model kedua key 1 → …; pasangan yang kena kuota diblokir sementara (per menit: sesuai `retryDelay`; harian, 403/404: sampai tengah malam waktu Pasifik) dan setiap panggilan mulai lagi dari model terbaik; penilaian esai memakai rantai sendiri (`LLM_GRADING_MODELS`, Flash Lite); model yang menilai esai dicatat di `exam_answers.ai_model` |
| D-62 | Prompt `gen-C-v8`: tiap soal dalam batch diberi jenis **hitungan** atau **konsep** secara acak dengan jumlah seimbang (selisih paling banyak 1); menggantikan aturan D-60 butir 3 yang mengutamakan soal hitungan; esai selalu konsep tanpa rumus/simbol (`gen-C-v9`), esai yang memuat `=`/`^` di soal atau rumus/simbol di kata kunci dibuang dan diganti |
| D-63 | Perombakan UI/UX: token warna semantik dan kelas tipografi `type-*` berbasis peran, `Page`/`PageHeader` dengan breadcrumb, `Section`/`FormSection`/`DetailList`, aksi baris `RowActions` + menu **Lainnya**, navigasi berkelompok ("Beranda", grup Pengguna/Akademik, Bahan ajar/Soal), animasi halus yang menghormati `prefers-reduced-motion`, istilah baku (kata sandi, tinjau, potongan teks); **hapus massal di semua daftar CRUD** dengan konfirmasi dua tingkat (data penting dan ≥ 5 item wajib mengetik HAPUS); hapus massal tanpa endpoint baru memakai `DELETE` tunggal berurutan |
| D-64 | Pilih massal lewat tombol **Pilih** di bilah atas daftar (kotak centang hanya tampil dalam mode pilih; menggantikan kotak centang yang selalu tampil D-63); konfirmasi sebelum **Keluar**; kartu konteks mata kuliah di sidebar dihapus (informasinya di Ringkasan); Beranda admin/dosen/mahasiswa dan Ringkasan mata kuliah berisi statistik dan daftar **Perlu tindakan** dari `GET /me/summary`, `GET /me/courses/{id}/summary`, dan `GET /admin/summary` yang diperluas; tata letak tetap saat state berubah |
| D-65 | Impor program studi dari CSV/JSON (kolom departemen, jenjang, nama) di halaman Program Studi; departemen tetap satu halaman dengan program studi dan tidak diimpor |
| D-66 | Istilah UI: bahasa formal dan umum, istilah Inggris yang lazim dipakai apa adanya (Dashboard, Login/Logout, Password, Upload, Download, Import, Edit, Review, Preview); halaman Penugasan Dosen menjadi **Pengampu Mata Kuliah**; tombol Logout merah; ganti password dari Profil membuka halaman ganti password (tombol Batal), halaman ganti password awal memakai tombol Logout dengan konfirmasi; tabel tanpa gulir horizontal (kartu di layar kecil, teks panjang turun atau dipotong dengan tooltip) dan berpaginasi 10 baris di semua tabel |
| D-67 | Halaman login berlatar foto gedung PENS (blur + lapisan biru gelap) dengan teks umum untuk semua peran; semua input teks dibatasi panjangnya di form dan API (`app/limits.py`, `lib/limits.ts`), baris impor yang melewati batas dilewati dengan alasan `too_long`; tabel modal impor boleh bergulir horizontal dengan baris satu baris dan nilai panjang dipotong "…" |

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
- **Digantikan oleh D-33:** tanpa embedding dan pgvector; image kembali `postgres:16`.

### D-09 — File lokal + Docker volume

- **Keputusan:** File materi dan `elements.json` di `{STORAGE_DIR}/materials/{course_id}/{material_id}/`, volume Docker bernama. Modul `storage.py` hanya berisi fungsi path dan file materi. Path diturunkan dari id, tidak disimpan di DB.
- **Alasan:** Satu mesin, satu institusi, file kecil.
- **Alternatif:** MinIO/S3 — service tambahan; abstraksi storage generik — tidak ada pengguna kedua.
- **Konsekuensi:** Backup = backup volume. Satu host. Jika kelak perlu object storage, ganti isi tiga fungsi.

### D-10 — Satu provider LLM, SDK langsung

- **Keputusan:** Satu provider (default: Google Gemini, asumsi A-02) lewat SDK resminya, dibungkus dua fungsi di `app/llm.py`: `generate_json(prompt, schema)` dan `embed(texts)`. Output divalidasi Pydantic; gagal parse → satu percobaan ulang → `failed`. Nama model dari environment. Tanpa LangChain, factory, atau registry provider.
- **Alasan:** Tugas LLM di sistem ini hanyalah: susun prompt string, satu panggilan API, parse JSON. LangChain menambah banyak dependency dan lapisan tanpa kebutuhan yang tidak bisa dipenuhi langsung.
- **Alternatif:** LangChain (proposal) — abstraksi dan dependency; multi-provider — tidak ada kebutuhan.
- **Konsekuensi:** Mengganti provider = mengganti isi satu file (+ dimensi embedding bila berbeda). Tes memakai pengganti (monkeypatch) untuk `llm.py`.
- **Diubah oleh D-33:** `llm.py` hanya berisi `generate_json`; `embed` dihapus.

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
- **Digantikan oleh D-33:** hanya mode `topic`; perbandingan dengan `topic_vector` cukup dari PoC-2.

### D-16 — Ujian, penilaian, statistik ditunda

- **Keputusan:** Paket ujian, penugasan, ujian online mahasiswa, penilaian (objektif dan esai AI), dan statistik nilai tidak masuk MVP; tidak ada tabel/endpoint/menu aktif untuk itu (FEATURE_SCOPE §3).
- **Alasan:** PROJECT_CONTEXT sudah menandainya *deferred*. Alur inti (materi → topik → generasi → bank soal) adalah substansi penelitian dan harus selesai dulu.
- **Alternatif:** Menyertakan semuanya — dua kali lipat cakupan (antarmuka mahasiswa, ruang ujian, grading).
- **Konsekuensi:** Proposal menjanjikan alur "end-to-end hingga penilaian"; perlu revisi atau ditulis sebagai pengembangan lanjutan (§4). Rancangan awal tabel ujian diarsipkan di `archive/`.
- **Sebagian digantikan oleh D-46 (2026-12-20):** paket ujian, cetak, ujian online, penilaian objektif dan esai, serta rekap nilai masuk scope (Tahap Ujian, M8–M10), termasuk penyusunan paket otomatis berdasarkan distribusi. Statistik nilai lanjutan tetap ditunda.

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

- **Keputusan:** `postgres` (pgvector; `postgres:16` sejak D-33), `api` (FastAPI), `client` (nginx menyajikan build statis). Volume: data Postgres dan `STORAGE_DIR`. Satu `.env`/`.env.example` yang lengkap. API menjalankan `alembic upgrade head` sebelum uvicorn. Port database tidak dipublikasikan di compose demo. Untuk development, cukup `postgres` di Docker dengan API dan Vite dijalankan lokal.
- **Alasan:** Tidak ada Redis, worker, MinIO, atau Qdrant.
- **Alternatif:** Compose penuh untuk dev — reload lambat.
- **Konsekuensi:** `Dockerfile.worker` dan service `worker`/`redis` dihapus. Port Postgres dipetakan hanya ke `127.0.0.1` agar API dan pytest lokal dapat terhubung tanpa membuka database ke jaringan; untuk demo di mesin bersama, pemetaan itu dapat dihapus.

### D-21 — Strategi pengujian

- **Keputusan:** `pytest` + `TestClient` + database tes terpisah. Prioritas: auth/RBAC/`is_active`, akses mata kuliah, parser keluaran LLM, segmentasi (3 mode), retrieval, transaksi terima-kandidat. LLM **selalu** di-mock (embedding tidak dipakai, D-33). Frontend: tes untuk logika non-visual; tidak ada tes visual.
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

### D-30 — Segmentasi topik otomatis atau berdasarkan daftar topik dosen

- **Keputusan (2026-12-17, keputusan pengguna):**
  1. Saat mengunggah materi, dosen memilih **Otomatis** atau **Manual**.
  2. **Otomatis:** sama dengan D-29 (`numbering` → `overview` → `full_llm`).
  3. **Manual:** dosen hanya mengisi **daftar nama topik**, tanpa halaman. Sistem bekerja seperti mode `overview`, tetapi daftarnya berasal dari dosen, bukan dari daftar isi materi: LLM menetapkan rentang elemen untuk setiap nama. Mode dicatat sebagai `manual` di `materials.segmentation_mode`.
  4. Daftar nama disimpan di `materials.manual_topics` (JSONB, larik nama) agar dapat dipakai lagi saat proses ulang.
  5. **Atur ulang topik** (per materi): tombol di halaman materi yang membuka form Manual, sudah terisi nama topik materi itu saat ini (urut sesuai posisi segmen). Dosen mengubah daftarnya, lalu materi diproses ulang: segmen dan chunk lama materi itu dihapus, kemudian segmentasi mode `manual` dan chunking dijalankan ulang untuk seluruh materi. Dipakai bila dosen ingin mengubah **batas** topik (memecah atau menggeser); ganti nama, gabung, dan pindah segmen tetap lewat koreksi di halaman Topik (TOP-2, TOP-3) tanpa chunking ulang.
- **Rincian (diusulkan, mengikuti aturan `overview`):**
  - Berlaku untuk semua format (PDF, DOCX, PPTX, TXT), karena tidak bergantung pada nomor halaman.
  - Validasi saat unggah: minimal satu nama; nama tidak kosong dan tidak kembar (tanpa membedakan huruf besar/kecil); 422 bila salah.
  - Daftar dosen bersifat tetap: satu nama = satu topik, tidak dipecah dan tidak ditambah. Urutan topik mengikuti urutan di materi. Nama yang tidak ditemukan di materi dilewati (tidak dibuat sebagai topik).
  - Pre-processing (termasuk pembuangan sampul, latihan, referensi, penutup, ringkasan; D-27), validasi rentang, satu kali ulang bila keluaran LLM tidak valid, pencocokan nama dengan topik dosen yang sudah ada, chunking, dan deskripsi gambar sama dengan mode otomatis.
  - Hasilnya tetap dapat dikoreksi dosen di halaman Topik (TOP-2).
  - Saat proses ulang (MAT-5), dosen boleh mengganti mode atau mengubah daftar nama.
  - Atur ulang topik: modal konfirmasi menjelaskan dampaknya: segmentasi dan chunking ulang seluruh materi; `used_count` chunk materi itu kembali 0; topik lama yang tidak lagi punya segmen tetap ada (kosong) dan dapat dihapus dosen; soal di bank soal tetap ada dan diperlakukan sesuai D-31. Selama diproses, materi berstatus seperti pemrosesan biasa.
- **Alasan:** Dosen lebih mengenal pembagian materinya sendiri, dan mengetik nama topik jauh lebih mudah daripada mencari halaman awal dan akhir. Mode `overview` (LLM memetakan daftar nama ke materi) adalah cara paling akurat di PoC-1 (F1 1,0 pada 3 dari 3 dokumen), sedangkan `full_llm` hanya 0,69 dan berubah-ubah (D-29). Daftar dari dosen menggantikan bagian yang paling rawan pada `full_llm`, yaitu menentukan topik apa saja yang ada.
- **Alternatif:** dosen mengisi nama + halaman awal/akhir (tanpa LLM, hasil pasti): lebih merepotkan dosen dan hanya bisa untuk PDF/PPTX. Hanya otomatis + koreksi (TOP-2): dosen harus memindahkan segmen satu per satu bila hasilnya meleset.
- **Konsekuensi:**
  - Tambah nilai `manual` pada CHECK `segmentation_mode` dan kolom `materials.manual_topics` (migration M5).
  - Form unggah bertambah pilihan mode dan isian daftar nama topik; halaman materi bertambah tombol "Atur ulang topik" yang memakai form dan endpoint proses ulang yang sama.
  - Mode manual tetap memakai satu panggilan LLM per materi.
  - Pemetaan nama buatan dosen belum diuji di PoC-1 (daftar uji selalu diambil dari materi); nama yang berbeda dari istilah di materi dapat salah dipetakan. Diuji pada tes M5 dan evaluasi M9.
  - Segmentasi otomatis tetap menjadi inti penelitian; materi bermode `manual` dipisahkan pada data evaluasi segmentasi.
- **Diubah oleh D-37:** rincian "nama yang tidak ditemukan di materi dilewati" kini ditegakkan dengan pemeriksaan `found` + kutipan bukti; nama yang dilewati ditampilkan sebagai peringatan materi.

### D-31 — Soal tetap ada bila materi dihapus atau topik diatur ulang

- **Keputusan (2026-12-17, keputusan pengguna):**
  1. **Hapus materi** dan **atur ulang topik** (D-30) tidak menghapus dan tidak mengunci soal di bank soal. Sebelumnya diusulkan penguncian atur ulang bila topik sudah punya soal; usulan itu dibatalkan.
  2. **Nama sumber tetap tercatat dengan tanda.** Soal menyimpan salinan nama di `questions.material_title_snapshot` dan `questions.topic_name_snapshot`. Salinan diisi dalam transaksi yang sama sesaat sebelum materi atau topik dihapus; selama FK masih ada, nama dibaca dari FK.
  3. **Tanda di bank soal dan detail soal:**
     - materi: `material_id` NULL dan salinan terisi → "*nama materi* (materi dihapus)";
     - topik: `topic_id` NULL dan salinan terisi → "*nama topik* (topik dihapus)";
     - topik yang masih ada tetapi tidak lagi punya segmen (mis. setelah atur ulang) → "*nama topik* (tidak ada di materi mana pun)", dihitung lewat query.
  4. **Dosen dapat mengedit materi dan topik soal** di form edit soal (pilihan dari materi/topik miliknya di mata kuliah itu). Memilih yang baru mengosongkan salinan.
  5. **Satu-satunya penguncian:** hapus materi dan atur ulang topik ditolak (409) selama ada generasi `pending`/`processing` yang memakai topik dari materi itu, karena generasi sedang membaca chunk yang akan dihapus. Kandidat yang belum direview tidak mengunci; bila diterima kemudian, soal memakai topik kandidat (dengan tanda bila perlu) dan penambahan `used_count` melewati chunk yang sudah tidak ada.
- **Alasan:** Soal di bank soal sudah diperiksa dosen dan menyimpan teks, opsi, dan kuncinya sendiri, sehingga tetap utuh tanpa materi atau chunk. Alasan paling umum menghapus materi atau mengatur ulang topik adalah memperbaiki atau mengganti materi, bukan membuang soal. Perlakuan yang sama untuk kedua aksi lebih mudah dipahami dosen. Database memakai hard delete (D-04), sehingga nama harus disalin agar tetap terlihat.
- **Alternatif:** soal ikut terhapus (kerja dosen hilang); hanya mengosongkan referensi (asal soal tidak terlihat lagi); mengunci atur ulang selama topik punya soal (dosen harus menghapus soal yang sudah baik); soft delete materi/topik (bertentangan dengan D-04).
- **Konsekuensi:** Dua kolom baru di `questions` (migration M6). Hapus materi dan hapus topik mengisi salinan sebelum `DELETE`. Modal konfirmasi hapus materi dan atur ulang topik menyebut jumlah soal yang tetap ada dan akan diberi tanda. Filter bank soal per topik tidak menampilkan soal di topik lama sampai dosen memindahkannya.

### D-32 — Hasil PoC-2: generasi soal, chunk, dan deskripsi gambar

- **Keputusan (2026-12-17, disetujui pengguna):**
  1. **Ukuran chunk 350 token** (menutup A-13).
  2. **Deskripsi gambar dipakai** (prompt `fig-v4`): dibuat setelah segmentasi dan disisipkan saat chunking, sebagai tahap pipeline (PROC-7).
  3. **Mode retrieval bawaan `topic`**; `topic_vector` (M8) tetap ada sebagai pembanding untuk evaluasi Bab 4, bukan bawaan.
  4. **Prompt generasi `gen-C-v1`** (direvisi menjadi `gen-C-v2` oleh butir 11 dan `gen-C-v3` oleh butir 13): kaidah Puspendik per tipe, larangan pengetahuan luar, definisi tingkat kesulitan, level Bloom, satu contoh per tipe, konteks chunk bernomor; temperature 0,2; keluaran terstruktur.
  5. **5 soal per panggilan LLM, `k` = 5 chunk**; permintaan lebih besar dibagi per 5 soal.
  6. **`generated_questions.source_quote` dan `source_chunk_id`** disimpan dan ditampilkan di layar review.
  7. **Timeout 90 detik, retry hingga 5 kali** dengan jeda bertambah untuk 429/5xx dan galat koneksi.
  8. **Peringatan validasi tambahan:** kunci PG satu-satunya pilihan terpanjang, kemiripan antar kandidat ≥ 85 %, kutipan sumber tidak ditemukan, dan pemeriksaan kaidah otomatis lain (SYSTEM_ARCHITECTURE §9.2).
  11. **Soal tidak boleh merujuk gambar/tabel** (keputusan pengguna setelah notebook 03): soal ditampilkan tanpa gambar, jadi frasa seperti "perhatikan gambar", "berdasarkan ilustrasi", atau "di dalam tabel" dilarang di prompt (revisi `gen-C-v2`) dan kandidat yang tetap memakainya **ditolak** validasi, bukan hanya diberi peringatan. Grafik sebagai konsep (mis. "kemiringan grafik posisi terhadap waktu") tidak termasuk rujukan; "grafik" hanya ditolak bila menunjuk grafik tertentu ("perhatikan grafik", "berdasarkan grafik vy-t", "grafik berikut/tersebut") (POC_FINDINGS §20). Isi deskripsi gambar tetap dipakai sebagai fakta. Soal bergambar dapat menjadi pengembangan di luar proyek ini.
  12. **Perbaikan validator dari notebook 03 (disetujui pengguna):** batas 3 kata jawaban singkat mengabaikan spasi di sekitar operator kode; kutipan gabungan dinilai per bagian; soal wajib berbahasa Indonesia dan soal berbahasa Inggris ditolak (peringatan bahasa lama yang sering salah tanda dihapus). Rincian: SYSTEM_ARCHITECTURE §9.2, POC_FINDINGS §20.
  13. **Soal hitungan memakai angka baru** (keputusan pengguna setelah notebook 03, revisi `gen-C-v3`): prompt melarang menyalin angka dari contoh di materi untuk soal perhitungan, konversi, atau penerapan rumus; angka baru harus sah menurut aturan di materi, `source_quote` berisi aturan/rumus/langkah yang dipakai, dan `explanation` wajib memuat langkah hitung lengkap. Soal konsep tidak berubah. Alasan: tanpa aturan ini soal hitungan mengulang contoh slide sehingga dapat dijawab dengan menghafal. Konsekuensi: tidak ada pemeriksa hitungan otomatis, jadi kunci soal hitungan tetap wajib diperiksa dosen saat review. Rincian: POC_FINDINGS §20.1 dan §20.3.
  9. **Kalibrasi tingkat kesulitan** di prompt menjadi tugas M7, diuji ulang dengan penilaian dosen.
  10. **Kriteria esai ES1–ES9** dicocokkan dengan redaksi asli panduan Puspendik (M7, sebelum evaluasi M9).
- **Alasan:** Konfigurasi akhir memenuhi semua kriteria PoC-2: valid 100 %, bersumber dari konteks 99,3 %, duplikat 0,4 %, penilaian manual relevansi/kejelasan/ketepatan 5,0/4,8/5,0, layak pakai 100 % (85 % tanpa edit). Chunk 350 memberi grounding tertinggi; deskripsi gambar menaikkan grounding (97,8 % → 99,3 %) dan dipakai 15 % soal; `topic` dan `topic_vector` berskor sama, sedangkan `topic` tidak butuh embedding; 10 soal per panggilan menggandakan pelanggaran kaidah (5,7 % → 11,8 %). Rincian: `docs/POC_FINDINGS.md` §11–§19 dan `docs/POC_EVALUATION.md`.
- **Alternatif:** prompt B (lebih hemat ±370 token, selisih dengan C tidak signifikan pada 8 soal); chunk 200/500; tanpa deskripsi gambar (hemat 1–3 panggilan per materi); `topic_vector` sebagai bawaan; 10 soal per panggilan.
- **Konsekuensi:**
  - Unggah materi memakai 1–3 panggilan LLM tambahan untuk deskripsi gambar.
  - Kolom baru `generated_questions.source_quote`, `source_chunk_id` (migration M7); bawaan `question_generations.retrieval_mode` menjadi `topic`.
  - Penilaian manual PoC-2 dilakukan oleh Claude, bukan dosen; data 3 dokumen/7 topik; materi berisi kode program belum diuji. Penilaian dosen pada sampel konfigurasi akhir disarankan untuk Bab 4.
  - Soal cenderung lebih mudah dari tingkat yang diminta; label Bloom dari model tidak dapat dipercaya.
- **Diubah oleh D-33:** butir 3 (`topic_vector` sebagai pembanding) dibatalkan; kolom `question_generations.retrieval_mode` tidak dibuat.

### D-33 — Tanpa embedding dan vektor; retrieval hanya berdasarkan topik

- **Keputusan (2026-12-17, keputusan pengguna):**
  1. Sistem tidak memakai embedding atau pencarian vektor. Retrieval konteks generasi hanya mode `topic`: chunk dari topik terpilih, urut `used_count ASC, last_used_at ASC NULLS FIRST, random()`.
  2. Dihapus dari rancangan: fungsi `llm.embed`, variabel `EMBEDDING_MODEL`/`EMBEDDING_DIM`, ekstensi pgvector dan kolom `material_chunks.embedding` (+ indeks HNSW), status materi `embedding`, mode `topic_vector`, kolom `question_generations.retrieval_mode`, dan milestone M8. Image Postgres `postgres:16`.
  3. Kode hanya berisi yang dipakai aplikasi: fungsi, konstanta, atau variabel yang belum dipakai tidak ditulis lebih dulu "untuk nanti".
- **Alasan:** Di PoC-2, `topic` dan `topic_vector` memberi skor identik (0,993) walaupun memilih chunk berbeda, sedangkan `topic` tidak butuh embedding, pgvector, atau kuota embedding. Retrieval yang menjadi kontribusi penelitian adalah retrieval berbasis segmentasi topik (proposal 3.2.3); vektor hanya penyempurnaan di dalam topik. Satu tahap pipeline, satu ekstensi database, dan satu mode retrieval lebih sedikit menyederhanakan kode, tes, UI, dan evaluasi.
- **Alternatif:** mempertahankan `topic_vector` sebagai pembanding Bab 4 (D-15, D-32 butir 3); embedding sebagai bawaan.
- **Konsekuensi:**
  - "Retrieval" pada RAG di sistem ini adalah pemilihan chunk berdasarkan topik hasil segmentasi, bukan kemiripan semantik. Proposal yang menyebut pgvector/vector database perlu direvisi (§4).
  - Perbandingan `topic` vs `topic_vector` untuk Bab 4 hanya berasal dari PoC-2 (POC_FINDINGS §15); keterbatasannya (7 topik, `used_count` = 0) tetap berlaku.
  - Status materi: `pending → extracting → segmenting → chunking → ready` (tanpa `embedding`). EVAL-1 tidak lagi mengekspor mode retrieval.
  - Container Postgres diganti `postgres:16` tanpa reset volume: versi mayor dan basis Debian sama, dan belum ada database yang memasang ekstensi `vector`.
  - Bila kelak dibutuhkan, embedding ditambahkan kembali sebagai fitur baru (fungsi `embed`, kolom, migration, image pgvector).

### D-35 — Skema dan konfigurasi mengikuti milestone pemakainya

- **Keputusan (2026-12-17, disetujui pengguna saat M4):**
  1. Migration M4 membuat `materials` hanya dengan kolom yang dipakai M4. Status hanya `pending`, `extracting`, `ready`, `failed`; materi `ready` di M4 berarti teks sudah diekstrak dan `elements.json` tersimpan.
  2. Migration M5 menambah `materials.segmentation_mode`, `materials.manual_topics`, `materials.warning`, serta nilai status `segmenting` dan `chunking` (CHECK diganti).
  3. `LLM_API_KEY`/`LLM_MODEL` diteruskan ke service `api` di `docker-compose.yml` mulai M5, saat pipeline pertama kali memanggil LLM.
  4. `STORAGE_DIR` bawaan `<repo>/storage` untuk pengembangan lokal (diabaikan git); container `api` memakai `/data` di volume `storage_data`.
- **Alasan:** Penerapan D-33 butir 3 (kode dan skema hanya berisi yang dipakai). Kolom yang belum dipakai tidak dapat diuji dan mudah menyimpang dari kebutuhan nyata saat milestone pemakainya dikerjakan.
- **Alternatif:** membuat tabel `materials` lengkap di M4 sesuai rancangan akhir.
- **Konsekuensi:** M5 memerlukan satu `ALTER TABLE materials` tambahan. DBML tetap menggambarkan skema akhir; DATABASE_DESIGN §14 mencatat kolom per migration.

### D-36 — Pratinjau dan unduh materi asli

- **Keputusan (2026-12-17, diminta dan disetujui pengguna setelah M4):**
  1. Detail materi menampilkan pratinjau file asli per halaman/slide dengan tombol halaman sebelumnya/berikutnya, untuk semua format, serta tombol **Unduh** file asli.
  2. Pratinjau selalu berupa PDF. File PDF ditampilkan langsung; DOCX/PPTX/TXT dikonversi ke `preview.pdf` oleh LibreOffice headless (`soffice --convert-to pdf`) di pipeline, setelah ekstraksi dan sebelum status `ready`. Frontend merender PDF dengan `pdfjs-dist` (dimuat lazy).
  3. Gagal konversi tidak menggagalkan materi: materi tetap `ready`, kegagalan dicatat di log, dan halaman detail menampilkan "Pratinjau tidak tersedia" (unduh tetap bisa).
  4. Endpoint: `GET /materials/{id}/file` (unduh, nama file asli) dan `GET /materials/{id}/preview` (PDF; 404 bila materi belum `ready` atau pratinjau tidak ada). Keduanya hanya untuk pemilik materi.
- **Alasan:** Dosen perlu memeriksa isi materi yang diunggah tanpa mengunduhnya. Browser tidak dapat menampilkan DOCX/PPTX; konversi ke PDF membuat tampilan semua format seragam dan sesuai aslinya. Pratinjau bukan data inti pipeline, sehingga kegagalannya tidak boleh menghalangi segmentasi dan generasi soal.
- **Alternatif:** (a) hanya PDF yang dipratinjau, format lain ditampilkan sebagai teks hasil ekstraksi (tidak seragam, tanpa gambar dan tata letak); (b) hanya tombol unduh.
- **Konsekuensi:** Image `api` memasang `libreoffice-writer`, `libreoffice-impress`, dan font metrik-kompatibel (ukuran image ±1,1 GB). Pemrosesan DOCX/PPTX/TXT bertambah ±1–4 detik. Tanpa Docker, LibreOffice harus terpasang di komputer pengembang agar pratinjau non-PDF terbentuk; tes memalsukan konversi. Dependency frontend baru `pdfjs-dist`; nginx menyajikan `.mjs` sebagai JavaScript agar worker pdf.js dapat dimuat. Tidak ada perubahan skema DB.

### D-34 — Tanpa `heading` segmen; peringatan pemrosesan materi

- **Keputusan (2026-12-17, disetujui pengguna; menyelaraskan skema dengan keluaran pipeline M3):**
  1. Kolom `material_segments.heading` dihapus dari rancangan. Pipeline tidak menghasilkannya dan UI tidak menampilkannya; judul asli tetap ada di `elements.json`.
  2. Kolom baru `materials.warning` (`text`, NULL): peringatan pemrosesan yang tidak menggagalkan materi, saat ini kegagalan deskripsi gambar (chunk dibuat dari teks saja). Diisi saat status menjadi `ready`, dikosongkan saat proses ulang. Ditampilkan di daftar/detail materi beserta saran "Proses ulang".
- **Alasan:** Aturan D-33 (simpan hanya yang dipakai). Kegagalan deskripsi gambar biasanya karena kuota atau server provider sibuk dan dapat diperbaiki dosen sendiri dengan Proses ulang; tanpa pemberitahuan, soal yang dihasilkan diam-diam kehilangan informasi gambar.
- **Alternatif:** mengisi `heading` dari judul awal segmen dan menampilkannya; peringatan hanya di log server (dosen tidak tahu).
- **Konsekuensi:** Migration M5 menambah `materials.warning` (semula M4, diubah oleh D-35) dan membuat `material_segments` tanpa `heading`. Catatan fallback segmentasi (`notes`) dan perbaikan rentang (`repairs`) tidak disimpan; mode yang dipakai tetap tercatat di `segmentation_mode`.

### D-37 — Pemeriksaan relevansi nama topik manual; pindah segmen lewat modal

- **Keputusan (2026-12-18, disetujui pengguna saat uji UI M5):**
  1. Pada mode manual (D-30), LLM mengembalikan untuk setiap nama di daftar: `found` (konsep nama itu dibahas di materi atau tidak, boleh dengan istilah/bahasa lain) dan `evidence` (kutipan 2–15 kata dari teks di rentang topik itu). Prompt `seg-manual-v2` menggantikan `seg-manual-v1`.
  2. Server membuang nama bila `found = false` atau kutipannya tidak didukung teks rentangnya: minimal 2 kata dan ≥ 80 % kata kutipan ada di teks elemen rentang tersebut (`EVIDENCE_MIN_WORDS`, `EVIDENCE_MIN_COVERAGE` di `segment.py`). Rentangnya digabung ke topik di dekatnya oleh validasi rentang.
  3. Nama yang dibuang dicatat di `materials.warning` ("Nama topik tidak ditemukan di materi sehingga dilewati: …"); bila semua nama dibuang, materi `failed` dengan pesan yang meminta dosen memeriksa daftar.
  4. Di detail materi dan halaman Topik, topik segmen ditampilkan sebagai teks; memindahkan segmen lewat tombol **Pindahkan** yang membuka modal pilih topik tujuan. Detail materi menampilkan "juga di N materi lain" bila topik segmen juga dipakai materi lain (tautan ke halaman Topik).
- **Alasan:** Pada uji UI, nama acak ("iehvjofiahifohea", "Resep Rendang Padang") tetap dipetakan ke materi walaupun prompt `seg-manual-v1` meminta nama yang tidak ditemukan dilewati; LLM selalu membagi seluruh materi ke semua nama. Topik seperti itu akan dipakai retrieval generasi soal (M7). Kutipan persis terlalu ketat: LLM kadang membuang sisipan kecil saat mengutip ("(atau diwakili)"), sehingga dipakai cakupan kata. Dropdown di setiap baris segmen membuat tampilan ramai dan mendorong perubahan yang tidak disengaja.
- **Uji (Gemini, `--no-figures`):** CT101 campuran 2 nama valid + 2 acak → 2 topik, 2 dilewati; CT101 semua acak → gagal; CT101 4 nama Indonesia untuk materi berbahasa Inggris → 4/4; PraktikumAngka 5 nama parafrase → 5/5; Clustering 3 valid + 1 tak relevan → 3, 1 dilewati; CT101 nama satu bidang yang tidak dibahas ("Basis Data Relasional", "Protokol TCP/IP") → dilewati; PHP Dasar "Struktur Kontrol" (tidak dibahas) + nama acak → keduanya dilewati.
- **Alternatif:** panggilan LLM terpisah untuk menilai relevansi setiap topik (lebih mahal, +1 panggilan per materi); hanya teks bantuan di form (tidak mencegah topik salah); mempertahankan dropdown per segmen.
- **Diubah oleh D-38:** tombol Pindahkan menjadi **Ganti topik**; pilihan "Belum terklasifikasi" dihapus.
- **Konsekuensi:** `materials.warning` kini juga memuat nama topik yang dilewati (memperluas D-34). Nama yang dibahas materi tetapi kutipannya dikarang LLM dapat ikut dibuang; dosen melihatnya di peringatan dan dapat mengatur ulang topik. Nama acak yang tetap dinilai `found = true` dengan kutipan nyata dari rentangnya tidak tertangkap (belum teramati). Jendela 300 elemen: nama dianggap ditemukan bila ditemukan di salah satu jendela.

### D-38 — Topik dan segmen disatukan; hapus topik massal

- **Keputusan (2026-12-18, disetujui pengguna saat uji UI M5):**
  1. UI hanya memakai istilah **Topik**. Bagian materi (`material_segments`) tetap ada di basis data sebagai penghubung materi–topik, tetapi tidak ditampilkan sebagai "segmen". Topik dengan nama sama dari beberapa materi (atau hasil gabung) adalah satu topik yang tercantum di semua materi itu.
  2. `material_segments.topic_id` menjadi **NOT NULL** dengan FK **ON DELETE CASCADE**. Menghapus topik ikut menghapus bagian materi bertopik itu beserta chunk-nya; tidak ada lagi status "Belum terklasifikasi". File dan `elements.json` materi tidak berubah; dosen memakai Atur ulang topik untuk membuat topiknya kembali.
  3. Detail materi: panel **Topik** (urutan sesuai isi materi, rentang halaman, jumlah chunk, isi chunk, "Juga di N materi lain", tombol **Ganti topik** ke topik lain yang sudah ada). `PATCH /segments/{id}` mewajibkan `topic_id`. *(Diganti D-39.)*
  4. Halaman Topik: daftar materi per topik; kotak centang per topik + Pilih semua; **Hapus terpilih (n)** dan **Hapus topik tanpa materi (n)** lewat `POST /courses/{id}/topics/bulk-delete` (`{topic_ids}`, maks. 500; semua harus milik dosen di mata kuliah itu, bila ada yang tidak → 404 dan tidak ada yang dihapus). Konfirmasi menyebut jumlah materi terdampak.
- **Alasan:** Pada uji UI, perbedaan "segmen" dan "topik" membingungkan; dosen berpikir dalam topik per materi. Bagian materi tanpa topik tidak berguna untuk retrieval (berbasis topik, D-33) dan hanya menambah status yang harus dijelaskan. Topik kosong menumpuk setelah atur ulang topik sehingga perlu dibersihkan sekaligus.
- **Alternatif:** mempertahankan SET NULL + "Belum terklasifikasi"; menolak hapus topik yang masih dipakai (409); memindahkan `topic_id` langsung ke chunk (skema lebih besar, koreksi lebih mahal).
- **Konsekuensi:** Migration `9e4b1c7a2f08` (M5): hapus segmen bertopik NULL, FK CASCADE, NOT NULL. Menghapus topik kini destruktif bagi chunk; teks konfirmasi menjelaskannya. Pada M7, penghapusan topik yang dipakai generasi `pending`/`processing` perlu ditolak seperti hapus materi (D-31). Daftar topik `GET /courses/{id}/topics` mengembalikan array topik dengan `materials` (per materi: judul, jumlah chunk, rentang halaman).

### D-39 — Topik hanya dari materi; aksi topik seragam; pisahkan topik

- **Keputusan (2026-12-18, disetujui pengguna saat uji UI M5):**
  1. **Tanpa Tambah topik.** Topik hanya dibuat oleh pemrosesan materi (otomatis atau manual) dan oleh Pisahkan. `POST /courses/{id}/topics` dihapus.
  2. **Aksi seragam.** Halaman Topik dan panel Topik di detail materi memakai tombol yang sama: **Ubah** (nama + deskripsi), **Gabungkan**, **Pisahkan**; Hapus hanya di halaman Topik. Tombol Ganti topik per bagian materi dan `PATCH /segments/{id}` dihapus (memindahkan satu materi ke topik lain = Pisahkan lalu Gabungkan).
  3. **Gabungkan dengan pilihan nama:** nama topik tujuan, nama topik asal, atau nama baru. `POST /topics/{id}/merge` menerima `name` opsional; topik asal dihapus lebih dahulu sehingga namanya dapat dipakai; nama yang dipakai topik lain → 409 tanpa perubahan.
  4. *(Diganti D-40.)* **Pisahkan:** dari topik yang ada di ≥ 2 materi, dosen memilih materi yang dikeluarkan dan memberi nama topik baru. `POST /topics/{id}/split` (`{material_ids, name}` → 201 topik baru): semua bagian materi terpilih pada topik itu pindah ke topik baru. Materi di luar topik → 422; memilih semua materi → 422; nama terpakai → 409. Dari detail materi, materi tersebut sudah tercentang.
  5. **Mode Pilih** di halaman Topik: kotak centang baru tampil setelah tombol **Pilih** ditekan (bilah berisi Pilih semua, jumlah dipilih, Hapus terpilih, Batal); Hapus topik tanpa materi tetap di bilah biasa.
  6. **Isi chunk di halaman Topik:** tiap materi pada topik yang dibuka punya tombol Lihat isi; data dari `GET /topics/{id}/chunks` (chunk dikelompokkan per materi, urut materi → posisi bagian → posisi chunk), dimuat saat topik dibuka.
- **Alasan:** Uji UI: topik kosong buatan tangan tidak punya isi untuk generasi; nama "Ganti topik" di detail materi tidak konsisten dengan aksi di halaman Topik; dosen perlu memisahkan topik yang tergabung otomatis karena namanya sama tetapi isinya berbeda; kotak centang yang selalu tampil membuat kartu ramai.
- **Alternatif:** mempertahankan Tambah topik dan Ganti topik per bagian; Pisahkan per bagian (bukan per materi); memuat isi chunk di daftar topik (respons besar).
- **Konsekuensi:** TOP-2 tidak lagi memuat "tambah topik"; TOP-3 mencakup gabung dengan pilihan nama dan pisahkan. Tanpa perubahan skema. Bila satu materi memuat topik yang sama di dua bagian, Pisahkan memindahkan keduanya.

### D-40 — Riwayat gabung topik; Pisahkan = batalkan gabung

- **Keputusan (2026-12-18, disetujui pengguna saat uji UI M5):**
  1. Kolom baru `topics.merged_into_topic_id` (`uuid`, NULL, FK → `topics.id` ON DELETE CASCADE, CHECK ≠ `id`). Gabung A ke B: A tidak dihapus, `A.merged_into_topic_id = B`; bagian materi A tetap menunjuk A. Topik yang pernah digabung ke A ikut dipindah ke B (riwayat satu tingkat, tanpa rantai). Nama hasil gabung (D-39) diterapkan ke B setelah A disembunyikan.
  2. Topik aktif = `merged_into_topic_id IS NULL`. Daftar topik, endpoint ubah/hapus/gabung, dan pilihan topik hanya memakai topik aktif; topik tersembunyi → 404. Bagian materi dan chunk dihitung ke topik efektif `coalesce(merged_into_topic_id, id)`, termasuk di detail materi dan `GET /topics/{id}/chunks`.
  3. Unique nama menjadi parsial: `(course_id, created_by_user_id, lower(name)) WHERE merged_into_topic_id IS NULL`, sehingga topik gabungan boleh memakai nama topik asal.
  4. **Pisahkan** = batalkan gabung: `POST /topics/{id}/split` (`{merged_topic_id, name}`) mengembalikan satu topik tersembunyi milik topik itu menjadi aktif dengan nama (terisi nama aslinya, dapat diubah; nama terpakai → 409). Bagian materinya ikut kembali karena memang tidak pernah dipindah. Pisah per materi (D-39 butir 4) dihapus.
  5. `GET /courses/{id}/topics` menambah `merged` per topik (`id`, `name`, judul materi). UI: badge "Gabungan N segmen", tombol Pisahkan aktif hanya untuk topik gabungan; modal memilih satu topik asal lalu nama.
  6. Pemrosesan materi: nama topik dicocokkan dengan semua topik dosen (aktif lebih dahulu, lalu tersembunyi). Materi baru yang menyebut nama topik yang sudah digabung masuk ke topik asal itu sehingga otomatis tampil di topik gabungan.
  7. Hapus topik gabungan menghapus topik tersembunyinya (CASCADE) beserta bagian materi dan chunk-nya (D-38).
- **Alasan:** Pengguna ingin topik mencatat dari berapa topik ia terbentuk dan dapat membatalkan gabung yang keliru tanpa memilih materi satu per satu. Tidak memindahkan `material_segments.topic_id` saat gabung membuat pembatalan tepat dan murah.
- **Alternatif:** tabel riwayat gabung terpisah; memindahkan bagian materi lalu menyimpan `original_topic_id` di `material_segments`; pisah per materi (D-39).
- **Konsekuensi:** Migration `c3a8e5d1b7f4` (M5). Retrieval M7 harus memperluas `topic_ids` dengan topik yang digabung ke dalamnya (`WHERE coalesce(t.merged_into_topic_id, t.id) = ANY(:topic_ids)`); soal bank (M6) dan generasi menyimpan `topic_id` topik aktif. Bila topik gabungan sudah memakai nama topik asal, Pisahkan meminta nama lain.

### D-41 — Hapus materi massal; pesan sukses sekali tampil

- **Keputusan (2026-12-18, disetujui pengguna saat uji UI M5):**
  1. Halaman Materi mendapat tombol **Pilih** seperti halaman Topik: kotak centang per baris (materi yang sedang diproses tidak dapat dipilih), Pilih semua, **Hapus terpilih (n)**, Batal. `POST /courses/{id}/materials/bulk-delete` (`{material_ids}` 1–500 → `{deleted}`): semua harus milik dosen di mata kuliah itu (404) dan tidak sedang diproses (409); bila ada yang gagal, tidak ada yang dihapus. Folder file materi dihapus setelah commit.
  2. Detail materi menampilkan "Materi berhasil diproses menjadi topik." hanya bila halaman itu sempat melihat materi dalam status pemrosesan (unggah, proses ulang, atau atur ulang topik) lalu selesai. Setelah halaman ditinggalkan, pesan tidak tampil lagi. Pesan gagal dan peringatan tetap tampil selama kondisinya ada.
  3. Topik hasil gabungan menampilkan badge "Gabungan N segmen" (N = jumlah topik asal + topik itu sendiri); pilihan topik tujuan di modal Gabungkan dapat dicari.
- **Alasan:** Uji UI: menghapus banyak materi uji satu per satu lambat; pesan sukses yang selalu tampil tidak memberi informasi baru.
- **Alternatif:** pesan sukses lewat toast; menyimpan status "sudah dilihat" di server.
- **Konsekuensi:** Pada M7, hapus massal juga harus ditolak bila salah satu materi dipakai generasi berjalan (D-31).

### D-42 — Periode akademik otomatis dan status kelas turunan

- **Keputusan (2026-12-18, disetujui pengguna sebelum M6):**
  1. **Periode berjalan otomatis.** Urutan periode: Ganjil → Antara Ganjil (`odd_short`) → Genap → Antara Genap (`even_short`) → Ganjil tahun berikutnya. Tanggal mulai bawaan untuk tahun akademik `Y` (= Y/Y+1): Ganjil 1 Agustus Y, Antara Ganjil 1 Januari Y+1, Genap 1 Februari Y+1, Antara Genap 1 Juli Y+1. Periode sekarang = periode dengan tanggal mulai terakhir yang ≤ hari ini (WIB).
  2. **Admin menjadwalkan, bukan memilih mode.** Halaman admin **Kalender Akademik** (`/admin/academic-calendar`) berupa tabel per tahun ajaran (pilihan tahun sebelumnya, sekarang, berikutnya): empat semester dengan tanggal mulai yang diedit satu per satu lewat ikon pensil di samping tanggal (semester yang sudah Selesai tidak dapat diubah; backend menolak dengan 422), tanggal selesai yang mengikuti (sehari sebelum semester berikutnya mulai), status Selesai / Sedang berjalan (semester mendatang tanpa badge), tombol Kembalikan (ke tanggal bawaan) bila tanggal diubah, dan satu tombol Simpan perubahan (mis. Antara Ganjil 2026/2027 mulai 24 Desember 2026, bukan 1 Januari). Keempat tanggal disimpan sekaligus dan harus berurutan, setelah Antara Genap tahun sebelumnya mulai dan sebelum Ganjil tahun berikutnya mulai. Mengganti semester sekarang = memajukan tanggal mulai semester berikutnya ke hari ini. Tanggal yang sama dengan bawaan tidak disimpan. Disimpan di `academic_period_starts` (satu baris per periode yang diubah). `GET /admin/academic-calendar?academic_year=`, `PUT /admin/academic-calendar/{year}`.
  3. **Periode tampil untuk semua role** di topbar ("Periode sekarang 2026/2027 Ganjil"; keterangan periode berikutnya dan tanggal mulainya). `GET /academic-period` untuk semua pengguna yang login.
  4. Kolom `classes.status` dan CHECK `ck_classes_status` **dihapus** (migration `b7d4e2f9a1c6`). Status kelas dihitung saat dibaca: periode sama = **Aktif**, lebih awal = **Selesai**, lebih akhir = **Mendatang**. Form kelas tidak lagi memiliki pilihan status; kelas baru terisi periode sekarang.
  5. `GET /me/courses` mengembalikan `active_class_count`: jumlah kelas **milik dosen yang login** pada periode sekarang. Kartu Mata Kuliah Saya menampilkannya di kanan bawah dan membuka halaman **Ringkasan** mata kuliah (`/courses/:courseId`): info mata kuliah, jumlah kelas aktif, mahasiswa di kelas aktif, pengampu, dan tabel kelas dosen untuk mata kuliah itu (Aktif, Mendatang, lalu Selesai).
  6. Label `odd_short`/`even_short` di UI menjadi "Antara Ganjil"/"Antara Genap" (sebelumnya "Pendek").
- **Alasan:** Kelas sudah menyimpan tahun dan semester, sehingga status manual menjadi sumber kebenaran kedua yang mudah lupa diperbarui. Kalender akademik umumnya mengikuti pola tetap, tetapi tanggal semester Antara dapat maju atau mundur, sehingga admin cukup menggeser tanggal mulai tanpa mematikan otomatisasi.
- **Alternatif:** status manual per kelas (sebelumnya); mode Otomatis/Manual dengan periode dipaku admin (ditolak pengguna: periode berhenti berjalan); daftar periode dengan modal per periode (dinilai pengguna terlalu ribet); garis waktu visual.
- **Konsekuensi:** Status kelas lama yang diisi manual hilang saat migration. Mengubah tanggal mulai langsung mengubah status semua kelas bila periode sekarang berubah. Penugasan ujian ke kelas aktif (bila nanti dikerjakan) memakai aturan yang sama.

### D-43 — Implementasi generasi soal dan review (M7)

- **Keputusan (2026-12-20, implementasi M7):**
  1. **Prompt `gen-C-v3` dipakai apa adanya.** Teks prompt di `generation/prompts.py` identik dengan sel prompt notebook 03 untuk keempat tipe dan tiga tingkat kesulitan (diuji). Tambahan aplikasi: beberapa topik ditulis berderet di tugas, level Bloom pilihan dosen menggantikan saran Bloom per kesulitan, dan instruksi tambahan dosen menjadi bagian tersendiri sebelum konteks. Kalibrasi tingkat kesulitan (D-32 butir 9) **belum** dilakukan karena perlu run LLM nyata dan penilaian dosen; bila dikerjakan, versinya naik menjadi `gen-C-v4`.
  2. **Batch dan retrieval.** Permintaan dibagi per 5 soal; tiap batch memilih `k` = 5 chunk sendiri. `k` dibagi merata antartopik dan urutan topik digeser per batch agar topik lain mendapat sisa jatah. Chunk yang sudah dipakai batch sebelumnya dalam generasi yang sama diletakkan paling belakang (dipakai ulang hanya bila chunk topik habis). `context` mencatat `batch` selain `chunk_id` dan `position`; `raw_output` berisi larik JSON keluaran tiap batch.
  3. **Kandidat disimpan per batch** (commit per batch), sehingga dosen dapat mulai mereview sebelum generasi selesai. Bila panggilan LLM gagal setelah retry, batch berikutnya tidak dijalankan; kandidat yang sudah ada tetap tersimpan dan generasi `completed` dengan catatan, atau `failed` bila belum ada kandidat.
  4. **Peringatan dihitung saat dibaca** (`GET /generations/{id}`), bukan disimpan di kolom: hasilnya selalu sesuai isi setelah diedit, dan skema tidak bertambah. Kemiripan dihitung antarkandidat yang tidak ditolak; kutipan dicocokkan dengan seluruh chunk `context` yang masih ada.
  5. **`used_count` hanya pada chunk sumber** (`source_chunk_id`) soal yang diterima, +1 per soal (menggantikan rumusan "semua chunk di `context`" pada DATABASE_DESIGN §12.3 dan memperjelas A-14). Chunk yang ikut di prompt tetapi tidak menjadi sumber soal tetap diprioritaskan pada generasi berikutnya.
  6. **Edit kandidat `PUT /generated-questions/{id}`** dengan isi lengkap (teks, opsi, kunci, pembahasan, rubrik), divalidasi dengan aturan bank soal yang sama (D-31/M6); `is_edited` hanya menjadi `true` bila isinya berubah. Tipe, kesulitan, Bloom, dan topik mengikuti generasi dan tidak diedit di layar review.
  7. **Terima semua** (`POST /generations/{id}/accept-all`, GEN-7) menerima semua kandidat yang belum direview; semua kandidat sudah lolos validasi saat dibuat atau diedit, dan modal konfirmasi menyebut jumlah kandidat yang berperingatan.
  8. Soal diterima: `topic_id` = topik generasi tempat chunk sumber dipilih, `material_id` = materi chunk sumber, `bloom_level` = pilihan generasi (label Bloom dari model tidak dipercaya, D-32).
  9. Hapus/proses ulang/atur ulang materi ditolak 409 selama generasi `pending`/`processing` milik dosen memakai topik efektif dari materi itu. UI menampilkan pesan 409 tersebut (tombol tidak dinonaktifkan lebih dahulu).
- **Alasan:** Mengikuti konfigurasi PoC-2 yang sudah diuji tanpa mengubah prompt tanpa evaluasi; menyimpan kemajuan parsial agar panggilan LLM yang lambat tidak membuat dosen menunggu semua batch; menghindari kolom turunan yang bisa basi.
- **Alternatif:** kalibrasi prompt langsung di M7 tanpa uji (ditolak: tidak terukur); simpan kandidat sekaligus di akhir; kolom `warnings` JSONB; `used_count` untuk semua chunk konteks; Terima semua hanya untuk kandidat tanpa peringatan.
- **Konsekuensi:** `GET /generations/{id}` sedikit lebih berat (pemeriksaan kutipan dan kemiripan per permintaan, paling banyak 20 kandidat). Kalibrasi kesulitan dan pencocokan ES1–ES9 tetap menjadi tugas terbuka sebelum evaluasi M9.

### D-44 — Variasi soal antarbatch dan antargenerasi; tanpa instruksi tambahan; Tolak semua

- **Keputusan (2026-12-20, permintaan pengguna setelah uji M7):**
  1. **Prompt `gen-C-v4`** = `gen-C-v3` + bagian **SOAL YANG SUDAH ADA** sebelum konteks, berisi paling banyak 40 soal (masing-masing ≤ 200 karakter; isian singkat disertai jawabannya): soal batch sebelumnya dalam generasi yang sama, soal bank soal milik dosen, dan kandidat generasi lain yang belum masuk bank, semuanya pada topik efektif yang dipilih. Model diminta tidak menanyakan hal yang sama walaupun kalimatnya berbeda. Tanpa soal yang sudah ada, teks prompt tetap identik dengan `gen-C-v3`. Kalibrasi kesulitan (D-32 butir 9) kelak menjadi versi berikutnya (`gen-C-v5` sudah dipakai untuk jawaban alternatif dan kata kunci, D-55).
  2. **Kandidat yang mirip dibuang** (bukan hanya diberi peringatan seperti D-32 butir 8): teks soal yang mirip ≥ 85 % (`difflib.SequenceMatcher` pada teks ternormalisasi) dengan soal yang sudah ada atau kandidat lain dalam generasi yang sama ditolak dengan alasan "mirip soal yang sudah ada" di catatan generasi. Peringatan kemiripan di layar review tetap ada untuk kandidat yang menjadi mirip setelah diedit.
  3. **Instruksi tambahan dihapus** dari form, API, `params`, dan prompt (GEN-1): generasi sepenuhnya berbasis pilihan (topik, materi, tipe, kesulitan, jumlah, Bloom).
  4. **Tolak semua** (`POST /generations/{id}/reject-all` → `{rejected}`) melengkapi Terima semua, dengan modal konfirmasi.
- **Alasan:** Uji 20 soal isian singkat menunjukkan soal tiap batch mirip dengan batch berikutnya: setiap batch dikirim tanpa mengetahui soal sebelumnya, dan topik dengan sedikit chunk memakai chunk yang sama di batch berikutnya. Instruksi bebas sulit dikendalikan dan tidak dibutuhkan pengguna.
- **Alternatif:** hanya memperingatkan kemiripan (D-32); memperbesar `k` atau memaksa chunk berbeda (tidak mungkin bila chunk topik sedikit); mengirim semua soal yang ada tanpa batas (prompt membengkak).
- **Konsekuensi:** prompt bertambah paling banyak ± 2.000 token; jumlah soal yang dibuat dapat kurang dari diminta bila topik sudah "habis" (tercatat di catatan generasi). Hasil `gen-C-v4` belum diukur ulang dengan notebook; dampak pada mutu soal perlu dicek saat evaluasi M9. Menggantikan butir 1 (nama versi) dan melengkapi butir 7 D-43.

### D-45 — Satu topik per generasi, tanpa pilihan materi, maks. 10 soal; hapus riwayat generasi

- **Keputusan (2026-12-20, permintaan pengguna):**
  1. **Digantikan oleh D-57.** **Satu topik** per generasi: `POST /courses/{id}/generations` menerima `topic_id` (bukan `topic_ids`). Topik harus milik dosen pada mata kuliah itu, aktif, dan punya chunk (422). Retrieval mengambil `k` = 5 chunk dari topik efektif tersebut (D-40) tanpa pembagian `k` antartopik. `params` tetap `{"topic_ids": [id]}` berisi tepat satu id agar baris lama tetap terbaca.
  2. **Digantikan oleh D-57.** **Pilihan materi dihapus** dari form, API, dan retrieval: semua materi pada topik terpilih dipakai.
  3. **Jumlah soal 1–10** di API dan form. CHECK `question_count BETWEEN 1 AND 20` di database tidak diubah (tanpa migration) agar riwayat lama tetap sah.
  4. **Hapus riwayat generasi**: `DELETE /generations/{id}` → 204, hanya oleh pemilik; generasi `pending`/`processing` → 409. Kandidat ikut terhapus (CASCADE); soal yang sudah diterima tetap di bank soal karena `questions` tidak bergantung pada `generated_questions`. Tombol hapus ada di tabel riwayat dan layar review, dengan modal konfirmasi.
  5. **Tombol kembali ke atas** (ikon panah, kanan bawah) muncul di layar review setelah halaman digulir lebih dari 400 px.
- **Alasan:** satu topik membuat konteks dan daftar soal yang sudah ada (D-44) lebih terarah dan form lebih sederhana; filter materi jarang berguna karena topik sudah mengelompokkan materi. Batas 10 menjaga waktu tunggu dan variasi soal per topik. Riwayat percobaan yang tidak berguna perlu dapat dibersihkan.
- **Alternatif:** tetap banyak topik dengan pembagian `k` (D-43); mengubah CHECK menjadi 1–10 lewat migration (riwayat lama 11–20 soal menjadi tidak sah); soft delete riwayat (bertentangan dengan aturan hard delete).
- **Konsekuensi:** riwayat yang dihapus hilang dari data evaluasi (waktu respons, jumlah diterima/ditolak, keluaran mentah LLM); peringatan ini ditulis di modal konfirmasi. Menggantikan bagian D-43 tentang beberapa topik di satu prompt dan filter materi, serta batas 1–20 di GEN-1.

### D-46 — Perluasan scope: paket ujian, unduh naskah, ujian online, penilaian (Tahap Ujian)

- **Keputusan (2026-12-20, permintaan pengguna karena M0–M7 selesai lebih cepat; direvisi pada hari yang sama setelah umpan balik pengguna):**
  1. **Scope.** D-1 (penyusunan paket manual dan otomatis), D-2, D-3, D-4, dan rekap nilai per ujian (bagian dasar D-5) dipindah dari Ditunda ke Core sebagai **Tahap Ujian** (FEATURE_SCOPE §1.8–§1.10). Tetap ditunda: distribusi berdasarkan Bloom (D-9), statistik nilai lanjutan (D-5 sisa), input jawaban ujian cetak (D-10), acak urutan soal/opsi per mahasiswa (D-11), duplikat paket (D-12). Pengawasan anti-curang tidak dikerjakan.
  2. **Penomoran milestone berurutan:** **M8** paket ujian + unduh naskah → **M9** ujian online + penilaian PG/BS/isian singkat + terbit nilai → **PoC-3** penilaian esai (boleh paralel dengan M8–M9) → **M10** penilaian esai LLM → **M11** evaluasi, polish, rilis demo (sebelumnya M9). Nomor M8 dipakai ulang; M8 lama (embedding) tetap tercatat dihapus oleh D-33. Dalam keputusan yang ditulis sebelum D-46, "M9" berarti milestone evaluasi (kini M11) dan "M8" berarti milestone embedding yang dihapus.
  3. **Paket ujian.** Atribut: jenis `uts`/`uas`/`quiz`/`other` (UTS, UAS, Kuis, Lainnya dengan judul bebas), periode (tahun akademik + semester; default periode berjalan, D-42), sifat Terbuka/Tertutup, jadwal mulai–selesai, durasi, catatan, kelas peserta (kelas dosen pada mata kuliah dan periode itu), dan daftar soal berurutan dengan **bobot (poin) per soal**. Soal disusun dengan dua cara yang dapat digabung:
     - **Manual:** dosen memilih soal dari bank soal (filter yang sama dengan Bank Soal).
     - **Otomatis:** dosen mengisi tabel distribusi (kisi-kisi). Tiap baris berisi topik (atau semua topik), tipe soal, tingkat kesulitan (atau semua), jumlah soal, dan bobot per soal. Sistem menampilkan jumlah soal yang tersedia per baris, lalu memilih soal secara acak dari bank soal milik dosen pada mata kuliah itu (topik efektif, D-40) tanpa duplikat antarbaris, dengan mendahulukan soal yang belum pernah dipakai di paket lain. Baris yang kekurangan soal ditolak dengan pesan jumlah yang tersedia (422). Hasilnya berupa usulan daftar soal yang masih dapat diubah manual (tambah, hapus, ganti) sebelum disimpan; **Acak ulang** menjalankan distribusi yang sama lagi. Distribusi terakhir disimpan di paket (`exams.assembly_rules`) agar form terisi kembali.
     - **Urutan soal:** manual (naik/turun), acak, dikelompokkan per tipe soal (PG → B/S → isian singkat → esai), per topik, atau per kesulitan (mudah → sulit); urutan di dalam kelompok acak. Urutan disimpan sebagai nomor soal dan sama untuk semua mahasiswa dan naskah.
     Isi soal **disalin** ke paket saat ditambahkan; mengubah atau menghapus soal di bank tidak mengubah paket (menggantikan usulan v1 `status = archived` + RESTRICT, DATABASE_DESIGN §13). Setelah ada pengerjaan, soal, bobot, kelas, dan jadwal terkunci dan paket tidak dapat dihapus (409).
  4. **Unduh naskah** dalam **PDF** dan **DOCX** (dapat disunting dosen), versi naskah soal dan versi kunci jawaban, mengikuti template ujian institusi: logo di kiri; di kanan "‹jenis ujian› Semester ‹Ganjil/Genap› Tahun Akademik ‹tahun›/‹tahun+1›", program studi, departemen, nama kampus, alamat kampus; tabel info (Mata Kuliah, Dosen, Kelas, Sifat, Durasi dan jam, Hari/tanggal); "Awali dengan membaca doa / Semoga diberikan kemudahan"; Catatan; soal bernomor dengan bobot dalam persen (bobot ÷ total bobot × 100); penutup "Kerjakan dengan jujur / Semoga sukses". DOCX dibuat server dengan `python-docx`, lalu PDF dikonversi dengan LibreOffice. Keduanya sudah ada di image `api` (M3, D-36), jadi **tanpa dependency baru**. Berkas dibuat saat diminta dan tidak disimpan. Label semester memakai label periode yang sudah dipakai aplikasi (Ganjil, Genap; semester antara "Antara Ganjil/Genap"); bila kelak diganti (mis. Gasal), penggantian berlaku untuk seluruh aplikasi sekaligus. **Program studi dan departemen diisi admin per mata kuliah** (`courses.study_program`, `courses.department`); nama kampus, alamat, dan logo sama untuk semua dan tetap di kode (A-18).
  5. **Ujian online.** Ujian yang diterbitkan tampil untuk mahasiswa di kelas peserta. Satu pengerjaan per mahasiswa (A-19), dapat dimulai antara `starts_at` dan `ends_at`; batas waktu = min(waktu mulai + durasi, `ends_at`), dihitung dan ditegakkan server (timer di layar hanya tampilan). Jawaban tersimpan otomatis per soal; mahasiswa mengumpulkan, atau pengerjaan difinalisasi saat batas lewat (diperiksa saat data dibaca dan saat startup, tanpa timer latar). Kunci jawaban tidak dikirim ke mahasiswa sebelum nilai diterbitkan.
  6. **Penilaian.**
     - **PG dan B/S:** dicocokkan dengan kunci saat dikumpulkan.
     - **Isian singkat (tanpa LLM):** jawaban dinormalisasi (huruf kecil, spasi dirapikan, tanda baca di tepi dibuang) lalu dicocokkan dengan `answer_key` dan **jawaban alternatif** yang diisi dosen di bank soal (`questions.accepted_answers`). Cocok → poin penuh, tidak cocok → 0. Dosen tetap dapat mengubah nilai saat meninjau. Jawaban yang "berbeda sedikit tetapi maksudnya sama" ditangani dengan menambah alternatif. PG tidak memerlukannya karena mahasiswa memilih opsi, bukan menulis.
     - **Esai (satu-satunya yang memakai LLM)** mengikuti PA Salsabilla Azzahra (rujukan utama): skor 0–5 dengan deskripsi rubrik per skor, LLM few-shot (lewat `llm.generate_json`, bukan LLaMA/Groq, D-10), skor diekstraksi dan divalidasi ke 0–5; opsional digabung dengan skor kecocokan kata kunci (Skor = w1 · kata kunci + w2 · LLM). Varian (LLM saja vs gabungan; contoh few-shot umum vs jawaban soal yang sama yang sudah dinilai dosen) dipilih di PoC-3. Poin = skor ÷ 5 × bobot. Sampai M10 selesai, esai dinilai dosen manual. **Rincian final di D-55** (tanpa PoC-3, gabungan 0,3/0,7, usulan ditinjau dosen).
     - Nilai otomatis adalah **usulan**: dosen meninjau, mengubah nilai, memberi umpan balik, lalu **menerbitkan nilai**. Nilai akhir = Σ poin diperoleh ÷ Σ bobot × 100, dihitung saat dibaca (tanpa kolom turunan). Penilaian esai LLM berjalan sebagai task latar (D-06) setelah dikumpulkan.
  7. **Digantikan oleh D-55** (PoC-3 dibatalkan). Semula: **PoC-3** (`notebooks/04_essay_grading.ipynb`, DEVELOPMENT_PLAN §3.10) wajib sebelum kode penilaian esai di `server/`, sama seperti aturan PoC sebelumnya (D-28). Metrik: QWK, MAE, RMSE, akurasi, matriks konfusi. Target disetujui pengguna: QWK ≥ 0,80 dan MAE ≤ 0,6.
- **Alasan:** proposal menjanjikan alur hingga penilaian dan integrasi penilaian esai sebagai kontribusi terhadap PA Salsabilla (§4); waktu tersisa memungkinkan perluasan ini sehingga penyimpangan dari proposal berkurang. Salinan soal adalah cara paling sederhana menjaga ujian dan jawaban tetap utuh tanpa mengunci bank soal. Distribusi berbentuk baris (kombinasi topik + tipe + kesulitan + jumlah) selalu dapat dipenuhi persis bila soalnya tersedia, tanpa algoritma optimasi. Naskah dibuat di server karena dosen membutuhkan berkas unduhan, termasuk DOCX yang dapat disunting, sedangkan `python-docx` dan LibreOffice sudah tersedia. Isian singkat dengan jawaban alternatif bersifat deterministik, dapat dijelaskan, dan tanpa biaya LLM. Untuk esai, PA Salsabilla menunjukkan LLM few-shot (QWK 0,937) lebih baik dari IndoBERT dan sedikit lebih baik dari gabungan kata kunci (QWK 0,926).
- **Alternatif:** tetap menunda (D-16); cetak lewat dialog browser (tanpa DOCX, tata letak bergantung browser); library PDF baru (WeasyPrint/ReportLab); paket merujuk soal bank langsung dengan RESTRICT/arsip (bank soal ikut terkunci); distribusi persentase per dimensi secara terpisah (topik, tipe, kesulitan; tidak selalu dapat dipenuhi bersamaan); isian singkat dengan kemiripan karakter atau LLM (ditolak pengguna: jawaban alternatif cukup); IndoBERT untuk esai (butuh pelatihan dan GPU, hasil PA lebih rendah); timer latar untuk menutup pengerjaan (butuh proses terjadwal, D-06).
- **Konsekuensi:** 5 tabel baru; kolom baru `questions.accepted_answers`, `courses.study_program`, `courses.department`, dan `questions.keywords` bila dipilih PoC-3 (DATABASE_DESIGN §13, migration per milestone M8–M10); modul backend `exams`; antarmuka mahasiswa bertambah (ujian, ruang ujian, hasil); menu Ujian dosen dibuka; form mata kuliah admin mendapat isian program studi dan departemen. Evaluasi dan rilis (M11) bergeser. Bila waktu habis, pemotongan dari belakang: M10 (esai tetap dinilai dosen manual) → M9; M8 diselesaikan lebih dulu. Pengguna menyediakan berkas logo. Mengubah FEATURE_SCOPE §1.7–§1.10, §2, §3, §4; DEVELOPMENT_PLAN §1, §3.10, §4–§7; DATABASE_DESIGN §1, §13, §14 + DBML; SYSTEM_ARCHITECTURE, SYSTEM_FLOW §13, UI_DESIGN, PROJECT_CONTEXT, CLAUDE.md.

### D-47 — Paket Soal yang dapat dipakai ulang, terpisah dari Ujian

- **Keputusan (2026-12-20, umpan balik pengguna setelah M8 pertama selesai, sebelum di-commit):**
  1. **Paket Soal** (menu "Paket Soal", tabel `question_sets` + `question_set_items`) hanya berisi judul, deskripsi opsional, daftar soal berurutan dengan bobot, dan distribusi susun otomatis terakhir. Tidak ada tanggal, kelas, periode, sifat, atau jenis ujian. Susun manual, susun otomatis, dan urutan (D-46 butir 3) dipindah ke paket soal.
  2. Paket soal **merujuk soal bank secara langsung** (`question_set_items.question_id`, CASCADE): mengedit soal di bank langsung terlihat di paket; menghapus soal di bank mengeluarkannya dari paket. Susun otomatis mendahulukan soal yang belum ada di paket soal lain milik dosen.
  3. **Ujian** (menu "Ujian", tabel `exams`) dibuat dari satu paket soal lewat tombol **Pakai untuk ujian** (atau Buat ujian dengan memilih paket) dan berisi jenis, judul, periode, sifat, jadwal, durasi, catatan, kelas peserta. Saat dibuat, soal paket **disalin** ke `exam_questions` (D-46 butir 3 tetap berlaku untuk ujian); **Ambil ulang dari paket soal** mengganti salinan dengan isi paket terbaru (mulai M9 hanya sebelum ada pengerjaan). Naskah PDF/DOCX diunduh dari ujian; ujian online M9 juga memakai ujian. Menghapus paket tidak menghapus ujian (`exams.question_set_id` SET NULL).
  4. D-12 bagian "pakai ulang paket" masuk scope lewat keputusan ini; duplikat paket tetap ditunda.
- **Alasan:** satu kumpulan soal biasanya dipakai untuk beberapa kelas, periode, atau cetak ulang; info pelaksanaan hanya relevan saat paket dipakai. Paket yang merujuk bank membuat perbaikan soal tidak perlu diulang di tiap paket, sementara salinan di ujian tetap menjaga naskah dan jawaban mahasiswa utuh.
- **Alternatif:** paket menyimpan salinan seperti D-46 (edit bank harus diulang manual di paket); info ujian diisi di modal unduh tanpa disimpan (tiap cetak isi ulang, dan ujian online tetap butuh data ujian); satu tabel `exams` dengan tanggal opsional (paket dan pemakaiannya tercampur, tidak dapat dipakai ulang).
- **Konsekuensi:** 2 tabel baru (`question_sets`, `question_set_items`), `exams.assembly_rules` pindah ke `question_sets`, `exams.question_set_id` baru; migration M8 `a6d2c8e4f1b3` ditulis ulang sebelum diterapkan di database mana pun selain database tes. Endpoint `PUT /exams/{id}/questions` dan `POST /exams/{id}/assemble` diganti endpoint `/question-sets/...` dan `POST /exams/{id}/sync-questions`. Mengubah FEATURE_SCOPE §1.8, DATABASE_DESIGN §1, §13, §14 + DBML, SYSTEM_ARCHITECTURE, SYSTEM_FLOW §13.1, UI_DESIGN, DEVELOPMENT_PLAN M8, CLAUDE.md.

### D-48 — Kelas peserta dipilih di form ujian

- **Keputusan:** `class_ids` (wajib, 1–100) menjadi bagian payload `POST /courses/{id}/exams` dan `PUT /exams/{id}` (endpoint `PUT /exams/{id}/classes` dan modal Kelas peserta dihapus). Kelas harus kelas dosen pada mata kuliah dan periode ujian; hanya kelas **Aktif** (periode berjalan) yang dapat ditambahkan; kelas Mendatang dan Selesai ditolak (kelas yang sudah tertaut boleh tetap). Form ujian tidak lagi memiliki isian Periode: dosen mencentang kelas dari daftar kelas Aktif mata kuliah itu (ditambah kelas yang sudah tertaut saat diubah, dikelompokkan per periode), dan periode ujian diambil dari kelas terpilih; kelas periode lain dinonaktifkan selama ada pilihan. Detail ujian menampilkan panel **Peserta** (`GET /exams/{id}/participants`: NRP, nama, kelas). Status pengerjaan dan nilai per peserta ditambahkan di M9.
- **Alasan:** ujian dibuat untuk dikerjakan kelas yang sedang berjalan (keputusan pengguna: bukan kelas mendatang); tanpa kelas tidak ada peserta. Memilih kelas bersama info ujian menghindari langkah terpisah, dan menurunkan periode dari kelas mencegah form kosong ketika periode berjalan (mis. semester antara) tidak punya kelas.
- **Alternatif:** modal kelas terpisah di detail ujian (versi awal M8); dibatalkan karena dua langkah dan rawan periode tidak cocok.
- **Konsekuensi:** tanpa perubahan skema. Mengubah FEATURE_SCOPE EXM-4/EXM-4a, SYSTEM_ARCHITECTURE, SYSTEM_FLOW §13.1, UI_DESIGN, DEVELOPMENT_PLAN M8.

### D-49 — Status ujian dari jadwal

- **Keputusan:** status ujian dihitung di frontend dari `starts_at`/`ends_at` terhadap waktu sekarang (diperbarui tiap 30 detik): **Draf** (belum diterbitkan, termasuk yang belum dijadwalkan), lalu untuk ujian terbit **Terjadwal** (belum mulai), **Berlangsung** (mulai ≤ sekarang < selesai), **Selesai**. Status tampil di daftar dan detail ujian, panel **Ujian** di detail kelas dosen (`GET /me/classes/{id}/exams`), dan panel **Ujian berlangsung dan terjadwal** di dashboard dosen (`GET /me/upcoming-exams`: ujian milik dosen yang `ends_at` belum lewat, urut waktu mulai).
- **Alasan:** dosen perlu melihat ujian yang sedang berjalan tanpa membuka satu per satu; jadwal sudah cukup untuk menurunkan status sehingga tidak perlu kolom atau proses latar.
- **Alternatif:** kolom `status` yang diperbarui terjadwal (butuh worker, ditolak §2 CLAUDE.md); status dihitung server (jam klien cukup untuk tampilan; penegakan waktu ujian online tetap di server pada M9).
- **Konsekuensi:** tanpa perubahan skema. Status terbit dan pengerjaan M9 melengkapi status ini; tampilan untuk mahasiswa dibuat di M9. Mengubah FEATURE_SCOPE EXM-8, SYSTEM_ARCHITECTURE, SYSTEM_FLOW §13.1, UI_DESIGN, DEVELOPMENT_PLAN M8.

### D-50 — Penjagaan ruang ujian online

- **Keputusan:** ruang ujian mahasiswa (`/student/exams/:examId/attempt`, tanpa menu aplikasi) menerapkan:
  1. **Layar penuh wajib.** Layar penuh diminta langsung saat mahasiswa menekan **Mulai** atau **Lanjutkan ujian** di detail ujian (Fullscreen API butuh gestur pengguna, jadi diminta di klik itu sebelum memanggil API); tombol "Masuk layar penuh" di ruang ujian hanya cadangan bila halaman dimuat ulang atau browser menolak. Bila keluar dari layar penuh, tab disembunyikan, atau jendela kehilangan fokus (pindah aplikasi, Snipping Tool), soal disembunyikan dan layar terkunci sampai kembali ke layar penuh. Waktu tetap berjalan.
  2. **Pencatatan.** Setiap peralihan dari tidak terkunci ke terkunci, dan setiap PrintScreen terdeteksi, menambah `exam_attempts.violation_count` (`POST /student/attempts/{id}/violations`). Dosen melihat jumlahnya di panel Peserta dan halaman tinjau jawaban. Tidak ada kumpul otomatis karena pelanggaran.
  3. **Anti-salin.** Teks tidak dapat dipilih; `copy`, `cut`, `paste`, klik kanan, seret-lepas, serta Ctrl/Cmd + A/C/P/S/U/V/X dan F12 diblokir. Tempel juga diblokir agar jawaban tidak disalin dari luar.
  4. **Penghalang screenshot.** Clipboard dikosongkan saat tombol PrintScreen terdeteksi; halaman disembunyikan saat dicetak (`print:hidden`).
  5. Browser tanpa Fullscreen API (mis. Safari iPhone) tidak dapat dipakai untuk mengerjakan; pesan meminta komputer/laptop dengan Chrome, Edge, atau Firefox.
- **Alasan:** permintaan pengguna (ujian dikerjakan layar penuh, tidak bisa disalin atau di-screenshot). Penegakan yang mungkin di browser dipakai; batasnya dinyatakan terbuka.
- **Alternatif:** kumpul otomatis setelah N pelanggaran (ditolak pengguna); proctoring kamera (tetap Tidak dikerjakan); aplikasi browser terkunci seperti Safe Exam Browser (di luar stack web).
- **Konsekuensi:** **screenshot tidak dapat dicegah sepenuhnya**: PrintScreen, Snipping Tool, dan kamera ponsel berjalan di luar kendali halaman. Pada pengujian pengguna, membuka alat screenshot membuat browser keluar dari layar penuh sehingga soal tertutup dan kejadiannya tercatat; karena itu watermark nama + NRP (versi awal D-50) dihapus. Pemblokiran keyboard dan klik kanan adalah penghalang, bukan jaminan (alat pengembang tetap dapat dibuka dari menu browser). Kolom baru `exam_attempts.violation_count`. A-19 diperbarui; FEATURE_SCOPE §1.9 (ATT-5) dan §4 diperbarui.

### D-51 — Rincian M9: ujian online dan penilaian tanpa LLM

- **Keputusan:**
  1. **Terbit.** Dosen menekan **Terbitkan** (jadwal wajib dan belum berakhir); ujian yang hanya dicetak cukup tidak diterbitkan. **Batalkan terbit** hanya bila belum ada pengerjaan.
  2. **Mahasiswa** membuka ujian dari **Kelas Saya** (detail kelas berisi ujian kelas itu), menu **Ujian** (semua ujian terbit dari kelasnya), atau dashboard (berlangsung dan akan datang). Mulai hanya di dalam jendela `starts_at`–`ends_at`, sekali; halaman ruang ujian dapat dibuka ulang (lanjutkan) selama batas belum lewat.
  3. **Penilaian otomatis saat dikumpulkan** (nilai manual hanya esai, D-52): PG dan B/S dibandingkan dengan kunci (`key`); isian singkat dinormalisasi (NFKC, huruf kecil, spasi dirapatkan, tanda baca di awal/akhir dibuang) lalu dicocokkan dengan kunci (`exact`) atau jawaban alternatif (`alternative`), tidak cocok → 0 (`exact`); semua esai `needs_review` sampai dinilai dosen (`manual`, M10 menambah usulan LLM).
  4. **Digantikan oleh D-55** (tanpa tombol Terbitkan nilai). Semula: **Terbitkan nilai** hanya untuk ujian yang berisi esai, setelah `ends_at` lewat dan tidak ada jawaban `ungraded`/`needs_review`. Ujian **tanpa esai** tidak perlu diterbitkan: semua jawaban sudah dinilai otomatis saat dikumpulkan, sehingga mahasiswa langsung melihat hasilnya (nilai, skor per soal, kunci) begitu pengerjaannya dikumpulkan atau difinalisasi; yang ditinjau dosen hanya esai. Pengerjaan yang lewat batas difinalisasi saat dibaca, saat terbit nilai, dan saat startup.
  5. **Terkunci:** setelah ada pengerjaan, `PUT /exams/{id}`, ambil ulang soal, batal terbit, dan hapus ujian → 409.
  6. Halaman dosen: panel **Peserta dan nilai** di detail ujian (bukan tab di detail paket seperti rencana awal) dengan pembaruan otomatis tiap 15 detik selama ujian berlangsung, rekap rata-rata/terendah/tertinggi, dan halaman **Tinjau** per mahasiswa.
- **Alasan:** mengikuti rencana M9 (D-46) dengan penyesuaian D-47 (ujian terpisah dari paket soal).
- **Alternatif:** ujian langsung tampil saat dibuat (ditolak pengguna).
- **Konsekuensi:** tanpa batal terbit nilai (nilai yang diubah setelah terbit langsung terlihat). Mengubah FEATURE_SCOPE §1.9–§1.10, SYSTEM_ARCHITECTURE, SYSTEM_FLOW §13.2–§13.3, UI_DESIGN, DATABASE_DESIGN §13 + DBML, DEVELOPMENT_PLAN M9.

### D-52 — Sifat ujian, penilaian hanya esai, dan kunci jawaban opsional

- **Keputusan (2026-12-20, umpan balik pengguna setelah M9 pertama, sebelum di-commit):**
  1. **Sifat ujian berlaku di ruang ujian.** **Tertutup**: penjagaan D-50 penuh (layar penuh langsung saat Mulai/Lanjutkan, soal disembunyikan saat keluar layar penuh atau meninggalkan halaman). **Terbuka**: tanpa layar penuh dan tanpa penutup soal, sehingga mahasiswa boleh membuka materi di tab/aplikasi lain; setiap kali meninggalkan halaman (pindah tab, jendela kehilangan fokus) dan PrintScreen tetap dicatat ke `violation_count` agar terlihat dosen, tetapi mahasiswa tidak diberi tahu (konfirmasi Mulai dan ruang ujian hanya menyebut materi boleh dibuka; jumlah keluar layar hanya ditampilkan di ujian Tertutup). Blokir salin/tempel/klik kanan berlaku untuk keduanya.
  2. **Hanya esai yang wajib ditinjau; nilai semua tipe dapat diubah** (direvisi 2026-12-21, permintaan pengguna; sebelumnya nilai manual hanya esai dan jawaban non-esai → 422). PG, B/S, dan isian singkat langsung tersimpan dari kunci/jawaban alternatif saat dikumpulkan dan tidak perlu ditinjau; esai berstatus `needs_review` sampai dinilai. `PUT /exams/{id}/attempts/{attempt_id}/answers/{answer_id}` menerima semua tipe (status `reviewed`, `method=manual`); umpan balik hanya disimpan untuk esai (non-esai → `null`). Di halaman Tinjau, kartu yang sudah bernilai menampilkan nilai di kanan atas (mis. 8/10) dan umpan balik di bawah pembahasan tanpa input; tombol **Ubah** membuka form Nilai (+ Umpan balik untuk esai) dengan **Simpan nilai** dan **Batal**. Form langsung terbuka hanya untuk esai yang belum dinilai. Alasan: dosen kadang perlu mengoreksi nilai otomatis (mis. jawaban isian benar yang belum tercantum di jawaban alternatif) dan tampilan nilai yang sudah disimpan lebih rapi tanpa input. Alternatif: tetap hanya esai (ditolak pengguna).
  3. **Kunci dan pembahasan opsional.** Kolom `exams.show_answer_key` (default `false`) diatur dosen lewat kotak centang "Tampilkan kunci jawaban dan pembahasan" di pop-up **Buat/Ubah ujian** (`ExamInput.show_answer_key`) dan di pop-up konfirmasi **Terbitkan** (`POST /exams/{id}/publish` dengan `{show_answer_key}`, terisi nilai sebelumnya). Seperti info ujian lain, pilihan ini terkunci setelah ada pengerjaan; detail ujian hanya menampilkannya. Mahasiswa hanya punya **satu halaman hasil** (`/student/exams/:examId/result`, `GET /student/exams/{id}/result`; tombol "Lihat hasil" di detail ujian; judul selalu "Hasil ‹ujian›"). Tanpa kunci, halaman hanya berisi nilai akhir + skor total, lalu per soal **teks soal dan jawaban mahasiswa** saja: tanpa skor per soal, tanda benar/salah, atau umpan balik (respons `answers` memang tidak memuat skor, status, atau umpan balik). Bila diaktifkan, setelah **jadwal ujian berakhir** halaman yang sama berubah menjadi **Kunci dan pembahasan** (respons memuat `answer_key`: skor per soal, opsi benar, kunci/jawaban model, jawaban alternatif, pembahasan, umpan balik esai, tanpa rubrik). Sebelum itu halaman menulis "Kunci jawaban dan pembahasan ditampilkan di halaman ini setelah jadwal ujian berakhir, ‹waktu›"; bila tidak diaktifkan, halaman tetap berisi soal dan jawaban mahasiswa dengan keterangan bahwa dosen tidak membagikannya.
- **Alasan:** ujian terbuka mengizinkan membuka materi, jadi mengunci layar penuh bertentangan dengan sifatnya; pencatatan tetap memberi dosen gambaran. Penilaian non-esai bersifat deterministik dari kunci sehingga peninjauan manual tidak diperlukan. Karena nilai ujian tanpa esai langsung terlihat setelah dikumpulkan (D-51), kunci baru dibuka setelah jadwal berakhir agar tidak bocor ke mahasiswa yang masih mengerjakan.
- **Alternatif:** ujian terbuka tanpa pencatatan sama sekali, atau sifat hanya label naskah (tidak dipilih pengguna); kunci tampil bersamaan dengan nilai (ditolak karena bocor saat ujian masih berlangsung).
- **Konsekuensi:** migration kedua M9 `e2a9d4b7c3f8` (`exams.show_answer_key`); migration M9 pertama sudah diterapkan ke database pengembangan sehingga kolom ditambah lewat revisi baru, bukan menyunting revisi lama. Ujian terbuka tetap tidak dapat mencegah mahasiswa mencari jawaban di internet; itu sesuai sifatnya.

### D-53 — Halaman Penugasan Dosen dan impor kelas

- **Keputusan (2026-12-21, permintaan pengguna):**
  1. Halaman **Mata Kuliah** admin hanya mengelola data mata kuliah: kolom dan modal "Dosen pengampu" dihapus, begitu pula endpoint `/courses/{id}/lecturers`.
  2. Halaman baru **Penugasan Dosen** (`/admin/assignments`) menampilkan semua pasangan dosen–mata kuliah (`user_courses`) beserta jumlah kelasnya, dengan pencarian dan filter mata kuliah; admin menugaskan dosen (pilih mata kuliah lalu dosen aktif yang belum ditugaskan) dan melepas penugasan (konfirmasi menyebut kelas yang ikut terhapus). Endpoint `GET/POST /assignments`, `DELETE /assignments/{id}`.
  3. Dosen mengampu mata kuliah **sejak ditugaskan**, tidak bergantung pada ada atau tidaknya kelas. Membuat kelas lewat form **mensyaratkan** penugasan: pilihan dosen di form kelas hanya dosen aktif yang ditugaskan ke mata kuliah terpilih, dan `POST /classes` untuk dosen yang belum ditugaskan → 400. Penugasan otomatis saat membuat kelas dihapus. Menghapus kelas tidak mengubah penugasan.
  4. **Impor kelas (ADM-9)** dari CSV/JSON dengan kolom `kode_mk`, `nip` (wajib), `tahun`, `semester` (opsional, keduanya diisi atau keduanya kosong = periode sekarang), `hari`, `jam_mulai`, `jam_selesai`, `ruang` (opsional). Berbeda dari form manual, impor **menambahkan penugasan yang belum ada** (pratinjau menandai baris itu "Penugasan baru"). Huruf kelas diberikan otomatis sesuai urutan baris; peserta tidak ikut diimpor (tetap lewat "Tempel daftar NRP").
- **Alasan:** halaman Mata Kuliah cukup berisi data mata kuliah; hubungan dosen–mata kuliah lebih mudah dilihat dan dikelola dalam satu daftar. Mewajibkan penugasan sebelum kelas membuat urutan kerja admin jelas (mata kuliah → penugasan → kelas) dan mencegah dosen mendapat akses mata kuliah tanpa sengaja lewat form kelas. Impor kelas mempercepat penyiapan awal semester.
- **Alternatif:** modal pengampu di halaman Mata Kuliah (ditolak pengguna); pengampu ditentukan dari keberadaan kelas (sempat diterapkan, lalu dibatalkan pengguna); kolom NRP peserta di file impor kelas (tidak dipilih, agar format sederhana).
- **Konsekuensi:** tanpa migration (`user_courses` tetap). `CourseOut.lecturers` tetap dikirim untuk form dan pratinjau impor kelas. Mengimpor file kelas yang sama dua kali membuat kelas baru (huruf berikutnya), karena dua baris yang sama memang berarti dua kelas.

### D-54 — Departemen dan program studi

- **Keputusan (2026-12-21, permintaan pengguna):**
  1. Tabel baru `departments` (kode, nama) dan `study_programs` (departemen, jenjang, nama). Jenjang dibatasi **D3, S.Tr., LJ** (`d3`, `str`, `lj`); M.Tr. ditunda. Label prodi = jenjang + nama, mis. "S.Tr. Teknik Informatika". Data awal: DTIK dengan D3 Teknik Informatika, S.Tr. Teknik Informatika, S.Tr. Teknik Komputer, S.Tr. Sains Data Terapan (seed); admin dapat menambah lewat halaman **Program Studi**.
  2. **Mahasiswa** memiliki program studi dan **dosen** memiliki **departemen** (bukan prodi, karena dosen dapat mengajar di beberapa prodi). Keduanya wajib di form dan impor (`prodi`/`departemen`), dan tersedia sebagai kolom + filter di halaman Mahasiswa dan Dosen. Kolom database boleh NULL agar data lama tidak menggagalkan migrasi; CHECK memastikan prodi hanya pada mahasiswa dan departemen hanya pada dosen.
  2a. **Kelas tidak memiliki kolom program studi.** Karena ada kelas gabungan lintas prodi, program studi kelas **diturunkan dari peserta** (`ClassOut.study_programs`: daftar prodi unik mahasiswa peserta, urut label). Halaman Kelas menampilkan dan memfilter berdasarkan daftar ini, detail kelas menampilkannya di kartu "Program studi" dan kolom prodi di tabel peserta. Kelas tanpa peserta tampil tanpa prodi. Form dan impor kelas tidak memiliki isian prodi.
  3. Isian teks "Program studi" dan "Departemen" di mata kuliah dihapus (kolom `courses.study_program`, `courses.department` di-drop) karena satu mata kuliah dapat diajarkan ke beberapa prodi. Kop naskah ujian mengambil prodi dan departemen dari mahasiswa peserta kelas-kelas ujian (digabung bila lebih dari satu).
  4. Peserta kelas boleh berasal dari prodi mana pun; tab "Pilih mahasiswa" menampilkan label prodi tiap mahasiswa dan pencariannya mencakup prodi. Penamaan dan huruf kelas tidak berubah.
- **Alasan:** prodi dan departemen adalah data master institusi; mengetik manual menimbulkan variasi penulisan dan tidak dapat difilter. Mahasiswa melekat pada satu prodi dan dosen bernaung di departemen; kelas dapat berisi beberapa prodi, sehingga prodi kelas yang disimpan terpisah akan berulang dan bisa tidak cocok dengan pesertanya.
- **Alternatif:** prodi tetap teks di mata kuliah (ditolak pengguna); prodi untuk dosen (ditolak karena dosen lintas prodi); satu prodi wajib per kelas (sempat diterapkan, dibatalkan karena kelas gabungan); beberapa prodi pilihan admin per kelas (tabel penghubung tambahan dan tetap bisa tidak cocok dengan peserta); departemen dosen opsional (tidak dipilih; setiap dosen bernaung di satu departemen dan filter menjadi lengkap); jenjang teks bebas (tidak dipilih agar konsisten).
- **Konsekuensi:** migration `b9e3f1a7c5d2`; semua FK RESTRICT, sehingga departemen yang masih memiliki prodi/dosen dan prodi yang masih memiliki mahasiswa tidak dapat dihapus (409). Teks prodi/departemen mata kuliah yang sudah ada hilang. File impor dosen dan mahasiswa wajib memuat kolom baru.

### D-55 — M10: penilaian esai AI tanpa PoC-3, isian singkat toleran salah ketik, nilai terbit otomatis

- **Keputusan (2026-12-21, permintaan pengguna):**
  1. **PoC-3 dibatalkan.** M10 langsung menerapkan metode PA Salsabilla Azzahra (rujukan utama) tanpa notebook `04_essay_grading.ipynb`. Evaluasi kesesuaian usulan AI dengan nilai dosen (QWK, MAE, akurasi) dipindah ke M11 memakai data nilai yang dikumpulkan selama pemakaian (`exam_answers.ai_score`/`keyword_score` vs nilai akhir dosen).
  2. **Metode penilaian esai.** Pra-proses: huruf kecil dan tanda baca dibuang. **Skor kata kunci** = jumlah kata kunci yang muncul (kata kunci itu sendiri atau salah satu sinonimnya, sebagai kata/frasa utuh) ÷ jumlah kata kunci × 5. ~~Bila **tidak ada** yang muncul, skor akhir 0 dan LLM tidak dipanggil.~~ (dihapus D-56) **Skor LLM** 0–5 lewat `llm.generate_json` (Gemini, D-10/D-26; PA Salsabilla memakai LLaMA), temperature 0, prompt `grade-essay-v1`: skala 0–5 dengan deskripsi (0 kosong/tidak relevan, 1 Sangat Kurang, 2 Kurang, 3 Cukup, 4 Baik, 5 Sangat Baik), contoh few-shot KDD dari PA Salsabilla (Tabel 4.23–4.25, skor 0–5), teks soal, jawaban model, pedoman penskoran, kata kunci yang ditemukan/tidak, dan jawaban mahasiswa (ditandai sebagai data, perintah di dalamnya diabaikan). Keluaran `{score, reason}`; skor di luar 0–5 → diminta ulang sekali lalu gagal. **Skor akhir** = 0,3 · kata kunci + 0,7 · LLM; soal tanpa kata kunci memakai LLM saja; jawaban kosong → 0 tanpa LLM. **Poin usulan** = skor akhir ÷ 5 × bobot soal (2 desimal).
  3. **AI memberi usulan, dosen memutuskan.** Esai tetap `needs_review` sampai dosen menyimpan nilai (form terisi usulan AI) atau menekan **Terima semua usulan AI** per pengerjaan (`method=ai`). Kartu esai menampilkan usulan, skor LLM, skor kata kunci beserta kata kunci yang ditemukan, dan alasan AI. Penilaian berjalan sebagai task latar per pengerjaan setelah dikumpulkan atau difinalisasi (`BackgroundTasks`, sesi sendiri, Semaphore di `llm.py`); halaman Tinjau memuat ulang otomatis selama ada esai yang sedang dinilai. Gagal → status `failed` + `error_message`, tombol **Nilai ulang dengan AI**; dosen tetap dapat menilai manual. Hasil AI hanya ditulis bila jawaban masih `needs_review` tanpa skor AI, sehingga nilai dosen tidak tertimpa. Saat startup, esai yang belum sempat dinilai AI ditandai `failed`.
  4. **Kata kunci esai** (`keywords` JSONB `[{keyword, synonyms[]}]`, maks. 15 kata kunci, 10 sinonim, 100 karakter) mengikuti saran PA Salsabilla (kamus sinonim per kata kunci). Generasi soal esai `gen-C-v5` membuat 3–8 kata kunci dengan sinonim, padanan bahasa, dan singkatan/kepanjangan; dapat diubah di review kandidat dan bank soal (satu baris per kata kunci, sinonim dipisahkan koma), disalin ke soal ujian, dan tercantum di naskah kunci.
  5. **Isian singkat.** `gen-C-v5` mengisi `accepted_answers`: sinonim, istilah Inggris/Indonesia, penulisan lain, dan **kepanjangan singkatan (atau sebaliknya) wajib walaupun lebih dari 3 kata**; batas 3 kata hanya untuk `answer_key`. Hasil dibersihkan (kosong, kembar, dan yang sama dengan kunci dibuang; maks. 10). Penilaian setelah normalisasi (huruf besar/kecil diabaikan): sama dengan kunci → `exact`, sama dengan alternatif → `alternative`; selain itu dihitung jumlah salah ketik (jarak Damerau–Levenshtein OSA: sisip, hapus, ganti, atau tukar dua huruf bersebelahan = 1) terhadap kunci dan semua alternatif. Toleransi = 1 salah ketik per 4 huruf (spasi tidak dihitung), maks. 3; jawaban angka dan jawaban sampai 4 huruf harus persis (direvisi D-56). Dalam toleransi → `approximate` dengan nilai 100 % − 25 % per salah ketik (1 → 75 %, 2 → 50 %, 3 → 25 %); melebihi toleransi → 0.
  6. **Tanpa tombol Terbitkan nilai.** Hasil mahasiswa (nilai, dan kunci/pembahasan bila diaktifkan dan jadwal berakhir, D-52) terlihat otomatis begitu pengerjaannya tidak memiliki jawaban `ungraded`, `needs_review`, atau `failed`. Ujian tanpa esai tetap langsung terlihat setelah dikumpulkan. Kolom `exams.results_published_at` dan `POST /exams/{id}/publish-results` dihapus.
- **Alasan:** pengguna memilih menerapkan langsung metode yang sudah divalidasi di PA Salsabilla (LLM saja QWK 0,9369; dengan kata kunci QWK 0,9256) daripada mengulang eksperimen. Bobot LLM dominan karena LLM paling akurat di PA tersebut; kata kunci menjadi pengaman terhadap jawaban di luar topik. Usulan tetap ditinjau dosen karena belum ada validasi pada soal dan model sendiri. Toleransi salah ketik bertahap lebih adil daripada benar/salah mutlak, tetapi dibatasi panjang jawaban agar istilah pendek yang berbeda tidak dianggap benar. Nilai yang terbit otomatis menghilangkan langkah dosen yang tidak menambah informasi.
- **Alternatif:** PoC-3 dahulu (dibatalkan pengguna); LLM saja tanpa kata kunci (tidak dipilih; pengguna meminta semua yang dilakukan PA Salsabilla); nilai AI langsung final tanpa tinjauan dosen (tidak dipilih); toleransi tetap 3 salah ketik untuk semua panjang (ditolak karena kata 4–5 huruf hampir selalu dianggap benar); tetap memakai tombol Terbitkan nilai (ditolak pengguna).
- **Konsekuensi:** migration `d8c3f5a2e7b1` (`questions.keywords`, `exam_questions.keywords` dengan CHECK esai; `generated_questions.accepted_answers`/`keywords`; `exam_answers.ai_score`, `keyword_score`, `ai_reason`, `prompt_version`, `error_message`; status `failed`; metode `approximate`, `ai`; drop `exams.results_published_at`). Modul baru `app/exams/essay.py`; endpoint `POST /exams/{id}/attempts/{attempt_id}/accept-ai` dan `/ai-grading`. Kualitas usulan AI belum terukur sampai M11. Toleransi salah ketik dapat menerima istilah lain yang ejaannya mirip (mis. "stack" dan "stock"); dosen dapat mengubah nilai (D-52). Nilai yang diubah dosen setelah terlihat langsung berubah di halaman mahasiswa. Mengubah FEATURE_SCOPE, DEVELOPMENT_PLAN §3.10/M10, DATABASE_DESIGN + DBML, SYSTEM_ARCHITECTURE, SYSTEM_FLOW §13, UI_DESIGN, CLAUDE.md.

### D-56 — Revisi D-55: toleransi isian singkat dan kata kunci esai

- **Keputusan (2026-12-21, permintaan pengguna setelah mencoba ujian):**
  1. **Susunan kata isian singkat dihitung 1 kesalahan.** Jumlah kesalahan diambil yang terkecil antara jarak pada urutan kata asli dan jarak setelah kata diurutkan + 1, sehingga "tinggi sama" terhadap "sama tinggi" = 1 kesalahan (75 %) dan "tinggi same" = 2 kesalahan (50 %).
  2. **Jawaban pendek tetap persis.** Toleransi tetap 1 per 4 huruf, maks. 3, sehingga jawaban ≤ 4 huruf harus persis ("enol" terhadap "nol" salah). Jawaban yang memuat angka (mis. "3NF", "IPv4", "12,5") juga harus persis.
  3. **Kata kunci esai toleran salah ketik.** Setiap kata kunci/sinonim dicocokkan dengan setiap jendela kata seukuran di jawaban memakai aturan yang sama (`app/exams/typos.py`), sehingga "mempengaruhi" cocok dengan "memengaruhi".
  4. **LLM selalu menilai.** Aturan PA Salsabilla "tidak ada kata kunci yang cocok → skor 0 tanpa LLM" dihapus; skor akhir tetap 0,3 · kata kunci + 0,7 · LLM. Prompt `grade-essay-v1` diberi catatan bahwa pencocokan kata kunci bersifat harfiah dan konsep berkata lain tetap dinilai dari maknanya.
  5. **Sinonim kata kunci hasil generasi** (`gen-C-v5`) wajib berbeda kata dari kata kuncinya dan memuat ungkapan sehari-hari yang biasa ditulis mahasiswa (mis. "mendatar" untuk "horizontal", "waktu yang sama" untuk "bersamaan").
  6. Jawaban alternatif isian singkat tetap opsional dan jumlahnya mengikuti soal (boleh kosong atau lebih dari satu).
- **Alasan:** pada uji coba, jawaban esai yang benar dengan kata lain mendapat usulan 0 karena tidak ada kata kunci yang cocok secara persis, dan jawaban isian singkat yang benar dengan susunan kata berbeda dinilai 0. Pengguna memilih susunan kata berbeda tetap dipotong dan jawaban pendek tetap harus persis. Nama versi prompt tidak dinaikkan karena M10 belum dirilis.
- **Alternatif:** tetap mengikuti aturan PA Salsabilla (ditolak: usulan 0 untuk jawaban benar); LLM menilai isian singkat (tidak dipilih: menambah panggilan AI dan menghilangkan penilaian instan); susunan kata diabaikan tanpa potongan dan toleransi satu huruf kurang/lebih untuk jawaban 3–4 huruf (dicoba, lalu ditolak pengguna).
- **Konsekuensi:** modul baru `app/exams/typos.py` (dipakai `grading.py` dan `essay.py`); tanpa perubahan skema. Penyimpangan dari PA Salsabilla dicatat sebagai bahan Bab 4 dan ikut dievaluasi di M11. Pengerjaan yang sudah ada dinilai ulang sekali di database dev (jawaban yang sudah dinilai dosen tidak diubah).

### D-57 — Generasi dari materi + topik opsional, bahasa soal, variasi, dan notasi rumus

- **Keputusan (2026-12-21, permintaan pengguna):**
  1. **Sumber generasi.** Form memilih satu **materi** (milik dosen, sudah diproses), lalu **topik** dalam materi itu secara opsional dengan kotak centang (boleh lebih dari satu). Tanpa topik terpilih → semua topik materi itu. `POST /courses/{id}/generations` menerima `material_id` dan `topic_ids` (opsional); materi di luar mata kuliah/milik dosen lain → 422, topik yang bukan topik efektif materi itu → 422, tanpa chunk → 422. `params` = `{"material_id", "topic_ids"}` (tanpa migration). Retrieval hanya mengambil chunk dari segmen materi itu (dan topik efektif terpilih bila ada); topik kandidat = topik efektif chunk sumbernya. Daftar riwayat dan layar review menampilkan materi dan topik ("Semua topik" bila kosong). Materi dikunci (409) selama generasi atas materi itu berjalan.
  2. **Variasi.** Chunk dipilih **acak** (`ORDER BY random()`), chunk yang sudah dipakai batch sebelumnya pada generasi yang sama diletakkan paling belakang; urutan `used_count`/`last_used_at` dihapus karena membuat generasi ulang setelah soal ditolak/dihapus memakai chunk yang sama. Temperature generasi 0,2 → **0,7**. Prompt meminta fakta/konsep dipilih acak dan merata dari seluruh konteks. Daftar soal yang sudah ada (D-44) tetap dipakai untuk mencegah duplikat.
  3. **Prompt `gen-C-v6`** = `gen-C-v5` + aturan bahasa (kalimat pendek dan langsung seperti dosen menulis soal, kata umum, tanpa ungkapan kaku khas AI) + aturan isian singkat (utamakan soal dengan jawaban pasti sehingga jawaban lain otomatis salah; soal yang butuh jawaban alternatif hanya bila konteks tidak memungkinkan; `accepted_answers` opsional, boleh kosong atau lebih dari satu) + notasi rumus teks (pangkat `^`: `10^2`, `x^{n+1}`; indeks `_`: `v_0`, `v_{maks}`; simbol Unicode; tanpa LaTeX).
  4. **Tampilan rumus.** Notasi `^`/`_` ditampilkan sebagai pangkat dan indeks (`<sup>`/`<sub>`) di semua tampilan soal (bank soal, review generasi, paket soal, ujian, ruang ujian, hasil) lewat `shared/MathText.tsx` (tanpa `dangerouslySetInnerHTML`), dan sebagai superscript/subscript di naskah DOCX/PDF. Aturan: `^{…}`/`_{…}` atau `^` diikuti angka (boleh bertanda dan desimal) atau satu huruf, `_` diikuti tepat satu huruf/angka; harus menempel pada huruf, angka, atau kurung tutup, sehingga `nama_tabel` dan `a ^ b` tidak berubah. Teks tetap disimpan apa adanya; form soal memberi petunjuk notasi.
- **Alasan:** dosen ingin membatasi soal pada satu materi dan memilih beberapa topik sekaligus; soal hasil generasi sering terasa kaku dan sulit dipahami; isian singkat dengan banyak kemungkinan jawaban sulit dinilai otomatis; generasi ulang menghasilkan soal yang mirip; rumus fisika seperti `10^2` sulit dibaca sebagai teks.
- **Alternatif:** KaTeX/LaTeX (ditolak: perlu dependency dan `dangerouslySetInnerHTML`, serta naskah DOCX tidak dapat memakainya); mengingat soal yang dihapus untuk dihindari (ditolak: perlu tabel baru); temperature tetap rendah (ditolak: variasi kurang).
- **Konsekuensi:** menggantikan D-45 butir 1–2 (dan bagian D-43 tentang filter materi). Temperature lebih tinggi dapat sedikit menambah soal yang lolos dengan kesalahan; tetap disaring validasi dan review dosen. Penggunaan chunk (`used_count`) tetap dicatat saat soal diterima tetapi tidak lagi memengaruhi urutan. Tanpa perubahan skema. Mengubah FEATURE_SCOPE GEN-1, SYSTEM_ARCHITECTURE §9.1–9.2, SYSTEM_FLOW §8–9, DATABASE_DESIGN (`params`), UI_DESIGN, CLAUDE.md.

### D-58 — Isian singkat berangka dengan satuan dan soal yang lebih langsung

- **Keputusan (2026-12-21, permintaan pengguna):**
  1. **Prompt `gen-C-v7`** = `gen-C-v6` + aturan: persamaan ditulis langsung di soal (mis. "h = 20t − 5t^2"), bukan dijelaskan dengan kalimat; kata tanya sesuai jenis jawaban ("berapa" hanya untuk angka); jawaban angka: LLM mengisi angka di `answer_key` dan satuannya di field keluaran baru `unit` (tanpa menulis petunjuk satuan di soal); desimal memakai koma; alternatif tidak boleh berupa tambahan kata/satuan yang tidak masuk akal.
  2a. **Petunjuk satuan ditambahkan server** (`rules.apply_unit`, sebelum validasi), untuk isian singkat yang kuncinya angka dan (`unit` terisi atau soal menanyakan "berapa"); satuan diambil dari `unit` atau dari teks setelah angka di kunci: (a) satuan yang dapat diketik biasa (huruf ASCII dengan `/`, mis. m, s, kg, N, m/s, km/jam) → soal diakhiri "(tulis beserta satuannya)" dan kunci "angka satuan" ("3 s"); (b) satuan berpangkat atau bersimbol khusus (m/s^2, m^2, °C) → soal diakhiri "(dalam m/s^2)" (bila belum ada) dan kunci hanya angka; (c) tanpa satuan → tidak diubah. Petunjuk satuan lama di akhir soal diganti. Pada kasus (a), jawaban alternatif yang berupa angka tanpa satuan dibuang, karena jawaban tanpa satuan dinilai salah.
  2b. **Isian singkat tidak berjawaban rumus atau simbol**: prompt melarang soal isian singkat yang jawabannya rumus/ekspresi atau memuat huruf Yunani, pangkat, akar, derajat, atau fungsi trigonometri, baik sebagai simbol maupun dieja (konsep seperti itu dibuat sebagai pilihan ganda atau esai). Kandidat yang kuncinya memuat karakter di luar keyboard (ASCII yang dapat dicetak), `^`, atau kata seperti sin/cos/tan/log/akar/sqrt/theta/pi/derajat dibuang ("kunci berupa rumus atau simbol") dan diganti (D-59); jawaban alternatif yang memuat karakter di luar keyboard dibuang.
  2d. **Isian singkat tanpa kata tanya terbuka**: soal isian singkat yang memakai "bagaimana", "mengapa", atau "kenapa" dilarang di prompt dan dibuang lalu diganti, karena jawabannya bisa bermacam-macam (cocok untuk esai).
  2c. **Kunci jawaban berbeda dalam satu generasi**: kandidat isian singkat atau pilihan ganda (isi pilihan benar) yang kuncinya sama dengan kandidat lain di generasi yang sama (huruf besar/kecil dan tanda baca diabaikan) dibuang ("kunci jawaban sama dengan soal lain") dan diganti; kunci berupa angka dikecualikan.
  2. **Validasi generasi** (kandidat dibuang dan dicatat): isian singkat yang menanyakan "berapa" tetapi kuncinya tanpa angka; soal yang meminta "satuan…)" tetapi kuncinya tidak berupa angka diikuti satuan.
  3. **Penilaian isian singkat**: sebelum dibandingkan, koma desimal di antara angka disamakan dengan titik (2,5 = 2.5) dan spasi antara angka dan satuan diabaikan (24 m = 24m). Jawaban yang memuat angka tetap harus persis (D-56), sehingga jawaban tanpa satuan ("24") atau dengan satuan lain ("24 s") untuk kunci "24 m" bernilai 0.
- **Alasan:** soal hitungan yang dijelaskan dengan kalimat sulit dipahami; soal "berapa" dengan kunci berupa kata (mis. "positif") membingungkan; satuan perlu ditulis mahasiswa bila diminta, tetapi satuan berpangkat sulit diketik sehingga cukup ditulis di soal.
- **Alternatif:** menilai angka tanpa satuan dengan potongan (ditolak pengguna: tanpa satuan berarti salah); meminta mahasiswa mengetik satuan berpangkat (ditolak: sulit diketik).
- **Konsekuensi:** kandidat yang melanggar dibuang sehingga jumlah soal yang dibuat dapat kurang dari yang diminta (dicatat di ringkasan generasi). Tanpa perubahan skema.

### D-59 — Jumlah soal hasil generasi sesuai permintaan

- **Keputusan (2026-12-21, permintaan pengguna):** kandidat yang dibuang validasi (termasuk mirip soal yang sudah ada) **diganti** dalam generasi yang sama: setelah batch awal (per 5 soal), task latar meminta lagi sebanyak kekurangannya (≤ 5 per panggilan, chunk yang belum dipakai didahulukan) sampai jumlah soal sesuai permintaan. Panggilan tambahan dibatasi `EXTRA_ROUNDS` = 3 agar biaya dan waktu tetap terkendali. Bila jumlah terpenuhi, `error_message` kosong (kandidat yang dibuang tidak dilaporkan; keluaran mentah tetap di `raw_output`). Ringkasan "n dari m soal dibuat … kandidat dibuang …" hanya muncul bila jumlah tetap kurang setelah semua putaran (mis. materi terlalu sedikit atau layanan AI gagal).
- **Alasan:** dosen meminta jumlah soal tertentu dan tidak ingin melihat soal kurang karena kandidat dibuang.
- **Alternatif:** tanpa batas putaran (ditolak: dapat berulang tanpa akhir bila konteks habis); meminta soal berlebih di awal (ditolak: boros token dan sulit mengatur urutan).
- **Konsekuensi:** waktu generasi bertambah bila ada kandidat yang dibuang; `context.batch` dapat lebih dari jumlah batch awal. Mengubah SYSTEM_ARCHITECTURE §9.1.

### D-60 — Variasi soal: rotasi chunk dan pembagian konteks per soal

- **Keputusan (2026-12-21, permintaan pengguna):**
  1. **Rotasi chunk.** Kolom baru `material_chunks.last_sampled_at` diisi saat chunk dimasukkan ke prompt generasi. Retrieval mengurutkan chunk yang sudah dipakai batch ini paling belakang, lalu `last_sampled_at ASC NULLS FIRST`, lalu acak; jadi generasi berikutnya memakai chunk yang paling lama tidak dipakai, dan seluruh chunk materi terpakai bergiliran. Catatan ini tidak hilang saat riwayat generasi dihapus.
  2. **Pembagian konteks per soal.** Prompt memuat bagian PEMBAGIAN KONTEKS: soal ke-i diarahkan ke nomor konteks tertentu (permutasi acak, berbeda untuk tiap soal dalam batch) dan diminta mengambil fakta yang khas dari konteks itu, bukan gagasan umum yang muncul di banyak bagian materi.
  3. **Soal hitungan dengan angka baru diutamakan.** Bila konteks yang ditugaskan memuat rumus, contoh soal, atau pembahasan perhitungan, prompt meminta soal hitungan sejenis dengan angka baru (konstanta baku seperti g boleh sama). Server membuang kandidat yang memuat ≥ 2 angka di teks soal dan semuanya ada di chunk sumber ("angka disalin dari contoh di materi"; angka pada nama variabel seperti `v0` dan pangkat diabaikan), lalu menggantinya (D-59).
- **Alasan:** pada materi "Kinematika 2" (20 chunk, 8 di antaranya menyebut GLB), lima chunk acak hampir selalu memuat GLB dan LLM cenderung memilih fakta yang paling menonjol, sehingga soal "jenis gerak pada sumbu x = GLB" muncul berulang. Riwayat generasi yang dihapus juga menghapus daftar soal yang sudah ada (D-44), sehingga sistem tidak lagi "ingat" soal sebelumnya.
- **Alternatif:** menyimpan teks soal dari generasi yang dihapus (ditolak: perlu tabel baru); hanya acak murni (D-57; terbukti kurang); memakai `used_count` (hanya bertambah untuk soal yang diterima).
- **Konsekuensi:** migration `e4a7c2f9b1d3`. Dosen sebaiknya menolak soal (bukan menghapus riwayat) agar soal tersebut tetap masuk daftar soal yang sudah ada. Melengkapi D-57 butir 2.

### D-61 — Rantai cadangan model dan API key LLM

- **Keputusan (2026-12-21, permintaan pengguna):**
  1. **Konfigurasi.** `LLM_MODEL` diganti `LLM_MODELS` (daftar model dipisah koma, urut dari yang terbaik) dan `LLM_GRADING_MODELS` (rantai penilaian esai; kosong = `LLM_MODELS`). `LLM_API_KEY_2` opsional sebagai key cadangan (proyek/akun Google lain, sehingga kuotanya terpisah). Awal pemakaian memakai free tier; daftar model bawaan di `.env.example`.
  2. **Urutan cadangan.** Pasangan dicoba berurutan: model 1 + key 1, model 1 + key 2, model 2 + key 1, model 2 + key 2, dan seterusnya. Setiap panggilan mulai dari pasangan terbaik yang tidak diblokir, jadi begitu kuota model terbaik pulih, panggilan kembali memakainya.
  3. **Pemblokiran.** 429 memblokir pasangan itu di memori proses: kuota per menit selama `retryDelay` dari respons (+1 detik; bawaan 60 detik), kuota harian sampai tengah malam waktu Pasifik (waktu reset Gemini). 403/404 (model tidak tersedia untuk key itu) diblokir sampai reset harian. 5xx (mis. 503 "model sedang sibuk") dan galat jaringan memblokir pasangan itu 10 menit lalu langsung pindah ke pasangan berikutnya, menggantikan retry 30 × n detik pada model yang sama (D-32) yang membuat generasi tampak menggantung beberapa menit. Blokir 10 menit mencegah setiap batch mencoba lagi model yang sibuk, karena permintaan yang gagal tetap dapat terhitung ke kuota harian model itu. Bila semua pasangan diblokir: tunggu bila pasangan terdekat terbuka ≤ 90 detik, selain itu `LLMUnavailable` ("semua model sedang tidak tersedia") sehingga tugas berstatus `failed` dan dapat diulang.
  4. **Penilaian esai** memakai rantai Flash Lite (kuota harian besar) karena volumenya paling tinggi saat pekan ujian; segmentasi, deskripsi gambar, dan generasi memakai rantai penuh. Model yang benar-benar menjawab dicatat: `question_generations.llm_model` (gabungan model semua batch) dan kolom baru `exam_answers.ai_model`.
- **Alasan:** kuota free tier Gemini per proyek per model kecil untuk model terbaik (± 20 permintaan/hari) dan besar untuk Flash Lite (± 500/hari); perkiraan kasar 30 dosen × 5 mata kuliah × 12 materi membutuhkan ± 5.400 panggilan segmentasi, ± 10.000 generasi, dan ± 90.000 penilaian esai per semester. Rantai cadangan memakai seluruh kuota yang ada tanpa mengorbankan mutu ketika model terbaik masih tersedia.
- **Alternatif:** satu model tetap (kuota cepat habis); satu key per fitur (kuota tetap tidak cukup dan pengaturannya lebih rumit); provider lain sebagai cadangan (melanggar satu provider di `llm.py`); menyimpan status blokir di DB (tidak perlu untuk satu proses uvicorn, A-11).
- **Konsekuensi:** migration `f1b6d8a3c5e2` (`exam_answers.ai_model`). Status blokir hilang saat server restart (pasangan dicoba lagi dan diblokir ulang bila masih habis). Hasil dapat berbeda mutunya bergantung model yang menjawab; evaluasi M11 perlu mengelompokkan menurut `ai_model`. Free tier tidak cukup untuk beban penuh di atas; untuk pemakaian nyata perlu tier berbayar. Ketentuan Google tentang pemakaian beberapa akun perlu diperhatikan.

### D-62 — Jenis soal hitungan dan konsep seimbang

- **Keputusan (2026-12-21, permintaan pengguna):** PEMBAGIAN KONTEKS memberi tiap soal jenis `hitungan` atau `konsep`. Dalam satu batch jumlahnya seimbang (n/2 masing-masing; bila ganjil, sisa satu diundi) dan urutannya acak. Jenis hitungan: soal perhitungan dengan angka baru (aturan angka baru D-60 tetap berlaku); bila konteks tidak memuat rumus/prosedur, LLM membuat soal konsep. Jenis konsep: pemahaman tanpa perhitungan (pengertian, ciri, sebab-akibat, perbandingan, penerapan sehari-hari). Prompt `gen-C-v8`.
- **Alasan:** aturan D-60 butir 3 ("utamakan soal hitungan bila konteks memuat rumus") membuat hampir semua soal materi fisika menjadi soal hitungan karena hampir setiap chunk memuat rumus.
- **Alternatif:** pilihan proporsi hitungan di form generasi (ditolak: menambah input; dapat ditambahkan bila diminta); memeriksa jenis soal di server (sulit diandalkan untuk PG dan esai).
- **Tambahan (2026-12-21, permintaan pengguna):** **esai selalu jenis konsep** (prompt `gen-C-v9`): pertanyaan, jawaban model, dan kata kunci tidak memuat rumus, persamaan, atau simbol karena jawaban esai diketik dengan keyboard biasa. Server membuang kandidat esai yang teks soalnya memuat `=` atau `^`, atau kata kuncinya memuat `=`/`^` atau karakter di luar keyboard ("esai memuat rumus atau simbol"), lalu menggantinya (D-59).
- **Konsekuensi:** menggantikan D-60 butir 3. Materi tanpa rumus tetap menghasilkan soal konsep.

### D-63 — Perombakan UI/UX dan hapus massal di semua CRUD

- **Keputusan (2026-12-21, permintaan pengguna):** (1) design system semantik: token warna `fg`/`canvas`/`surface`/`line` menggantikan pemakaian langsung `neutral-*`, kelas tipografi diganti nama berdasarkan peran (`type-page-title`, `type-section-title`, `type-item-title`, `type-label`, `type-caption`, dst.), token gerak; (2) pola halaman seragam: `Page`, `PageHeader` dengan breadcrumb dan baris meta, `Section`, `FormSection` untuk hierarki form (mis. ganti kata sandi: "Kata sandi saat ini" → "Kata sandi baru"), `DetailList`; satu aksi primer per header, aksi sekunder dan hapus di menu **Lainnya**/⋯; (3) navigasi berkelompok dan kartu konteks mata kuliah di sidebar; (4) **hapus massal untuk semua daftar CRUD** (kotak centang selalu tampil + bilah pilihan) dan konfirmasi dua tingkat: biasa (daftar dampak) dan data penting (kotak bahaya + ketik HAPUS) untuk mata kuliah, kelas, pengguna, materi, penugasan yang masih punya kelas, topik yang masih dipakai materi, serta penghapusan massal ≥ 5 item; (5) teks antarmuka dipersingkat dan memakai istilah baku (glosarium UI_DESIGN §9.6). Rincian di UI_DESIGN §6–§9.
- **Alasan:** pengguna meminta UX yang sangat jelas dengan hierarki informasi kuat, navigasi mudah, peringatan saat menghapus data penting, hapus massal di semua CRUD, penjelasan seperlunya, dan animasi halus.
- **Alternatif:** endpoint hapus massal baru untuk setiap entitas (ditolak: menambah kode backend dan tes untuk 10 entitas, sementara volume data per penghapusan kecil); mode "Pilih" terpisah seperti D-41 (ditolak: satu langkah tambahan, kotak centang yang selalu tampil lebih mudah ditemukan).
- **Konsekuensi:** tanpa perubahan API, skema, atau dependency. Hapus massal entitas tanpa endpoint massal memanggil `DELETE` satu per satu dari browser (`deleteEach`); setiap item tetap melewati pemeriksaan backend (409/akses), kegagalan dilaporkan per item, dan penghapusan tidak atomik (item yang sudah terhapus tidak dikembalikan bila item berikutnya gagal). Materi, topik, dan soal tetap memakai endpoint massalnya. Nama kelas tipografi lama tidak berlaku lagi. Tombol "Pilih" D-41 diganti kotak centang (dikembalikan oleh D-64). Kartu konteks mata kuliah di sidebar dihapus oleh D-64.

### D-64 — Mode Pilih, konfirmasi keluar, dan Beranda informatif

- **Keputusan (2026-12-21, permintaan pengguna):** (1) pilih massal memakai tombol **Pilih** di bilah atas setiap daftar CRUD; kotak centang baris dan header hanya tampil dalam mode pilih, dan tombol itu berganti di tempat menjadi "n dipilih", tombol hapus merah, dan **Batal** dengan tinggi yang sama (`SelectionControls`); `Batal` atau hapus yang selesai keluar dari mode pilih; (2) **Keluar** meminta konfirmasi ("Keluar dari akun?"); (3) sidebar mata kuliah tidak lagi menampilkan kartu konteks (kode + nama); informasi mata kuliah hanya di Ringkasan; (4) Beranda dan Ringkasan menampilkan informasi yang berguna: admin (jumlah pengguna/mata kuliah/kelas aktif, periode akademik, struktur akademik, dan daftar **Perlu perhatian**: mata kuliah tanpa dosen, kelas aktif tanpa peserta, mahasiswa tanpa kelas aktif, pengguna belum mengganti kata sandi, akun nonaktif), dosen (mata kuliah, kelas aktif + mahasiswa, bank soal + soal AI + paket soal, ujian per status, daftar **Perlu tindakan**: esai yang perlu dinilai, hasil generasi yang belum ditinjau, materi gagal/diproses, generasi berjalan), Ringkasan mata kuliah (statistik yang sama untuk satu mata kuliah, komposisi bank soal per tipe dan kesulitan, kelas), mahasiswa (ujian yang dapat dikerjakan, ujian mendatang, rata-rata nilai, kelas aktif, nilai terbaru); (5) **tata letak stabil**: bilah atas, tombol header, dan kerangka panel tetap ada saat loading/kosong/galat/mode pilih; kartu statistik menampilkan "–" saat memuat; bilah "belum disimpan" paket soal melayang di bawah layar; tombol AI di layar tinjau pindah ke header.
- **Alasan:** kotak centang yang selalu tampil membuat tabel ramai untuk tugas yang jarang dilakukan; keluar tanpa konfirmasi mudah tertekan; kartu konteks mengulang informasi yang sudah ada di breadcrumb dan Ringkasan; Beranda sebelumnya hanya berisi angka total tanpa menunjukkan apa yang perlu dikerjakan; elemen yang muncul/hilang saat state berubah menggeser tata letak.
- **Alternatif:** menghitung ringkasan dosen di browser dari endpoint daftar yang ada (ditolak: belasan permintaan per mata kuliah); endpoint ringkasan mahasiswa (tidak perlu: daftar ujian mahasiswa sudah memuat semua data yang dibutuhkan).
- **Konsekuensi:** endpoint baru `GET /me/summary` dan `GET /me/courses/{id}/summary` (modul `academic/dashboard.py`, hanya dosen, data dibatasi pada mata kuliah yang diampu dan milik dosen), `GET /admin/summary` mendapat tujuh hitungan baru; tanpa perubahan skema atau dependency. Menggantikan butir (3) dan pilihan kotak centang pada butir (4) D-63.

### D-65 — Impor program studi

- **Keputusan (2026-12-23, permintaan pengguna):** panel Program studi mendapat tombol **Impor** dengan pola yang sama seperti impor lain (ADM-9): kolom `departemen` (kode atau nama), `jenjang` (D3, S.Tr./D4/Sarjana Terapan, LJ/Lanjut Jenjang), `nama`; pratinjau per baris, baris valid dibuat dan baris bermasalah dilaporkan; endpoint `POST /study-programs/import`. Departemen dan program studi tetap dalam satu halaman, dan departemen tidak diimpor.
- **Alasan:** program studi cukup banyak per kampus sehingga mengisi satu per satu lambat; departemen hanya sedikit sehingga form sudah cukup, dan isinya terlalu sedikit untuk halaman sendiri.
- **Alternatif:** memisah halaman Departemen dan Program Studi (ditolak pengguna); impor departemen juga (ditolak pengguna: tidak perlu).
- **Konsekuensi:** endpoint baru tanpa perubahan skema atau dependency.

### D-66 — Istilah UI, Pengampu Mata Kuliah, dan tabel responsif

- **Keputusan (2026-12-23, permintaan pengguna setelah uji admin):** (1) bahasa UI formal dan umum; istilah Inggris yang lebih lazim di kampus dipakai apa adanya dan bentuk berimbuhan memakai tanda hubung: Dashboard, Login/Logout, Password, Upload (di-upload), Download, Import (di-import), Edit, Review (di-review), Preview; selain itu bahasa Indonesia; teks halaman login menjelaskan tiga fitur utama (**digantikan oleh D-67**); (2) halaman Penugasan Dosen menjadi **Pengampu Mata Kuliah** (tombol Tambah pengampu, aksi Hapus pengampu); route `/admin/assignments` dan API tidak berubah; (3) tombol Logout berwarna merah dan konfirmasinya memakai nada bahaya; (4) Profil hanya menampilkan data akun dan tombol **Ganti password** yang membuka `/change-password` (tombol Batal kembali ke Profil, berhasil → Profil dengan pesan sukses); halaman ganti password awal memakai tombol **Logout** dengan konfirmasi; tombol disejajarkan dalam satu baris di bawah form; (5) tabel tanpa gulir horizontal: di layar < 768 px baris menjadi kartu berlabel, teks panjang turun ke bawah atau dipotong "…" dengan tooltip; tabel modal impor hanya bergulir vertikal (**digantikan oleh D-67**); (6) semua tabel berpaginasi 10 baris.
- **Alasan:** hasil uji admin: istilah terjemahan seperti "kata sandi"/"unggah" kurang lazim dibanding istilah aslinya, "Penugasan Dosen" tidak menggambarkan hubungan dosen yang mengampu mata kuliah, gulir horizontal di HP menyulitkan, dan daftar panjang tanpa batas.
- **Alternatif:** tabel tetap bergulir horizontal di HP (ditolak pengguna); menyembunyikan kolom sekunder di HP (ditolak: informasi hilang); nama "Dosen Pengampu" atau "Pengampuan" (pengguna memilih Pengampu Mata Kuliah).
- **Konsekuensi:** tanpa perubahan API, skema, atau dependency. Menggantikan glosarium D-63 (kata sandi, masuk/keluar, Beranda, tinjau, unggah, impor). `Table` mengisi `data-label` sel dari judul kolom; komponen baru `usePaged` (`shared/Pagination.tsx`) dan `lib/truncateTitles.ts`.

### D-67 — Latar halaman login, batas panjang input, dan tabel impor

- **Keputusan (2026-12-23, permintaan pengguna):** (1) halaman login memakai foto gedung PENS (`client/src/assets/login-background.webp`, 1200×800, ±90 KB) sebagai latar penuh, diperbesar sedikit dan di-blur 3 px, ditutup gradasi biru gelap (`primary-900`) agar teks putih di panel kiri dan kartu login putih mudah dibaca; halaman ganti password tidak berubah. Teks login dibuat umum untuk semua peran: judul "Soal ujian dari materi kuliah." dan tiga poin "Soal ujian disusun dari materi kuliah.", "Setiap soal buatan AI diperiksa dosen sebelum dipakai.", "Ujian online dengan penilaian otomatis."; (2) setiap input teks punya batas panjang: nama orang 100, NIP/NRP 30, email 254, password 8–128, kode mata kuliah/departemen 20, nama dan judul 255, ruang 50, deskripsi 1000, petunjuk ujian 2000, deskripsi paket soal 2000, teks soal 5000, pilihan jawaban 1000, jawaban model/rubrik/pembahasan 3000, umpan balik 2000, pencarian 200, daftar NRP tempel 20000 karakter. Batas ditegakkan di API lewat Pydantic `max_length` (`server/app/limits.py`, 422 bila dilanggar) dan di form lewat `maxLength` (`client/src/lib/limits.ts`; textarea soal menampilkan penghitung setelah 80 % batas). Pada impor, baris yang melewati batas tidak menggagalkan file: baris dilewati dengan alasan `too_long` ("Teks terlalu panjang …"); sel impor juga dibatasi 1000 karakter sebagai penjaga; (3) tabel di modal impor boleh bergulir horizontal, setiap baris tetap satu baris (tanpa turun ke bawah) dan nilai panjang dipotong "…" dengan tooltip; tabel tidak bergulir vertikal, tetapi berpaginasi 5 baris agar modal tidak meluap di layar laptop.
- **Alasan:** latar putih polos kurang menarik dan teks D-66 terkesan hanya untuk dosen; input tanpa batas memungkinkan data sangat panjang yang merusak tampilan dan naskah; tabel impor berisi banyak kolom sehingga tampilan kartu/turun baris membuat pratinjau sulit dibandingkan antarbaris.
- **Alternatif:** batas di kolom database (`VARCHAR(n)`) (ditolak: perlu migration untuk aturan tampilan; batas cukup di API); menolak seluruh file impor bila ada sel kepanjangan (ditolak: tidak konsisten dengan alasan baris dilewati lainnya); latar tanpa blur (ditolak: teks sulit dibaca).
- **Konsekuensi:** tanpa perubahan skema atau dependency. `Table` mendapat prop `scroll` (tanpa tampilan kartu, `whitespace-nowrap`); logo ditempatkan di dalam kartu login (latar putih) agar tetap jelas di atas foto; `Badge` menerima `className`. Data lama yang melebihi batas tetap tersimpan, tetapi harus dipersingkat saat diedit.

## 3. Asumsi yang belum dikonfirmasi

Asumsi ini dipilih dengan prinsip "paling sederhana yang masuk akal". Koreksi cukup mengubah entri ini dan dokumen yang disebut.

| ID | Asumsi | Jika salah | Dokumen terdampak |
|---|---|---|---|
| A-01 | Tenggat PA belum diketahui; rencana memakai milestone tanpa tanggal | Atur ulang urutan/pemotongan | DEVELOPMENT_PLAN |
| A-02 | **Dikonfirmasi (D-26):** provider LLM Google Gemini (ada API embedding, JSON terstruktur, free tier) | Ganti isi `llm.py`, variabel env; periksa A-04 | D-10, SYSTEM_ARCHITECTURE |
| A-03 | Nama model LLM dan embedding hanya di environment, tidak ditulis di dokumen | — | — |
| A-04 | **Tidak berlaku (D-33):** sistem tanpa embedding. Hasil PoC-2: dimensi 768, `gemini-embedding-001` | — | — |
| A-06 | Satu permintaan generasi = satu topik + satu tipe + satu kesulitan; 1–10 soal (D-45; CHECK DB tetap 1–20) | Pindahkan tipe/kesulitan ke `generated_questions`; ubah CHECK | DATABASE_DESIGN §5.10 |
| A-07 | Masa berlaku token 8 jam cukup | Ubah `JWT_EXPIRE_MINUTES` | D-05 |
| A-08 | Hanya dokumen berbasis teks; tanpa OCR dan tabel kompleks. Gambar dideskripsikan LLM (D-32) | Tambah OCR sebagai fitur baru | FEATURE_SCOPE §4 |
| A-09 | Batas unggah 20 MB per file | Ubah konfigurasi | FEATURE_SCOPE |
| A-10 | Dosen pembimbing menerima revisi proposal (stack lebih sederhana, ujian ditunda) | Diskusikan sebelum M4; lihat §4 | PROJECT_AUDIT |
| A-11 | Satu proses uvicorn cukup untuk demo/sidang | Naik ke poller DB (D-06) | SYSTEM_ARCHITECTURE |
| A-12 | Demo dijalankan di satu mesin dengan Docker Compose, tanpa HTTPS | Tambahkan reverse proxy/TLS | D-20 |
| A-13 | **Digantikan oleh D-32:** chunk 350 token, overlap kalimat utuh ≤ 50 token (D-29), tidak melewati batas segmen | Ubah parameter | SYSTEM_ARCHITECTURE |
| A-14 | `used_count` bertambah per soal yang diterima (bukan per generasi), hanya pada chunk sumbernya (D-43) | Ubah sekali per generasi | DATABASE_DESIGN §12.3 |
| A-15 | Akun admin dibuat lewat seed/skrip, bukan API | Tambah endpoint terbatas | FEATURE_SCOPE §1.1 |
| A-16 | **Digantikan oleh D-27:** dokumen materi berbahasa Indonesia (dan istilah Inggris teknis); prompt berbahasa Indonesia | Sesuaikan prompt | SYSTEM_ARCHITECTURE |
| A-17 | **Tidak berlaku (D-55, PoC-3 dibatalkan).** Data uji PoC-3: jawaban esai nyata/sukarelawan untuk soal bank sendiri dengan label emas dosen, dan dataset PA Salsabilla bila diizinkan pemiliknya (pengguna akan menghubungi) | Jawaban semi-sintetis berlabel manusia; dicatat sebagai keterbatasan | DEVELOPMENT_PLAN §3.10 |
| A-18 | Nama kampus, alamat, dan logo sama untuk seluruh aplikasi dan tetap di kode; program studi dan departemen diisi admin per mata kuliah | Pindahkan kop ke pengaturan | FEATURE_SCOPE §1.8 |
| A-19 | Satu pengerjaan per mahasiswa per ujian; pengawasan terbatas pada penjagaan browser D-50 (layar penuh, deteksi pindah tab, anti-salin), tanpa proctoring kamera | Tambah fitur baru | FEATURE_SCOPE §1.9 |

## 4. Dampak ke proposal (untuk revisi)

Proposal **tidak diubah** pada tahap ini. Bagian berikut berbeda dari sistem yang dibangun dan perlu direvisi atau diberi catatan.

| Bagian proposal | Isi proposal | Sistem final | Saran |
|---|---|---|---|
| 3.2.2 Arsitektur | Next.js, NestJS, Worker Python, Redis Queue, MinIO/S3, Qdrant, LangChain, "Message Broker" | Vite+React, FastAPI monolit, `BackgroundTasks`, disk lokal, PostgreSQL tanpa vektor, SDK langsung | Revisi gambar dan teks; alasan: kesederhanaan, satu bahasa, skala |
| 3.2.2 / 3.2.3 | Qdrant dan "pgvector pada kolom chunk" muncul bersamaan; embedding chunk | Tanpa embedding dan vector database; retrieval berdasarkan topik hasil segmentasi (D-33) | Hapus Qdrant, pgvector, dan tahap embedding; jelaskan retrieval berbasis topik dan hasil PoC-2 (`topic` = `topic_vector`) sebagai alasan |
| 3.2.1 Tabel 3.2 | Kinerja/skalabilitas "vector database" | Tidak ada vector database | Hapus klaim |
| 3.2.3 Sequence Gambar 3.2/3.3 | Message Broker, Worker, LangChain, Object Storage | API menjalankan task latar; langsung SDK | Perbarui diagram |
| 3.2.4 ERD (Gambar 3.5) | `user_courses`, `course_classes`, `topic_excerpts`, kolom hitung (`topic_count`, `excerpt_count`, `question_count`, `total_*`) | 13 tabel: `material_segments`, `material_chunks`; tanpa kolom turunan | Ganti ERD dengan `DATABASE_DESIGN.dbml` |
| 3.1 / 3.2.1 | Fitur Susun Soal Ujian, Paket Ujian, ujian online, penilaian esai AI, Kelas dan Penilaian | Masuk scope Tahap Ujian (D-46, M8–M10): paket ujian manual dan otomatis, unduh naskah PDF/DOCX, ujian online, penilaian objektif dan esai, rekap nilai. Statistik lanjutan tetap ditunda | Sesuaikan dengan cakupan D-46; fitur yang tetap ditunda ditulis sebagai pengembangan lanjutan |
| 1.3 Tujuan #1–#4, 2.3 kontribusi | Segmentasi topik, jawaban singkat benar, variasi soal, relevansi | Tetap dipenuhi oleh MVP | Tidak perlu diubah |
| 2.3 Kontribusi terhadap Salsabilla | Integrasi penilaian esai | M10 (D-55): kata kunci + sinonim dan LLM few-shot skor 0–5 seperti PA Salsabilla (Gemini, bukan LLaMA), memakai jawaban model, rubrik, dan kata kunci soal hasil generasi; hasilnya usulan yang ditinjau dosen | Pertahankan; kesesuaian usulan AI dengan nilai dosen (QWK, MAE) diukur di M11 sebagai bahan Bab 4 |
| Tabel 3.1 / 3.2 | Format "PPT" | `pptx` | Samakan |
| 3.1 / 3.2.1 Fitur admin | Kelola user satu per satu | Tambahan: impor mahasiswa dari CSV/JSON (D-24) | Tambahkan sebagai fitur pendukung (opsional) |

Rekomendasi: bawa tabel ini ke dosen pembimbing sebelum milestone M4.

## 5. Cara menambah keputusan

Salin format di atas (Keputusan, Alasan, Alternatif, Konsekuensi), beri ID berikutnya, dan perbarui ringkasan §1. Keputusan yang menggantikan yang lama: tandai yang lama dengan "**Digantikan oleh D-xx**" dan jangan hapus.
