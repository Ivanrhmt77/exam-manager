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

**Alur Tahap Ujian** (D-46, dikerjakan setelah alur utama):

```text
Dosen menyusun paket soal dari bank soal → membuat ujian dari paket (jadwal, kelas) → unduh naskah PDF/DOCX (template institusi) dan/atau terbitkan ke kelas
→ Mahasiswa mengerjakan online → sistem menilai (PG/BS dengan kunci, isian singkat dengan jawaban alternatif dan toleransi salah ketik, esai dengan usulan LLM + kata kunci yang ditinjau dosen)
→ Dosen meninjau dan menerbitkan nilai → Mahasiswa melihat hasil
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
| ADM-4 | Penugasan dosen ke mata kuliah (`user_courses`) di halaman Pengampu Mata Kuliah (dulu Penugasan Dosen, D-66); kelas hanya untuk dosen yang ditugaskan (D-53) | |
| ADM-5 | CRUD kelas (satu dosen + satu mata kuliah + periode) | Backend sudah ada |
| ADM-6 | Kelola peserta kelas (tambah/keluarkan mahasiswa) | Selesai di M2 |
| ADM-11 | Kelola departemen dan program studi (jenjang D3, S.Tr., LJ); mahasiswa punya program studi, dosen punya departemen; program studi kelas diturunkan dari peserta (kelas gabungan); filter di halaman Dosen, Mahasiswa, dan Kelas | D-54 |
| ADM-10 | Periode akademik berjalan otomatis; admin menjadwalkan tanggal mulai periode (mis. Antara lebih awal); periode tampil di topbar semua role; status kelas (Aktif/Selesai/Mendatang) dihitung dari periode | D-42 |

### 1.3 Materi dan pemrosesan dokumen (Dosen) — M4, M5

| ID | Fitur | Catatan |
|---|---|---|
| MAT-1 | Unggah materi PDF/DOCX/PPTX/TXT ke satu mata kuliah | Batas ukuran awal 20 MB (asumsi A-09) |
| MAT-2 | Daftar materi dengan status pemrosesan (polling) | |
| MAT-3 | Detail materi: topik dan chunk | |
| MAT-4 | Edit judul/deskripsi; hapus materi satu per satu atau massal (mode Pilih, D-41, D-63, D-64), dengan konfirmasi dampak | Soal tetap ada dengan tanda "materi dihapus" (D-31); ditolak (409) selama ada generasi berjalan |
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
| TOP-4 | Hapus topik massal (Pilih lalu hapus) dan hapus semua topik tanpa materi | D-38, D-39, D-63 |

### 1.5 Generasi soal otomatis — M7

| ID | Fitur | Catatan |
|---|---|---|
| GEN-1 | Form parameter: satu materi, topik dalam materi itu (opsional, boleh banyak; kosong = semua topik), tipe soal, tingkat kesulitan, jumlah (1–10), Bloom (opsional) | Satu materi + satu tipe + satu kesulitan per permintaan (D-57); tanpa instruksi bebas (D-44); chunk dipilih acak agar soal bervariasi; rumus `^`/`_` tampil sebagai pangkat/indeks |
| GEN-2 | Generasi asinkron dengan status (pending → processing → completed/failed) dan polling | `BackgroundTasks` |
| GEN-3 | Retrieval konteks RAG berdasarkan topik: chunk dari topik terpilih, yang paling jarang dipakai lebih dahulu | Satu mode `topic`, tanpa embedding (D-33) |
| GEN-4 | Layar review: edit, terima (→ bank soal), tolak | Human-in-the-loop |
| GEN-5 | Empat tipe soal: pilihan ganda, benar/salah, isian singkat, esai | Jawaban isian singkat harus berupa kata/frasa/angka/simbol (perbaikan terhadap penelitian Khanza); isian singkat disertai jawaban alternatif (termasuk kepanjangan singkatan walaupun > 3 kata) dan esai disertai kata kunci + sinonim (`gen-C-v5`, D-55) |

### 1.6 Bank soal — M6

| ID | Fitur | Catatan |
|---|---|---|
| BANK-1 | Daftar soal + pencarian + filter (topik, tipe, kesulitan, sumber, materi) | `ILIKE` untuk pencarian |
| BANK-2 | Detail soal | |
| BANK-3 | Buat soal manual (4 tipe) | Dikerjakan **sebelum** generasi agar bank bisa diuji mandiri |
| BANK-4 | Edit dan hapus soal | |

### 1.7 Peran Mahasiswa

Sampai M8: login, ganti password, melihat profil sendiri (AUTH-1..4, PRO-1). M9 (D-46, D-51, ada): Kelas Saya, Ujian, mengerjakan ujian online, dan melihat hasil (§1.9, §1.10).

Bagian §1.8–§1.10 adalah **Tahap Ujian** (D-46), dikerjakan setelah alur utama. Bila waktu habis, bagian ini dipotong dari belakang sesuai D-46 (penilaian esai LLM, lalu ujian online); M8 diselesaikan lebih dulu.

### 1.8 Paket soal, ujian, dan unduh naskah — milestone M8 (selesai)

Paket soal dapat dipakai berulang dan tidak memuat info pelaksanaan; ujian dibuat dari paket soal dan memuat info pelaksanaan (D-47).

| ID | Fitur | Catatan |
|---|---|---|
| SET-1 | Daftar **paket soal** per mata kuliah: judul, deskripsi, jumlah soal, total bobot, berapa kali dipakai ujian; buat/ubah (judul, deskripsi), hapus | Milik dosen sendiri; hapus paket tidak menghapus ujian |
| EXM-3 | Susun soal paket **manual**: pilih dari bank soal (pencarian, filter topik/tipe/kesulitan), bobot per soal | Paket merujuk soal bank (D-47): edit soal di bank langsung terlihat; soal yang dihapus dari bank keluar dari paket |
| EXM-6 | Susun soal paket **otomatis**: baris distribusi (topik atau semua, tipe, kesulitan atau semua, jumlah, bobot per soal), jumlah tersedia per baris, pilihan acak tanpa duplikat yang mendahulukan soal belum ada di paket lain, Acak ulang; hasil dapat diubah manual | Distribusi terakhir disimpan di paket |
| EXM-7 | Urutan soal paket: manual (naik/turun), acak, per tipe soal, per topik, per kesulitan (acak di dalam kelompok) | Sama untuk semua mahasiswa dan naskah |
| EXM-1 | Daftar **ujian** per mata kuliah: judul, jenis, periode, jadwal, paket soal asal, jumlah soal, total bobot, kelas peserta | Status terbit ada sejak M9 (ditampilkan lewat badge status: Draf sampai diterbitkan) |
| EXM-2 | Buat ujian dari paket soal (**Pakai untuk ujian** di paket, atau Buat ujian + pilih paket) dan ubah info: jenis (UTS, UAS, Kuis, Lainnya), judul, sifat (Terbuka/Tertutup), jadwal mulai–selesai, durasi, catatan | Soal paket disalin ke ujian; **Ambil ulang dari paket soal** memperbarui salinan |
| EXM-4 | Pilih kelas peserta di form ujian (wajib, minimal satu): hanya kelas Aktif (periode berjalan) dosen pada mata kuliah itu; periode ujian mengikuti kelas terpilih; kelas Mendatang dan Selesai tidak dapat ditambahkan | D-48 |
| EXM-4a | Daftar peserta di detail ujian: NRP, nama, kelas dari mahasiswa di kelas peserta | M9: status pengerjaan, jumlah keluar layar, nilai, tautan Tinjau |
| EXM-8 | Status ujian dari terbit + jadwal (Draf, Terjadwal, **Berlangsung**, Selesai; Berlangsung hanya untuk ujian terbit) di daftar dan detail ujian; panel Ujian di detail kelas dosen; panel ujian berlangsung dan terjadwal di dashboard dosen | D-49; status terbit ditambah di M9 |
| EXM-5 | Hapus ujian | Ditolak (409) bila sudah ada pengerjaan (M9) |
| PRN-1 | Unduh naskah soal **PDF** dan **DOCX** dari halaman ujian dengan template institusi: logo, kop (jenis ujian, semester Ganjil/Genap dan tahun akademik dari periode ujian, program studi, departemen, kampus, alamat), tabel info (Mata Kuliah, Dosen, Kelas, Sifat, Durasi, Hari/tanggal), "Awali dengan membaca doa", Catatan, soal bernomor dengan bobot persen, penutup | Dibuat server (`python-docx` + LibreOffice, sudah ada) |
| PRN-2 | Unduh kunci jawaban PDF/DOCX (kunci, jawaban alternatif, rubrik) | |
| BANK-5 | Jawaban alternatif untuk soal isian singkat dan kata kunci + sinonim untuk soal esai, di form bank soal dan form ubah kandidat generasi | Jawaban alternatif dipakai penilaian isian singkat (GRD-2), kata kunci dipakai penilaian esai (GRD-4); keduanya tercantum di naskah kunci (D-55) |
| ADM-10 | Program studi dan departemen di kop naskah | Sejak D-54 diambil dari program studi mahasiswa peserta (bukan isian mata kuliah); kampus, alamat, logo tetap (A-18) |

### 1.9 Ujian online — milestone M9

| ID | Fitur | Catatan |
|---|---|---|
| ATT-1 | Dosen menerbitkan ujian ke kelas peserta dan membatalkan terbit | Jadwal wajib dan belum berakhir; batal terbit hanya bila belum ada pengerjaan (D-51) |
| ATT-2 | Mahasiswa melihat daftar ujian kelasnya (akan datang, berlangsung, selesai) dan detailnya (jadwal, durasi, sifat, catatan) | |
| ATT-3 | Ruang ujian: mulai sekali, sisa waktu dari server, navigasi nomor soal, simpan otomatis per jawaban, kumpulkan; berakhir otomatis saat waktu habis | Batas waktu ditegakkan server |
| ATT-4 | Dosen memantau peserta: belum mulai, mengerjakan, dikumpulkan, jumlah keluar layar ujian | Diperbarui otomatis tiap 15 detik selama ujian berlangsung |
| ATT-5 | Penjagaan ruang ujian: wajib layar penuh, soal disembunyikan dan kejadian dicatat saat keluar layar penuh/pindah tab/jendela, ujian Tertutup: layar penuh langsung aktif saat menekan Mulai; ujian Terbuka: tanpa layar penuh, meninggalkan halaman tetap dicatat (D-52); salin-tempel dan klik kanan diblokir, clipboard dikosongkan saat PrintScreen | D-50; screenshot tidak dapat dicegah sepenuhnya dari browser |
| ATT-6 | Mahasiswa: menu **Kelas Saya** (daftar kelas yang diikuti, detail kelas dengan ujian kelas itu) dan menu **Ujian** | D-51 |

### 1.10 Penilaian — milestone M9 (tanpa LLM), M10 (esai LLM, D-55)

| ID | Fitur | Milestone |
|---|---|---|
| GRD-1 | PG dan B/S dinilai otomatis dengan kunci | M9 |
| GRD-2 | Isian singkat dinilai otomatis tanpa LLM: normalisasi (huruf besar/kecil diabaikan) lalu cocok dengan kunci atau jawaban alternatif (BANK-5); salah ketik ditoleransi 1 per 4 huruf (maks. 3; jawaban ≤ 4 huruf dan jawaban yang memuat angka harus persis; susunan kata berbeda dihitung 1 kesalahan) dengan potongan 25 % per salah ketik; koma/titik desimal dan spasi angka–satuan disamakan, jawaban angka tanpa satuan yang diminta salah (D-58); di luar itu → 0; dapat diubah dosen | M9, toleransi salah ketik M10 (D-55, D-56) |
| GRD-4 | Esai mengikuti PA Salsabilla: skor kata kunci (termasuk sinonim, toleran salah ketik, D-56) 0–5 dan skor LLM few-shot 0–5 (deskripsi skala, jawaban model, rubrik soal), skor akhir 0,3·kata kunci + 0,7·LLM (LLM selalu dipanggil walaupun tidak ada kata kunci yang cocok, D-56; soal tanpa kata kunci → LLM saja), poin = skor ÷ 5 × bobot; dijalankan di latar setelah jawaban dikumpulkan sebagai **usulan** | M10 (D-55, D-56) |
| GRD-5 | Dosen meninjau jawaban per mahasiswa: nilai otomatis/usulan + alasan; esai wajib dinilai dosen, nilai semua tipe dapat diubah lewat tombol Ubah, umpan balik hanya esai (D-52); filter "perlu ditinjau" (esai); usulan AI + alasan + kata kunci yang ditemukan, form terisi usulan, **Terima semua usulan AI**, **Nilai ulang dengan AI** bila gagal | M9 (manual), M10 (usulan AI, D-55) |
| GRD-6 | Rekap nilai per ujian (nilai per mahasiswa, rata-rata, terendah, tertinggi); nilai mahasiswa **terbit otomatis** begitu semua jawabannya dinilai/ditinjau (tanpa tombol Terbitkan nilai, D-55) | M9, terbit otomatis M10 |
| GRD-7 | Mahasiswa melihat hasil setelah semua jawabannya dinilai (ujian tanpa esai: setelah dikumpulkan): nilai akhir, soal dan jawaban sendiri (tanpa skor per soal/benar-salah); halaman yang sama berubah menjadi **kunci dan pembahasan** bila diaktifkan dosen, setelah jadwal berakhir (D-52) | M9 |

## 2. Fitur pendukung

| ID | Fitur | Milestone induk |
|---|---|---|
| PRO-1 | Halaman profil (semua role): data akun + ganti password | M1 |
| DASH-1 | Beranda admin: jumlah dosen, mahasiswa, mata kuliah, kelas; periode akademik; daftar Perlu perhatian (mata kuliah tanpa dosen, kelas aktif tanpa peserta, mahasiswa tanpa kelas aktif, belum ganti kata sandi, akun nonaktif) | M2, D-64 |
| DASH-2 | Beranda dosen dan Ringkasan mata kuliah: statistik (kelas, materi, topik, bank soal, soal AI, paket soal, ujian per status), daftar Perlu tindakan (esai perlu dinilai, generasi belum ditinjau, materi gagal/diproses), komposisi bank soal, daftar mata kuliah/kelas | M5/M7, D-64 |
| DASH-3 | Dashboard mahasiswa: sapaan + ringkasan akun | M1 |
| ADM-7 | Admin reset password pengguna (kembali ke NIP/NRP + `must_change_password`) | M2 |
| ADM-8 | Tambah peserta kelas massal (tempel daftar NRP) | M2 |
| ADM-9 | Impor program studi (departemen + jenjang + nama, D-65), dosen (+ departemen), mahasiswa (+ program studi), mata kuliah, dan kelas (kode mata kuliah + NIP dosen; penugasan yang belum ada ditambahkan, D-53/D-54) dari file CSV/JSON (baris valid dibuat, baris bermasalah dilaporkan) | M2 |
| CLS-1 | "Kelas Saya" dosen dan detail kelas, hanya baca | M2 |
| CLS-2 | Kartu Mata Kuliah Saya menampilkan jumlah kelas aktif dosen; halaman Ringkasan mata kuliah (info mata kuliah + kelas dosen) | D-42 |
| GEN-6 | Riwayat generasi per mata kuliah (parameter, status, waktu respons, jumlah diterima); riwayat dapat dihapus | M7 (hapus riwayat D-45) |
| GEN-7 | "Simpan semua" pada layar review | M7 (tombol "Terima semua" dan "Tolak semua", D-43, D-44) |
| TOP-3 | Gabung dua topik (materi topik asal menjadi bagian topik tujuan; nama hasil: nama tujuan, nama asal, atau nama baru); topik mencatat topik yang digabung ke dalamnya dan dapat **dipisahkan** kembali | M5, D-39, D-40 |
| COM-1 | Pagination, loading/empty/error state, toast, konfirmasi hapus | tiap milestone |
| COM-2 | **Hapus massal di semua daftar CRUD** (dosen, mahasiswa, departemen, program studi, mata kuliah, penugasan dosen, kelas, peserta kelas, materi, topik, bank soal, riwayat generasi, paket soal, ujian) lewat tombol **Pilih** (mode pilih dengan kotak centang, D-64) + konfirmasi; data penting dan penghapusan ≥ 5 item wajib mengetik HAPUS | D-63; tanpa endpoint baru (hapus satu per satu lewat endpoint yang ada, kecuali materi/topik/soal yang sudah punya endpoint massal) |
| OPS-1 | Seed data demo (`python -m app.seed`) | sudah ada |
| EVAL-1 | Ekspor data evaluasi (CSV): waktu respons, penerimaan, edit, mode segmentasi | M11 |
| DASH-4 | Beranda mahasiswa: ujian yang dapat dikerjakan dan akan datang, rata-rata nilai, kelas aktif, nilai terbaru | M9 (D-46), D-64 |
| GRD-8 | Ekspor rekap nilai ujian (CSV, dibuat di browser dari daftar peserta) | M10 (D-46) |

## 3. Ditunda (setelah Core, bila waktu ada)

Urutan di bawah adalah urutan pengerjaan yang disarankan. Tidak ada tabel, endpoint, atau menu aktif untuk fitur ini.

| ID | Fitur | Prasyarat | Catatan |
|---|---|---|---|
| D-1 | ~~Penyusunan paket ujian~~ | — | Manual dan otomatis dipindah ke §1.8 (EXM-3, EXM-6; D-46) |
| D-2 | ~~Ekspor/cetak paket ujian~~ | — | Dipindah ke §1.8 (PRN-1, PRN-2; D-46) |
| D-3 | ~~Ujian online + penilaian objektif~~ | — | Dipindah ke §1.9–§1.10 (D-46) |
| D-4 | ~~Penilaian esai berbantuan LLM~~ | — | Dipindah ke §1.10 (GRD-4; D-46) |
| D-5 | Statistik nilai lanjutan (distribusi nilai, analisis butir soal: tingkat kesukaran, daya beda) | GRD-6 | Rekap dasar per ujian sudah di GRD-6 (D-46) |
| D-6 | Generate ulang satu soal (per kandidat) | GEN-4 | Cukup dengan membuat generasi baru |
| D-7 | Feed "Aktivitas terbaru" | — | Butuh sumber data (gabungan `created_at` beberapa tabel atau tabel log) |
| D-8 | Halaman Pengaturan, notifikasi, pencarian global di header | — | |
| D-9 | Distribusi otomatis berdasarkan Bloom | EXM-6 | Distribusi EXM-6 hanya topik, tipe, kesulitan |
| D-10 | Input jawaban ujian cetak | ATT-3 | Ujian cetak dinilai dosen di luar aplikasi |
| D-11 | Acak urutan soal dan opsi per mahasiswa | ATT-3 | EXM-7 mengacak urutan sekali untuk semua mahasiswa |
| D-12 | Duplikat paket soal | SET-1 | Pakai ulang paket untuk banyak ujian sudah masuk §1.8 (D-47) |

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
| Proctoring kamera, aplikasi browser terkunci, pencegahan screenshot di tingkat sistem operasi | Di luar tujuan penelitian dan di luar kemampuan browser; penjagaan browser (layar penuh, deteksi pindah tab, anti-salin) dikerjakan di ATT-5 (D-50) |
| Penilaian esai dengan model yang dilatih sendiri (IndoBERT) | Butuh pelatihan dan GPU; PA Salsabilla menunjukkan hasilnya di bawah LLM few-shot (D-46) |
| Penilaian isian singkat dengan LLM | Jawaban alternatif + toleransi salah ketik cukup (D-46, D-55) |

## Aturan perubahan scope

1. Memindahkan fitur dari §3 ke §1/§2 mengharuskan: pembaruan dokumen ini, `DEVELOPMENT_PLAN.md`, dan (jika menyentuh data) `DATABASE_DESIGN.md` + DBML **sebelum** kode ditulis.
2. Setiap fitur baru yang diusulkan masuk §3 terlebih dahulu.
3. Fitur §1 hanya boleh dipotong menjadi lebih kecil dengan mencatat alasannya di `PROJECT_DECISIONS.md`.
