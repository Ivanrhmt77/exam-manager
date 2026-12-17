# Temuan PoC-1 (Segmentasi Topik) dan PoC-2 (Generasi Soal)

> Status: **PoC-1 selesai** (gerbang DEVELOPMENT_PLAN §3.8 terpenuhi 2026-12-16). Rekomendasi §8 disetujui pengguna dan diterapkan sebagai D-29 beserta pembaruan dokumen desain. Cara kerja notebook: [`notebooks/POC1_GUIDE.md`](../notebooks/POC1_GUIDE.md). PoC-2 (generasi soal) ada di §11–§19: **PoC-2 selesai** (gerbang terpenuhi 2026-12-17); rekomendasi §18 disetujui pengguna dan diterapkan sebagai D-32. Penjelasan ringkas per pengujian: [`POC_EVALUATION.md`](POC_EVALUATION.md).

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

- Ukuran chunk (200, 350, atau 500 token) dan nilai `k`: **350 token, `k` = 5** (§15).
- Pemakaian deskripsi gambar di aplikasi (varian `teks` vs `gambar`), beserta penilaian `fig-v4` pada diagram: **dipakai** (§15). Deskripsi diagram Clustering yang dikutip soal terperiksa benar pada sampel penilaian, tetapi `fig-v4` belum dinilai sistematis pada diagram.
- Apakah `full_llm` perlu model yang lebih kuat: **tidak diuji di PoC-2**; ditunda ke perbandingan model (PoC-2b, bila dilakukan).

---

# PoC-2 — Generasi Soal

Notebook: `notebooks/02_question_generation.ipynb`; cara kerja: [`notebooks/POC2_GUIDE.md`](../notebooks/POC2_GUIDE.md).

## 11. Kesimpulan singkat

- Generasi soal dari chunk topik **berhasil**: 100 % panggilan menghasilkan JSON sesuai skema, 100 % soal konfigurasi akhir valid, dan 99,3 % bersumber dari konteks (kutipan sumber ditemukan di chunk). Semua target otomatis §3.6 tercapai.
- Pada penilaian manual 20 soal konfigurasi akhir: relevansi 5,0, kejelasan 4,8, ketepatan 5,0, kunci benar 100 %, layak pakai 100 % (85 % diterima tanpa edit). Target ≥ 3,5 dan ≥ 70 % tercapai.
- **Konfigurasi terpilih:** prompt **C** (`gen-C-v1`: kaidah penulisan soal + level Bloom + satu contoh), chunk **350** token, deskripsi gambar **dipakai**, mode konteks **`topic`**, **`k` = 5**, temperature **0,2**, **5 soal per panggilan**.
- **Kelemahan utama:** soal cenderung **lebih mudah** dari tingkat yang diminta (kesesuaian kesulitan 2,4–2,6 dari 5; 85 % soal ber-Bloom `understand` atau lebih rendah). Ini perlu diperbaiki di prompt saat M7.
- `topic_vector` **tidak memberi perbedaan terukur** dibanding `topic` pada data uji, walaupun chunk yang dipilih berbeda (Jaccard 0,11–0,25 pada topik besar).
- **Penilaian manual dilakukan oleh Claude (Opus 5.5) atas permintaan pengguna**, bukan oleh dosen. Lihat §17.

## 12. Konfigurasi dan data

| Item | Nilai |
|---|---|
| Model | `gemini-3.5-flash-lite`, seed 42, keluaran terstruktur (`response_schema` Pydantic) (D-26) |
| Embedding | `gemini-embedding-001`, 768 dimensi (A-04 terkonfirmasi), dinormalisasi |
| Masukan | topik dan chunk keluaran notebook 01 (`04_segments.auto.json`, `05_chunks.auto.json`); segmentasi tidak dijalankan ulang |
| Topik uji | PraktikumAngka: Representasi Bilangan Bulat, Floating-Point, Pengkodean Karakter (PDF dokumen, Indonesia, 12–21 chunk); CT101: komponen utama komputer, operasi fungsional (PPTX, Inggris, 3–6 chunk); Clustering: K-means, Pengukuran Jarak Antar Cluster (PDF slide, 1–3 chunk) |
| Tipe soal | `multiple_choice`, `true_false`, `short_answer`, `essay`; tingkat kesulitan `medium`; satu tipe per panggilan (A-06) |
| Validasi | PG: tepat 1 opsi benar, opsi tidak kosong/kembar; BS: kunci `true`/`false`; JS: ≤ 3 kata; esai: jawaban model + rubrik |
| Grounding | `source_quote` dicocokkan ke konteks tanpa spasi (artefak PDF) dan per potongan "..."; ≥ 0,8 = bersumber |
| Desain | satu faktor per tahap; P2.1–P2.3 dan P2.8 empat tipe (28 panggilan per nilai), P2.4–P2.7 PG + JS (14 panggilan) |

## 13. Hasil per tahap

`skor` = valid × grounded × (1 − duplikat). Satu soal ≈ 0,7 % (P2.1–P2.3) atau 1,4 % (P2.4–P2.7).

| Tahap | Nilai | Valid % | Grounded % | Duplikat % | Peringatan kaidah % | Token prompt | Token keluaran | Detik | Skor |
|---|---|---|---|---|---|---|---|---|---|
| P2.1 prompt | A | 100 | 97,9 | 0,0 | **10,7** | 1.533 | 1.140 | 4,5 | 0,979 |
| | B | 100 | 98,6 | 1,1 | 3,6 | 1.947 | 1.152 | 4,2 | 0,975 |
| | **C** | 99,3 | 97,8 | 0,4 | 4,3 | 2.320 | 1.147 | 4,1 | 0,967 |
| P2.2 chunk | 200 | 99,3 | 95,7 | 0,4 | 7,9 | 1.908 | 1.117 | 5,6 | 0,946 |
| | **350** | 99,3 | 97,8 | 0,4 | 4,3 | 2.320 | 1.147 | 4,1 | 0,967 |
| | 500 | 100 | 94,3 | 1,4 | 5,0 | 2.633 | 1.168 | 5,4 | 0,930 |
| P2.3 varian | teks | 99,3 | 97,8 | 0,4 | 4,3 | 2.320 | 1.147 | 4,1 | 0,967 |
| | **gambar** | 100 | 99,3 | 0,4 | 5,0 | 2.357 | 1.134 | 5,8 | 0,989 |
| P2.4 mode | **topic** | 100 | 100 | 0,7 | 5,7 | 2.378 | 1.093 | 5,9 | 0,993 |
| | topic_vector | 100 | 100 | 0,7 | 0,0 | 2.367 | 1.118 | 5,9 | 0,993 |
| P2.5 `k` | 3 | 98,6 | 98,6 | 1,5 | 5,8 | 1.934 | 1.068 | 5,2 | 0,958 |
| | **5** | 100 | 100 | 0,7 | 5,7 | 2.378 | 1.093 | 5,9 | 0,993 |
| | 8 | 100 | 100 | 1,4 | 1,4 | 2.827 | 1.103 | 5,3 | 0,986 |
| P2.6 temperature | **0,2** | 100 | 100 | 0,7 | 5,7 | 2.378 | 1.093 | 5,9 | 0,993 |
| | 0,7 | 100 | 100 | 0,7 | 5,7 | 2.378 | 1.101 | 6,2 | 0,993 |
| P2.7 soal/panggilan | **5** | 100 | 100 | 0,7 | 5,7 | 2.378 | 1.093 | 5,9 | 0,993 |
| | 10 | 97,1 | 99,3 | 0,3 | 11,8 | 2.381 | 2.148 | 8,2 | 0,961 |

Penilaian manual putaran 1 (8 soal per prompt, buta):

| Prompt | Relevansi | Kejelasan | Ketepatan | Kesesuaian kesulitan | Diterima tanpa edit | Layak pakai | Kunci benar | Soal melanggar kaidah |
|---|---|---|---|---|---|---|---|---|
| A | 4,88 | 4,62 | 4,75 | 2,38 | 37,5 % | 100 % | 100 % | 50 % |
| B | 4,88 | 4,62 | 4,75 | 2,38 | 62,5 % | 100 % | 100 % | 25 % |
| C | 4,88 | 4,50 | 4,88 | 2,50 | **75 %** | 100 % | 100 % | 25 % |

## 14. Capaian terhadap kriteria §3.6 (konfigurasi akhir)

| Kriteria | Target | Hasil |
|---|---|---|
| Panggilan dengan keluaran valid skema (≤ 1 ulang) | ≥ 95 % | 100 % (28/28; tidak ada yang perlu diulang) |
| Rata-rata manual relevansi, kejelasan, ketepatan | ≥ 3,5 | 5,0 / 4,8 / 5,0 |
| Soal layak pakai (apa adanya atau edit kecil) | ≥ 70 % | 100 % (85 % tanpa edit) |
| Soal bersandar pada konteks | ≥ 85 % | 99,3 % (139/140) |
| Duplikasi dalam satu generasi | < 10 % pasangan | 0,4 % |
| Perbedaan varian terdokumentasi; `topic` vs `topic_vector` | tercatat | §13, §15 |
| Keempat tipe cocok dengan skema database | ya | ya: struktur keluaran langsung memetakan ke `generated_questions` (DATABASE_DESIGN §5.11) |

## 15. Keputusan dan alasannya

Aturan pemilihan: skor otomatis tertinggi; bila selisih ≤ 0,02 (dalam derau, sekitar 1–3 soal), nilai rancangan awal dipertahankan. Prompt dipilih dari penilaian manual karena metrik otomatis tidak membedakan mutu.

1. **Prompt C (`gen-C-v1`).** Paling banyak diterima tanpa edit (75 % vs B 62,5 % vs A 37,5 %) dan ketepatan tertinggi. Prompt A paling sering melanggar kaidah (kata mutlak di BS, kunci PG terpanjang, merujuk materi). Tambahan sekitar 370 token prompt per panggilan tidak berarti karena batas yang mengikat adalah permintaan per hari, bukan token. Selisih B dan C kecil (8 soal per prompt); B adalah alternatif yang lebih hemat bila diperlukan.
2. **Chunk 350 token** (menutup A-13). Grounding tertinggi (97,8 % vs 95,7 % dan 94,3 %) dan peringatan paling sedikit. Chunk 200 memecah penjelasan sehingga kutipan lebih sering tidak utuh; chunk 500 membawa konteks lebih panjang dengan grounding lebih rendah.
3. **Deskripsi gambar dipakai.** Grounding 99,3 % vs 97,8 %, dan **21 dari 140 soal (15 %)** mengutip deskripsi gambar, sebagian berisi informasi yang tidak ada di teks (mis. ilustrasi kegagalan K-means, definisi Single Linkage dari diagram). Biayanya adalah panggilan tambahan saat unggah (§6: sekitar 2,2 panggilan per materi).
4. **Mode `topic`.** Skor sama persis dengan `topic_vector` (0,993), walaupun pada topik besar kedua mode memilih chunk yang berbeda (Jaccard 0,11–0,25; pada topik kecil sama atau hampir sama). `topic` tidak memerlukan embedding, pgvector, atau kuota embedding. Catatan: data uji hanya 7 topik dan semuanya topik yang utuh; manfaat `topic_vector` mungkin muncul pada topik yang sangat panjang atau bila `extra_instruction` diisi, dan itu belum diuji.
5. **`k` = 5.** Skor tertinggi; `k` = 3 menurunkan valid dan grounding, `k` = 8 menambah token tanpa perbaikan. Sesuai rentang SYSTEM_ARCHITECTURE §9.1.
6. **Temperature 0,2.** Hasil 0,2 dan 0,7 setara; 0,2 dipertahankan karena lebih stabil antar run.
7. **5 soal per panggilan.** 10 soal per panggilan masih memenuhi target, tetapi peringatan kaidah naik (5,7 % → 11,8 %), valid turun (100 % → 97,1 %), dan waktu respons naik (5,9 → 8,2 detik). Permintaan lebih besar sebaiknya dibagi per 5 soal.

## 16. Biaya, waktu, reproduksibilitas

- Konfigurasi akhir: rata-rata **2.357 token prompt + 1.134 token keluaran** per panggilan (5 soal), **5,8 detik** (maks. 24,8 detik pada seluruh eksperimen). Esai dan PG paling mahal (sekitar 1.500–1.600 token keluaran), BS paling murah (sekitar 750).
- Seluruh eksperimen: 268 panggilan generasi (591 ribu token prompt, 328 ribu token keluaran) dan 77 teks yang di-embed.
- **Kuota:** satu permintaan generasi 5 soal = 1 panggilan. Dengan 500 permintaan/hari (D-26), kapasitas sekitar 2.500 soal/hari dikurangi panggilan unggah materi pada hari yang sama. Token per menit tidak membatasi (15 panggilan/menit × ±3,5 ribu token ≈ 53 ribu dari 250 ribu). Perhitungan kuota per semester ditunda sesuai permintaan pengguna (12 materi per mata kuliah, bukan per dosen).
- Jawaban di-cache; menjalankan ulang notebook (Restart & Run All) menghasilkan keluaran yang sama tanpa panggilan baru (terverifikasi).
- **Gemini sering 503** ("high demand"): puluhan percobaan ulang selama eksperimen; satu episode 503 berlangsung lebih dari 3 menit, dan satu permintaan menggantung tanpa jawaban sampai proses dihentikan. Notebook kini memakai timeout 90 detik per panggilan, 5 percobaan ulang dengan jeda bertambah (30–150 detik), dan menandai panggilan yang tetap gagal sebagai `dilewati` agar run dapat dilanjutkan.

## 17. Kegagalan, keterbatasan, dan penyimpangan

- **Penyimpangan data (keputusan pengguna):** 3 dokumen dan 7 topik, di bawah kriteria awal §3.6 (≥ 4 dokumen, ≥ 8 topik). Materi kode (PHP, C) tidak diuji, sehingga mutu soal yang memuat kode program belum diketahui.
- **Penyimpangan penilaian (keputusan pengguna):** penilaian manual (24 + 20 soal) dilakukan oleh Claude Opus 5.5, bukan oleh pengguna atau dosen. Penilai berbeda dari model pembuat soal (Gemini), dan penilaian dilakukan buta terhadap konfigurasi, tetapi tetap bukan penilaian ahli manusia. Untuk Bab 4, disarankan penilaian ulang oleh dosen pada sampel konfigurasi akhir. Kolom `penilai` di `data/review/generation_review_r{n}.csv` mencatat ini.
- **Sampel kecil:** perbandingan prompt berdasar 8 soal per prompt; selisih B dan C tidak signifikan secara statistik.
- **Soal terlalu mudah:** kesesuaian kesulitan rata-rata 2,4–2,6; banyak soal mengingat fakta tunggal atau menyalin kalimat materi, dan esai kadang menyebut sendiri poin yang harus dijawab. Bloom pada konfigurasi akhir: 119 `understand`, 13 `apply`, 7 `remember`, 1 `analyze` dari 140. Model melabeli soal hafalan sebagai `understand`, jadi label Bloom dari model tidak dapat dipercaya.
- **Duplikasi antar panggilan:** dalam satu panggilan hampir tidak ada duplikat, tetapi soal dari tipe berbeda pada topik yang sama dapat menanyakan hal yang sama (2 dari 20 soal sampel, mis. instruction register sebagai PG dan JS).
- **Konteks tidak cukup tidak diakui:** `notes` tidak pernah diisi. Pada run awal yang memuat topik sangat pendek (Aturan Identifier, ±125 token; run 2026-12-16 yang kemudian dihapus), model tetap membuat 5 soal per tipe alih-alih membuat lebih sedikit.
- **Soal yang bergantung pada contoh di materi:** sesekali soal merujuk "contoh instruksi" tanpa menuliskan datanya (PG12), walaupun aturan prompt melarang.
- Kunci PG kadang pilihan terpanjang (3 dari 140) dan satuan pilihan tidak setara (1 soal).
- `topic_vector` hanya diuji dengan `used_count` = 0 (semua chunk belum pernah dipakai), sehingga efek "least-used" belum teruji.
- Perbandingan model (mis. Groq) tidak dilakukan di PoC-2.

## 18. Rekomendasi perubahan dokumen desain (disetujui dan diterapkan 2026-12-17 sebagai D-32)

| Dokumen | Bagian | Perubahan yang disarankan | Alasan |
|---|---|---|---|
| SYSTEM_ARCHITECTURE | §8.3, A-13 | Ukuran chunk target 350 token (bukan rentang 300–500) | Grounding tertinggi (§15.2) |
| SYSTEM_ARCHITECTURE, FEATURE_SCOPE | §8.2 dan §8.4, PROC | Deskripsi gambar (`fig-v4`) dibuat setelah segmentasi dan disisipkan saat chunking sebagai tahap pipeline | 15 % soal memakai isinya; grounding naik (§15.3) |
| SYSTEM_ARCHITECTURE, DATABASE_DESIGN | §9.1; §5.10 `retrieval_mode` default | Mode bawaan `topic`; `topic_vector` (M8) tetap sebagai pembanding untuk Bab 4, bukan default | Tidak ada perbedaan terukur; `topic` tanpa embedding (§15.4) |
| SYSTEM_ARCHITECTURE | §9.2 | Prompt mengikuti `gen-C-v1`: kaidah Puspendik per tipe, larangan pengetahuan luar, definisi tingkat kesulitan, level Bloom, satu contoh per tipe; konteks chunk bernomor | Terpilih dari penilaian manual (§15.1) |
| SYSTEM_ARCHITECTURE | §9.1 | Generasi dibagi per **5** soal per panggilan (bukan ≤ 10) | 10 soal menaikkan pelanggaran kaidah dan waktu (§15.7) |
| DATABASE_DESIGN | §5.11 | Tambah `source_quote` (text) dan `source_chunk_id` (uuid, NULL) pada `generated_questions`, ditampilkan di layar review | Memudahkan dosen memeriksa kunci terhadap materi; dipakai untuk pemeriksaan grounding otomatis |
| SYSTEM_ARCHITECTURE | §7 | Timeout per panggilan 90 detik; retry hingga 5 kali dengan jeda bertambah untuk 429/5xx dan galat koneksi | 503 berkepanjangan dan permintaan menggantung terjadi di PoC-2 (§16) |
| SYSTEM_ARCHITECTURE | §9.2 | Validasi tambahan: kunci PG bukan satu-satunya pilihan terpanjang (peringatan), kemiripan antar kandidat dalam satu generasi | Temuan §17 |
| DEVELOPMENT_PLAN | M7 | Perbaikan kalibrasi tingkat kesulitan di prompt (contoh per tingkat; larangan menyebut poin jawaban di soal esai) sebagai tugas M7, diuji ulang dengan penilaian dosen | Soal terlalu mudah (§17) |
| QUESTION_CRITERIA | §2.4 | Kriteria esai ES1–ES9 dicocokkan dengan redaksi asli panduan Puspendik | Disusun sebagai ringkasan untuk PoC-2 |

## 19. Gerbang PoC-2 (DEVELOPMENT_PLAN §3.8)

| Syarat | Status |
|---|---|
| (1) Notebook 02 memenuhi kriteria §3.6, atau penyimpangan diputuskan | Kriteria otomatis dan manual **terpenuhi** (§14). Penyimpangan data (3 dokumen/7 topik) dan penilai (Claude) **diputuskan pengguna** 2026-12-17 |
| (2) Bagian generasi POC_FINDINGS selesai (prompt, skema, model, temperature, `k`, batch, mode retrieval) dan keputusan PoC-1 yang ditunda dilengkapi | **Selesai** (§11–§17, §10) |
| (3) Dimensi embedding dikonfirmasi (A-04) | **Terkonfirmasi:** `gemini-embedding-001`, 768 dimensi |
| (4) Rekomendasi perubahan desain diputuskan | **Disetujui semua (2026-12-17)**, diterapkan di PROJECT_DECISIONS (D-32), SYSTEM_ARCHITECTURE §7–§9, DATABASE_DESIGN, FEATURE_SCOPE, SYSTEM_FLOW, DEVELOPMENT_PLAN M3/M7, QUESTION_CRITERIA |
