# ExamManager — Feature Scope

> Batas fitur yang mengikat. Fitur di luar §1–§2 **tidak dikerjakan** sampai dipindahkan secara sadar (lihat aturan perubahan scope di bawah).
> Konteks umum: [`PROJECT_CONTEXT.md`](PROJECT_CONTEXT.md). Urutan pengerjaan: [`DEVELOPMENT_PLAN.md`](DEVELOPMENT_PLAN.md). Keputusan teknis: [`PROJECT_DECISIONS.md`](PROJECT_DECISIONS.md).

## Prinsip pengelompokan

| Kelompok | Arti | Jika waktu habis |
|---|---|---|
| **1. Core MVP** | Alur utama end-to-end yang wajib berjalan untuk demonstrasi dan penelitian | Tidak boleh dikorbankan |
| **2. Fitur pendukung** | Kecil, memperlancar Core, dikerjakan di milestone yang sama dengan fitur induknya | Boleh dipotong |
| **3. Ditunda** | Bernilai, tetapi dikerjakan **setelah** Core selesai dan hanya jika waktu ada. Belum ada tabel/endpoint/UI aktif | Tidak dikerjakan |
| **4. Tidak dikerjakan** | Sengaja di luar proyek (kebutuhan tidak ada atau terlalu mahal) | — |

**Alur utama MVP** (satu-satunya yang harus lengkap):

```text
Admin menyiapkan data → Dosen unggah materi → sistem mengekstrak, segmentasi topik, chunking
→ Dosen memilih topik + parameter → sistem mengambil chunk topik (RAG) + LLM menghasilkan kandidat soal
→ Dosen review (edit/terima/tolak) → Bank soal
```

## 1. Core MVP

ID dipakai di `DEVELOPMENT_PLAN.md` untuk menelusuri fitur ke milestone.

### 1.1 Autentikasi dan otorisasi — milestone M0, M1

| ID | Fitur | Catatan |
|---|---|---|
| AUTH-1 | Login email + password → JWT access token | Tanpa refresh token |
| AUTH-2 | Logout | Sisi klien (hapus token). Tidak ada pencabutan token di server |
| AUTH-3 | `GET /auth/me` | Memulihkan sesi saat halaman dimuat |
| AUTH-4 | Ganti password; **wajib** pada login pertama (`must_change_password`) | Backend menolak endpoint lain (HTTP 403) selama flag aktif |
| AUTH-5 | RBAC tiga role: admin, lecturer, student | `require_role()` per endpoint |
| AUTH-6 | Akun nonaktif (`is_active = false`) ditolak di setiap request | Berlaku seketika karena user dimuat dari DB tiap request |
| AUTH-7 | Dosen hanya mengakses mata kuliah yang ditugaskan (`user_courses`), dan di dalamnya hanya materi, topik, generasi, serta soal miliknya | `require_course_access` + cek pemilik |

Tidak ada registrasi mandiri. Akun dibuat admin; akun admin dibuat lewat seed.

### 1.2 Manajemen data akademik (Admin) — M2

| ID | Fitur | Catatan |
|---|---|---|
| ADM-1 | CRUD dosen + aktivasi/nonaktif | Password awal = NIP. Hapus ditolak (409) jika dosen masih punya konten |
| ADM-2 | CRUD mahasiswa + aktivasi/nonaktif | Password awal = NRP |
| ADM-3 | CRUD mata kuliah | Hapus ditolak (409) jika masih punya materi/soal |
| ADM-4 | Penugasan dosen ke mata kuliah (`user_courses`) | |
| ADM-5 | CRUD kelas (satu dosen + satu mata kuliah + periode) | Backend sudah ada |
| ADM-6 | Kelola peserta kelas (tambah/keluarkan mahasiswa) | Selesai di M2 |
| ADM-10 | Periode akademik berjalan otomatis; admin menjadwalkan tanggal mulai periode (mis. Antara lebih awal); periode tampil di topbar semua role; status kelas (Aktif/Selesai/Mendatang) dihitung dari periode | D-42 |

### 1.3 Materi dan pemrosesan dokumen (Dosen) — M4, M5

| ID | Fitur | Catatan |
|---|---|---|
| MAT-1 | Unggah materi PDF/DOCX/PPTX/TXT ke satu mata kuliah | Batas ukuran awal 20 MB (asumsi A-09) |
| MAT-2 | Daftar materi dengan status pemrosesan (polling) | |
| MAT-3 | Detail materi: topik dan chunk | |
| MAT-4 | Edit judul/deskripsi; hapus materi satu per satu atau massal (mode Pilih, D-41), dengan konfirmasi dampak | Soal tetap ada dengan tanda "materi dihapus" (D-31); ditolak (409) selama ada generasi berjalan |
| MAT-5 | Proses ulang materi yang gagal atau ingin disegmentasi ulang | |
| MAT-6 | Pratinjau file asli per halaman di detail materi (semua format) dan unduh file asli | D-36; DOCX/PPTX/TXT dikonversi ke PDF dengan LibreOffice |
| PROC-1 | Ekstraksi teks terstruktur (title/teks + halaman); tabel PDF disusun ulang per baris | `pdfminer.six`, `pypdf`, python-docx, python-pptx. Gambar berupa shape/SmartArt/chart di PPTX/DOCX tidak terbaca (D-29) |
| PROC-2 | Segmentasi topik 3 mode: numbering → overview → full-LLM | Inti kontribusi penelitian; hasil full-LLM dapat diedit dosen |
| PROC-5 | Segmentasi manual: saat unggah, dosen memilih Otomatis atau Manual; Manual = dosen mengisi daftar nama topik, LLM memetakan ke materi seperti `overview` | D-30; semua format |
| PROC-6 | Atur ulang topik per materi: form Manual terisi nama topik saat ini → proses ulang (segmentasi + chunking ulang seluruh materi) | D-30; untuk mengubah batas topik; soal tetap ada (D-31); ditolak (409) hanya selama ada generasi berjalan |
| PROC-3 | Chunking per segmen | Disimpan permanen, tidak diproses ulang saat generasi |
| PROC-7 | Deskripsi gambar (PDF, PPTX, DOCX) oleh LLM, disisipkan ke chunk | D-32; dibuat setelah segmentasi; gambar berupa shape/SmartArt/chart tidak terbaca (D-29) |

### 1.4 Topik — M5

| ID | Fitur | Catatan |
|---|---|---|
| TOP-1 | Daftar topik milik dosen per mata kuliah (kartu) + materi yang memuatnya + jumlah materi/chunk/soal | Dihitung lewat query; jumlah soal per topik efektif (M6) |
| TOP-2 | Koreksi topik: ubah nama, hapus topik | Persyaratan PROJECT_CONTEXT 4.6; topik hanya dibuat dari materi, tanpa tambah topik manual (D-39); hapus topik ikut menghapus bagian materi dan chunk-nya (D-38) |
| TOP-4 | Hapus topik massal (mode Pilih lalu hapus) dan hapus semua topik tanpa materi | D-38, D-39 |

### 1.5 Generasi soal otomatis — M7

| ID | Fitur | Catatan |
|---|---|---|
| GEN-1 | Form parameter: satu topik, tipe soal, tingkat kesulitan, jumlah (1–10), Bloom (opsional) | Satu topik + satu tipe + satu kesulitan per permintaan; tanpa pilihan materi (D-45) dan tanpa instruksi bebas (D-44) |
| GEN-2 | Generasi asinkron dengan status (pending → processing → completed/failed) dan polling | `BackgroundTasks` |
| GEN-3 | Retrieval konteks RAG berdasarkan topik: chunk dari topik terpilih, yang paling jarang dipakai lebih dahulu | Satu mode `topic`, tanpa embedding (D-33) |
| GEN-4 | Layar review: edit, terima (→ bank soal), tolak | Human-in-the-loop |
| GEN-5 | Empat tipe soal: pilihan ganda, benar/salah, isian singkat, esai | Jawaban isian singkat harus berupa kata/frasa/angka/simbol (perbaikan terhadap penelitian Khanza) |

### 1.6 Bank soal — M6

| ID | Fitur | Catatan |
|---|---|---|
| BANK-1 | Daftar soal + pencarian + filter (topik, tipe, kesulitan, sumber, materi) | `ILIKE` untuk pencarian |
| BANK-2 | Detail soal | |
| BANK-3 | Buat soal manual (4 tipe) | Dikerjakan **sebelum** generasi agar bank bisa diuji mandiri |
| BANK-4 | Edit dan hapus soal | |

### 1.7 Peran Mahasiswa pada MVP

Mahasiswa hanya: login, ganti password, melihat profil sendiri (AUTH-1..4, PRO-1). Tidak ada fitur ujian.

## 2. Fitur pendukung

| ID | Fitur | Milestone induk |
|---|---|---|
| PRO-1 | Halaman profil (semua role): data akun + ganti password | M1 |
| DASH-1 | Dashboard admin: jumlah dosen, mahasiswa, mata kuliah, kelas | M2 |
| DASH-2 | Dashboard dosen: kartu ringkasan (mata kuliah, materi, soal, soal AI) + daftar mata kuliah | M5/M7 |
| DASH-3 | Dashboard mahasiswa: sapaan + ringkasan akun | M1 |
| ADM-7 | Admin reset password pengguna (kembali ke NIP/NRP + `must_change_password`) | M2 |
| ADM-8 | Tambah peserta kelas massal (tempel daftar NRP) | M2 |
| ADM-9 | Impor dosen, mahasiswa, dan mata kuliah dari file CSV/JSON (baris valid dibuat, baris bermasalah dilaporkan) | M2 |
| CLS-1 | "Kelas Saya" dosen dan detail kelas, hanya baca | M2 |
| CLS-2 | Kartu Mata Kuliah Saya menampilkan jumlah kelas aktif dosen; halaman Ringkasan mata kuliah (info mata kuliah + kelas dosen) | D-42 |
| GEN-6 | Riwayat generasi per mata kuliah (parameter, status, waktu respons, jumlah diterima); riwayat dapat dihapus | M7 (hapus riwayat D-45) |
| GEN-7 | "Simpan semua" pada layar review | M7 (tombol "Terima semua" dan "Tolak semua", D-43, D-44) |
| TOP-3 | Gabung dua topik (materi topik asal menjadi bagian topik tujuan; nama hasil: nama tujuan, nama asal, atau nama baru); topik mencatat topik yang digabung ke dalamnya dan dapat **dipisahkan** kembali | M5, D-39, D-40 |
| COM-1 | Pagination, loading/empty/error state, toast, konfirmasi hapus | tiap milestone |
| OPS-1 | Seed data demo (`python -m app.seed`) | sudah ada |
| EVAL-1 | Ekspor data evaluasi (CSV): waktu respons, penerimaan, edit, mode segmentasi | M9 |

## 3. Ditunda (setelah Core, bila waktu ada)

Urutan di bawah adalah urutan pengerjaan yang disarankan. Tidak ada tabel, endpoint, atau menu aktif untuk fitur ini selama MVP.

| ID | Fitur | Prasyarat | Catatan |
|---|---|---|---|
| D-1 | Penyusunan paket ujian (manual dan otomatis berdasarkan distribusi), simpan dan pakai ulang | Bank soal | Tabel dirancang ulang ([`DATABASE_DESIGN.md`](DATABASE_DESIGN.md) §13) |
| D-2 | Ekspor/cetak paket ujian (PDF) | D-1 | |
| D-3 | Penugasan ujian ke kelas + mahasiswa mengerjakan online + autosave + penilaian otomatis soal objektif | D-1 | Membutuhkan antarmuka mahasiswa |
| D-4 | Penilaian esai berbantuan LLM (few-shot + rubrik), ditinjau dosen | D-3 | Inti integrasi dari proposal; dosen tetap penentu nilai akhir |
| D-5 | Statistik nilai dasar | D-3 | |
| D-6 | Generate ulang satu soal (per kandidat) | GEN-4 | Cukup dengan membuat generasi baru |
| D-7 | Feed "Aktivitas terbaru" | — | Butuh sumber data (gabungan `created_at` beberapa tabel atau tabel log) |
| D-8 | Halaman Pengaturan, notifikasi, pencarian global di header | — | |
| D-9 | Distribusi otomatis berdasarkan Bloom | D-1 | |
| D-10 | Input jawaban ujian cetak | D-3 | |

## 4. Tidak dikerjakan

| Item | Alasan |
|---|---|
| Registrasi mandiri / SSO / integrasi langsung ETHOL | Tidak diperlukan; admin mengelola akun |
| Refresh token, pencabutan token, MFA | Risiko diterima untuk MVP (PROJECT_DECISIONS D-05) |
| Redis, RQ, Celery, worker terpisah, message broker | Tidak ada kebutuhan nyata (D-06) |
| Qdrant, MinIO/S3 | Disk lokal cukup (D-09) |
| Embedding, pgvector, retrieval vektor (`topic_vector`) | PoC-2: tidak berbeda terukur dari retrieval berbasis topik; dihapus (D-33). PROC-4 dibatalkan |
| NestJS, Next.js, LangChain | Diganti (D-01, D-02, D-10) |
| Dukungan banyak provider LLM sekaligus | Satu provider; mengganti = mengedit satu file (D-10) |
| OCR dokumen hasil pindai, ekstraksi rumus | Hanya teks yang dapat dipilih (A-08); gambar dideskripsikan LLM (PROC-7, D-32), bukan di-OCR |
| Format `.ppt`, `.doc` (lama) | Hanya PDF, DOCX, PPTX, TXT; unggahan `.ppt`/`.doc` ditolak dengan pesan untuk menyimpan ulang sebagai `.pptx`/`.docx` (SYSTEM_FLOW §4). Konversi otomatis dengan LibreOffice dipertimbangkan, belum dikerjakan |
| Analitik lanjutan, dashboard BI | Di luar tujuan penelitian |
| Real-time (WebSocket/SSE) | Polling cukup |
| Aplikasi mobile, multi-bahasa antarmuka | Antarmuka Bahasa Indonesia saja |
| Multi-tenant / multi-institusi | Satu institusi |
| Admin mengakses/mengubah materi atau soal dosen | Pemisahan tanggung jawab (PROJECT_CONTEXT §3.1) |

## Aturan perubahan scope

1. Memindahkan fitur dari §3 ke §1/§2 mengharuskan: pembaruan dokumen ini, `DEVELOPMENT_PLAN.md`, dan (jika menyentuh data) `DATABASE_DESIGN.md` + DBML **sebelum** kode ditulis.
2. Setiap fitur baru yang diusulkan masuk §3 terlebih dahulu.
3. Fitur §1 hanya boleh dipotong menjadi lebih kecil dengan mencatat alasannya di `PROJECT_DECISIONS.md`.
