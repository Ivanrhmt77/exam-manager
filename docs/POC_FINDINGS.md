# PoC-1 — Temuan Ekstraksi dan Segmentasi Topik

> Status: **PoC-1 selesai** (gerbang DEVELOPMENT_PLAN §3.8 terpenuhi 2026-12-16). Rekomendasi §8 disetujui pengguna dan diterapkan sebagai D-29 beserta pembaruan dokumen desain. Cara kerja notebook: [`notebooks/POC1_GUIDE.md`](../notebooks/POC1_GUIDE.md). Bagian generasi soal (PoC-2) belum ada.

## 1. Kesimpulan singkat

- Pendekatan **`numbering` → `overview` → `full_llm`** dengan pemilihan otomatis (`auto`) bekerja. F1 batas topik rata-rata **0,95** pada 5 dokumen (terendah 0,75), baseline 0,36. Target F1 ≥ 0,7 tercapai pada semua dokumen.
- `numbering` dan `overview` akurat (F1 1,0 pada 4 dari 4 dokumen yang memakainya). `full_llm` lebih lemah (rata-rata 0,69 bila dipaksa pada semua dokumen) dan peka terhadap perubahan kecil pada masukan.
- Nama topik tepat (skor 2 pada 24 dari 24 baris yang dinilai) dan isi topik koheren (rata-rata 4,4 dari 5 pada metode terpilih).
- Deskripsi gambar (`fig-v4`) benar dan lengkap pada 12 dari 12 gambar yang dinilai, tetapi baru kode+hasil dan tabel yang dinilai; diagram belum. Manfaatnya bagi soal diputuskan di PoC-2.
- Ukuran chunk (200/350/500 token) diputuskan di PoC-2.

## 2. Konfigurasi dan data

| Item | Nilai |
|---|---|
| Model | `gemini-3.5-flash-lite`, `temperature` 0, `seed` 42 (D-26) |
| Versi prompt | segmentasi `seg-v2`, deskripsi gambar `fig-v4` |
| Library | `pdfminer.six` 20260107, `pypdf` 7.3.1, `python-docx` 1.2.0, `python-pptx` 1.0.2, `pillow` 13.0.0, `google-genai` 3.9.0 |
| Parameter | `NUMBERING_MIN_TITLES` 3, `NUMBERING_MIN_RATIO` 0,6, `TITLE_FONT_RATIO` 1,15, `SLIDE_TITLE_TOP_BAND` 0,25, `LLM_SNIPPET_CHARS` 160, `LLM_WINDOW_ELEMENTS` 300, toleransi batas ±1 halaman |

| Dokumen | Format | Halaman | Elemen | Label emas |
|---|---|---|---|---|
| PraktikumAngka | PDF dokumen | 39 | 1258 | 5 topik (diverifikasi pengguna) |
| Dasar Pemrograman C | PDF slide | 36 | 221 | 6 topik (diverifikasi pengguna) |
| Clustering (teori) | PDF slide | 35 | 228 | 5 topik (diverifikasi pengguna) |
| PHP Dasar | PDF slide | 18 | 90 | 2 topik (diverifikasi pengguna) |
| CT101 Computing Systems Organization | PPTX (dikonversi dari PPT) | 22 | 43 | 4 topik (diverifikasi pengguna) |

## 3. Hasil segmentasi (varian `teks`)

| Dokumen | `auto` memilih | F1 `auto` | F1 `full_llm` | F1 baseline | Token segmentasi |
|---|---|---|---|---|---|
| PraktikumAngka | numbering | 1,00 | 1,00 | 0,50 | 0 |
| Dasar Pemrograman C | overview | 1,00 | 0,57 | 0,40 | 2.808 |
| Clustering | full_llm | 0,75 | 0,75 | 0,25 | 2.592 |
| PHP Dasar | overview | 1,00 | 0,40 | 0,00 | 1.429 |
| CT101 | overview | 1,00 | 0,75 | 0,67 | 1.808 |
| **Rata-rata** | | **0,95** | 0,69 | 0,36 | |

Penilaian manual (24 baris: PHP Dasar dan Clustering): `name_score` 2 pada semua baris; `coherence` 3–5. Pada metode yang dipilih `auto`, rata-rata `coherence` 4,4 (kriteria ≥ 3,5). Satu catatan pengguna: pada Clustering, "Hierarchical Clustering dan Arahnya" dan "Pengukuran Jarak Antar Cluster" seharusnya satu topik (sesuai label emas); inilah penyebab F1 0,75.

## 4. Keputusan pendekatan dan parameter

1. **Urutan fallback:** `numbering` (judul bernomor ≥ 3 dan ≥ 60 % judul) → `overview` (daftar topik di 5 halaman pertama) → `full_llm`. `baseline` hanya pembanding.
2. **Prompt `seg-v2`:** satu topik adalah satu konsep utama beserta penjelasan lanjutannya (cara kerja, langkah, rumus, contoh, kelebihan/kekurangan); ilustrasi dan contoh tidak menjadi topik sendiri; pada `overview`, setiap butir daftar yang ada isinya menjadi satu topik dan urutannya mengikuti materi, bukan daftar. Teks elemen dipotong 160 karakter, deskripsi gambar diganti penanda `[gambar]` saat segmentasi.
3. **Deteksi judul PDF slide:** font terbesar di 25 % bagian atas halaman; bila kosong (slide pembatas, outline, penutup), baris pendek berfont terbesar di halaman (≥ 1,15 × font isi).
4. **Pre-processing:** buang nomor halaman, header/footer, sampul, latihan, referensi, penutup, ringkasan/kesimpulan (dari judul sampai judul berikutnya, termasuk judul yang terbelah dua baris), baris yang hanya berisi link atau email, dan daftar overview (disimpan sebagai daftar topik). Semua tercatat di `02_removed.json`.
5. **Tabel PDF** disusun ulang per baris (sel dipisah ` | `). Pada PraktikumAngka, chunk terfragmentasi (ukuran 200) turun dari 21 dari 95 menjadi 8 dari 98.
6. **Chunking:** ukuran 200/350/500 token diuji; overlap maksimal 50 token berupa kalimat utuh (tidak pernah memotong kalimat atau mengambil deskripsi gambar); deskripsi gambar tidak dipecah kecuali lebih panjang dari ukuran chunk (potongan berikutnya berawalan `[Deskripsi gambar, lanjutan]`); chunk tidak melintasi batas topik. Dari 44 deskripsi, 43 utuh pada ukuran 200 dan 44 pada ukuran 350 dan 500.
7. **Dokumen panjang:** jendela 300 elemen, topik terpotong di sambungan digabung. Dokumen terpanjang yang diuji 1258 elemen dan memakai `numbering` (tanpa LLM); jalur jendela belum teruji pada `full_llm` dengan dokumen sepanjang itu.

## 5. Deskripsi gambar

- Berlaku untuk PDF (potongan halaman), PPTX dan DOCX (berkas gambar asli + teks sekitarnya); TXT dan dokumen tanpa gambar dilewati.
- **Batas topik varian `gambar` disalin dari varian `teks`**: deskripsi tidak membantu segmentasi, sedangkan pergeseran indeks akibat deskripsi membuat hasil Flash-Lite berubah (CT101 F1 turun dari 1,0 ke 0,5 hanya karena dua elemen tergabung). Dengan begitu kedua varian hanya berbeda pada isi chunk.
- Ketepatan (0 salah, 1 sebagian, 2 benar dan lengkap):

| Versi prompt | Dinilai | Hasil | Catatan |
|---|---|---|---|
| fig-v2 | 12 | 6 × 2, 4 × 1, 2 × 0 | Gambar mirip hanya disebut bedanya; objek tidak lengkap |
| fig-v3 | 5 | 5 × 2 | Terlalu rinci; logo ikut dideskripsikan |
| fig-v4 | 12 | 12 × 2 | Hanya yang bermakna dan intinya saja; baru PHP Dasar dan Dasar C (kode+hasil, tabel) |

- Biaya: 4.482–11.864 token per dokumen (1–3 panggilan), lebih besar daripada segmentasi (0–2.808 token). Pada varian `gambar`, halaman hampir kosong turun dari rata-rata 2,2 menjadi 0,4 per dokumen dan isi bertambah sekitar 25 %; proporsi chunk terfragmentasi 0,24 → 0,22.
- **Belum diketahui:** apakah deskripsi memperbaiki soal. Diputuskan di PoC-2.

## 6. Biaya, waktu, reproduksibilitas

- Segmentasi: satu panggilan per dokumen per metode, 1,4–2,8 ribu token, beberapa detik. Deskripsi gambar: sekitar 5–12 ribu token dan kurang dari 20 detik per dokumen pada uji ini.
- Jawaban LLM disimpan di cache sehingga menjalankan ulang menghasilkan keluaran yang sama persis.
- **Tanpa cache, hasil tidak sepenuhnya reprodusibel.** Pada materi yang sama, F1 `auto` bervariasi antar run bila masukan sedikit berubah: CT101 0,4–1,0 dan Clustering 0,75–1,0. Pengukuran dengan beberapa seed gagal dijalankan karena Gemini 503 (kelebihan beban) dan belum diulang.
- Gemini sesekali membalas 503/429; notebook mencoba ulang hingga 4 kali dengan jeda, lalu menandai dokumen `failed` sehingga dapat dijalankan ulang (yang sudah berhasil diambil dari cache).
- **Perkiraan kuota paket gratis** (batas Flash-Lite menurut akun pengguna, D-26: 15 permintaan/menit, 250 ribu token/menit, 500 permintaan/hari). Skala target 30–40 dosen × 12 materi = 360–480 materi per semester. Rata-rata dari 5 dokumen uji: segmentasi 0,8 panggilan dan 1,7 ribu token per materi (`numbering` tanpa LLM); deskripsi gambar 2,2 panggilan dan 9,1 ribu token per materi (maksimum 3 panggilan).

| Skenario | Panggilan per semester | Token per semester | Satu dosen mengunggah 12 materi | Materi per hari (batas 500 panggilan) |
|---|---|---|---|---|
| Segmentasi saja | 290–380 | 0,6–0,8 juta | sekitar 10 panggilan, 21 ribu token | sekitar 625 |
| Segmentasi + deskripsi gambar | 1.080–1.440 | 3,9–5,2 juta | sekitar 36 panggilan, 130 ribu token, minimal 2,4 menit pada 15 permintaan/menit | sekitar 166 (kurang dari 14 dosen per hari) |

  Yang membatasi adalah **500 permintaan per hari**, bukan token per menit: satu panggilan paling besar sekitar 5 ribu token, sehingga 15 permintaan/menit baru memakai sekitar 75 ribu token/menit. Dalam satu semester, paket gratis cukup untuk unggah dan segmentasi, bahkan dengan deskripsi gambar bila unggahan tersebar (tidak semua dosen mengunggah seluruh materinya pada hari yang sama; 35 dosen × 36 panggilan = 1.260 panggilan butuh sekitar 3 hari). **Belum terhitung:** pembuatan soal, yang berbagi kuota 500 permintaan per hari yang sama (rata-rata hanya sekitar 14 panggilan per dosen per hari bila 35 dosen aktif bersamaan), embedding (kuota model embedding terpisah), pemrosesan ulang, dan percobaan ulang saat 503. Jumlah panggilan per permintaan generasi baru diketahui di PoC-2.
- Seperti dicatat di D-26, pada paket gratis isi yang dikirim dapat dipakai Google untuk meningkatkan produknya, sehingga materi rahasia atau berisi data mahasiswa tidak boleh dikirim. Model yang lebih kuat hanya 20 permintaan/hari, sehingga tidak dapat menggantikan Flash-Lite untuk banyak dosen.

## 7. Kegagalan dan keterbatasan

- **`full_llm` kurang stabil** dan paling sering salah menggabung atau memecah topik. Pada uji sekali jalan, `gemini-3.5-flash` memberi Clustering F1 0,857 (vs 0,75) dan pembagian yang menggabungkan Hierarchical dengan pengukuran jarak, tetapi belum diukur pada semua dokumen dan kuotanya belum dicek.
- **Overview yang berisi tujuan belajar** (CT101: "Describe the operation of…") ambigu; urutan dan cakupan butirnya tidak sama dengan urutan materi. Hasilnya benar pada run terakhir, tetapi rawan berubah.
- Label emas baru 5 dokumen (target 6), seluruhnya disusun sebagai draf AI lalu diverifikasi pengguna; belum ada DOCX atau PPTX berbahasa Indonesia berlabel. DOCX hanya diuji pada dokumen sintetis; TXT dan PDF pindai (kegagalan "tidak ada teks" sudah dikodekan) belum diuji dengan materi nyata. Manual review hanya pada 2 dokumen.
- Gambar yang digambar dengan shape, SmartArt, dan chart bawaan PPTX/DOCX tidak terdeteksi karena bukan berkas gambar.
- `.ppt` dan `.doc` ditolak dengan pesan jelas (keputusan pengguna, pilihan B).
- Deskripsi `fig-v4` belum dinilai pada diagram (Clustering, CT101, PraktikumAngka); pada pengecekan awal ada yang terlalu ringkas (mis. Clustering halaman 6).
- PyMuPDF diblokir Windows (Smart App Control) di laptop pengembang, sehingga notebook memakai `pdfminer.six`.

## 8. Rekomendasi perubahan dokumen desain (disetujui dan diterapkan 2026-12-16 sebagai D-29)

| Dokumen | Bagian | Perubahan yang disarankan | Alasan |
|---|---|---|---|
| PROJECT_DECISIONS | D-27 | **Disetujui 2026-12-16 dan sudah diterapkan** (D-27, SYSTEM_ARCHITECTURE §8, DEVELOPMENT_PLAN P1.2): tambahkan penutup dan ringkasan/kesimpulan sebagai bukan topik | Ringkasan mengulang topik lain dan tidak akan dipilih dosen sebagai topik soal (PraktikumAngka bab 6) |
| SYSTEM_ARCHITECTURE, PROJECT_DECISIONS | §8.1 (tabel library), D-11 | PDF memakai `pdfminer.six` (+ `pypdf` untuk memotong halaman), bukan PyMuPDF; atau tetap PyMuPDF di server bila lisensi dan lingkungan server mengizinkan, setelah mutu deteksi judul PyMuPDF dibandingkan | PyMuPDF tidak dapat dijalankan di laptop pengembang; `pdfminer.six` terbukti memadai (F1 0,95) |
| SYSTEM_ARCHITECTURE | §8.1 | Deteksi judul PDF slide: tambahkan cadangan "baris pendek berfont terbesar di halaman" bila bagian atas kosong; tambahkan susun ulang tabel PDF | Slide pembatas/outline/penutup tanpa judul di bagian atas; tabel terbaca sel demi sel tanpa susun ulang |
| SYSTEM_ARCHITECTURE | §8.1 | Pre-processing tambahan: buang baris yang hanya berisi link/email; judul terbelah dua baris dianggap satu | LLM tidak membuka link; judul terbelah membuat pengecualian latihan/ringkasan bocor |
| SYSTEM_ARCHITECTURE | §8.2 | Urutan fallback `numbering → overview → full_llm` dipertahankan; tambahkan aturan prompt `seg-v2` (satu topik = satu konsep utama; satu butir overview = satu topik; urutan mengikuti materi) | Memperbaiki penggabungan dan pemecahan topik pada 4 dari 5 dokumen |
| SYSTEM_ARCHITECTURE | §8.2 | Tampilkan hasil `full_llm` sebagai usulan yang dapat diedit dosen (halaman Topics: gabung, pindah segmen, ubah nama) dan catat metode yang dipakai | F1 `full_llm` 0,69 dan peka terhadap masukan; koreksi manual sudah ada di M5 |
| SYSTEM_ARCHITECTURE | §8.2 | Segmentasi memakai teks saja; deskripsi gambar (bila dipakai) dibuat setelah segmentasi dan disisipkan saat chunking | Deskripsi tidak membantu segmentasi dan menggeser hasil Flash-Lite |
| SYSTEM_ARCHITECTURE, A-13 | §8.3 | Overlap berupa kalimat utuh (maks. 50 token), tidak mengambil deskripsi gambar; deskripsi gambar tidak dipecah | Overlap berbasis karakter memotong kalimat dan deskripsi |
| PROJECT_DECISIONS | D-26 | Model yang lebih kuat untuk `full_llm` hanya sebagai pembanding: kuotanya 20 permintaan/hari (D-26), tidak memadai untuk banyak dosen pada paket gratis; pada metode lain Flash-Lite cukup | `full_llm` adalah titik terlemah dan tidak stabil |
| FEATURE_SCOPE, SYSTEM_FLOW | Format | Tambahkan batasan: gambar berupa shape/SmartArt/chart di PPTX/DOCX tidak dideskripsikan | Bukan berkas gambar |

## 9. Gerbang PoC-1 (DEVELOPMENT_PLAN §3.8)

| Syarat | Status |
|---|---|
| (1) Notebook memenuhi kriteria §3.4, atau penyimpangan diputuskan pengguna | F1 ≥ 0,7, kebermaknaan ≥ 3,5, lebih baik dari baseline, biaya dan waktu wajar: **terpenuhi**. Penyimpangan (label emas 5 dari 6 dokumen; belum ada DOCX/PPTX Indonesia berlabel; reproduksibilitas tanpa cache belum diukur dengan beberapa seed) **diterima pengguna 2026-12-16** |
| (2) Bagian segmentasi POC_FINDINGS selesai (mode, fallback, ambang, batas dokumen); ukuran chunk dan deskripsi gambar boleh "diputuskan di PoC-2" | **Selesai** (dokumen ini) |
| (3) Provider LLM dikonfirmasi (A-02) | Terkonfirmasi di D-26. Perkiraan kuota untuk 30–40 dosen ada di §6: cukup untuk unggah dan segmentasi, belum bisa dinilai untuk generasi soal (PoC-2) |
| (4) Rekomendasi perubahan desain diputuskan pengguna | **Disetujui semua (2026-12-16)**, diterapkan di PROJECT_DECISIONS (D-29, D-27, D-11), SYSTEM_ARCHITECTURE §8, FEATURE_SCOPE, PROJECT_CONTEXT |

## 10. Diputuskan di PoC-2

- Ukuran chunk (200, 350, atau 500 token) dan nilai `k`.
- Pemakaian deskripsi gambar di aplikasi (varian `teks` vs `gambar`), beserta penilaian `fig-v4` pada diagram.
- Apakah `full_llm` perlu model yang lebih kuat.
