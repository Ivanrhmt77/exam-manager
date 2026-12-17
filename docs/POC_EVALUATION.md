# Penjelasan Pengujian PoC-1 dan PoC-2

Penjelasan ringkas setiap pengujian PoC-1 dan PoC-2 (data, hasil, keputusan, alasan). Angka diambil dari [`POC_FINDINGS.md`](POC_FINDINGS.md).

---

# PoC-1: Memecah materi menjadi topik

## Data yang dipakai

| Materi | Format | Halaman | Jumlah topik di kunci |
|---|---|---|---|
| PraktikumAngka | PDF dokumen | 39 | 5 |
| Dasar Pemrograman C | PDF slide | 36 | 6 |
| Clustering | PDF slide | 35 | 5 |
| PHP Dasar | PDF slide | 18 | 2 |
| CT101 | PPTX | 22 | 4 |

**Kunci jawaban** adalah daftar topik dan halaman awal tiap topik. Kunci dibuat dulu sebagai draf, lalu Anda periksa.

## Metrik yang dipakai

- **F1 batas topik:** seberapa tepat sistem menebak halaman awal topik. Tebakan dianggap benar kalau meleset paling jauh 1 halaman. Nilainya 0 sampai 1, dan 1 berarti sempurna. Targetnya ≥ 0,7.
- **Nilai nama topik:** 0 salah, 1 kurang tepat, 2 tepat.
- **Koherensi:** apakah isi satu topik nyambung, dinilai 1–5. Targetnya ≥ 3,5.

---

## Uji 1.1: Cara memecah topik

**Yang diuji:** empat cara memecah materi.

| Cara | Penjelasan |
|---|---|
| `numbering` | Memakai judul bernomor (1., 1.1, Bab 2). Tanpa LLM |
| `overview` | Memakai daftar isi atau slide "Outline" di awal materi |
| `full_llm` | LLM membaca seluruh materi lalu menentukan topik |
| `baseline` | Bagi rata begitu saja. Hanya sebagai pembanding |

**Hasil F1:**

| Materi | Cara yang dipilih otomatis | F1 cara terpilih | F1 kalau semua pakai `full_llm` | F1 baseline |
|---|---|---|---|---|
| PraktikumAngka | numbering | 1,00 | 1,00 | 0,50 |
| Dasar C | overview | 1,00 | 0,57 | 0,40 |
| Clustering | full_llm | 0,75 | 0,75 | 0,25 |
| PHP Dasar | overview | 1,00 | 0,40 | 0,00 |
| CT101 | overview | 1,00 | 0,75 | 0,67 |
| **Rata-rata** | | **0,95** | 0,69 | 0,36 |

**Keputusan:** cara dipilih berurutan. Pakai `numbering` dulu. Kalau judul bernomor tidak ada, pakai `overview`. Kalau daftar isi juga tidak ada, baru pakai `full_llm`.

**Alasan:**
- `numbering` dan `overview` selalu benar (F1 1,0) pada semua materi yang memakainya.
- `full_llm` paling lemah (rata-rata 0,69) dan hasilnya berubah-ubah kalau masukan sedikit berbeda. Jadi `full_llm` hanya dipakai sebagai cadangan terakhir, dan hasilnya boleh diedit dosen.
- Semua cara jauh lebih baik dari baseline (0,36), artinya cara ini memang bekerja, bukan kebetulan.

---

## Uji 1.2: Kualitas nama dan isi topik (penilaian manual oleh Anda)

**Data:** 24 topik dari PHP Dasar dan Clustering.

**Hasil:**
- Nama topik: 24 dari 24 dapat nilai 2 (tepat).
- Koherensi: rata-rata 4,4 dari 5 pada cara terpilih (target ≥ 3,5).
- Satu catatan dari Anda: di Clustering, dua topik ("Hierarchical Clustering" dan "Pengukuran Jarak") seharusnya satu topik. Inilah penyebab F1 Clustering hanya 0,75.

**Keputusan:** prompt segmentasi `seg-v2` dipakai.

**Alasan:** nama topik semuanya tepat dan isi topik nyambung, di atas target.

---

## Uji 1.3: Prompt deskripsi gambar

**Yang diuji:** tiga versi prompt untuk mendeskripsikan gambar di materi. Setiap gambar dinilai 0 (salah), 1 (sebagian), atau 2 (benar dan lengkap).

| Versi | Gambar dinilai | Hasil | Masalah |
|---|---|---|---|
| fig-v2 | 12 | 6 benar, 4 sebagian, 2 salah | Objek kurang lengkap |
| fig-v3 | 5 | 5 benar | Terlalu rinci; logo ikut dideskripsikan |
| fig-v4 | 12 | **12 benar** | Hanya bagian bermakna yang dideskripsikan |

**Keputusan:** pakai `fig-v4`.

**Alasan:** semua gambar yang dinilai dideskripsikan benar dan lengkap, tanpa hal yang tidak penting seperti logo. Catatan: yang dinilai baru gambar kode dan tabel, diagram belum.

---

## Uji 1.4: Apakah deskripsi gambar membantu memecah topik?

**Yang diuji:** segmentasi dengan teks saja dibandingkan teks ditambah deskripsi gambar.

**Hasil:** deskripsi gambar tidak memperbaiki segmentasi, malah merusak. Pada CT101, F1 turun dari 1,0 ke 0,5.

**Keputusan:** segmentasi memakai teks saja. Deskripsi gambar baru disisipkan sesudahnya, saat materi dipotong menjadi chunk.

**Alasan:** deskripsi gambar tidak menambah informasi tentang batas topik, tetapi mengubah susunan masukan sehingga LLM menebak berbeda. Apakah deskripsi gambar berguna untuk soal diuji di PoC-2 (Uji 2.3).

---

## Uji 1.5: Cara membaca tabel PDF

**Yang diuji:** tabel PDF dibaca sel demi sel, dibandingkan disusun ulang per baris.

**Hasil:** pada PraktikumAngka, chunk yang terpotong-potong turun dari 21 dari 95 menjadi 8 dari 98.

**Keputusan:** tabel PDF disusun ulang per baris.

**Alasan:** isi tabel jadi utuh dan bisa dipahami LLM.

---

## Ringkasan PoC-1

| Kriteria | Target | Hasil | Lulus? |
|---|---|---|---|
| F1 batas topik | ≥ 0,7 | 0,95 | Ya |
| Lebih baik dari baseline | ya | 0,95 vs 0,36 | Ya |
| Koherensi topik | ≥ 3,5 | 4,4 | Ya |

---

# PoC-2: Membuat soal dari topik

## Data yang dipakai

- **7 topik** dari 3 materi:
  - PraktikumAngka (3 topik, bahasa Indonesia);
  - CT101 (2 topik, bahasa Inggris);
  - Clustering (2 topik).
- **4 tipe soal:** pilihan ganda (PG), benar/salah (BS), jawaban singkat (JS), dan esai.
- **Satu permintaan** ke LLM menghasilkan 5 soal dari satu tipe untuk satu topik.
- **Jumlah soal per pilihan:**
  - Uji 2.1–2.3: 7 topik × 4 tipe × 5 soal = **140 soal**.
  - Uji 2.4–2.7: hanya PG dan JS, jadi 7 × 2 × 5 = **70 soal**.

**Cara menguji:** satu hal diubah per uji, yang lain tetap. Pilihan yang menang dipakai di uji berikutnya.

## Metrik yang dipakai

| Metrik | Artinya |
|---|---|
| **Valid** | Format soal benar. Contoh: PG punya tepat 1 jawaban benar, JS jawabannya paling banyak 3 kata |
| **Grounded** | Soal diambil dari materi. LLM wajib memberi kutipan materi; kutipan itu dicek benar-benar ada di materi |
| **Duplikat** | Ada dua soal yang terlalu mirip dalam satu permintaan |
| **Peringatan kaidah** | Soal yang melanggar kaidah Puspendik yang bisa dicek otomatis: kunci PG paling panjang, angka tidak urut, kata mutlak di BS, merujuk "gambar di atas", bukan bahasa Indonesia |
| **Skor** | valid × grounded × (1 − duplikat). Makin dekat ke 1 makin baik |

**Aturan memilih:** skor tertinggi menang. Kalau selisih skor ≤ 0,02, hasilnya dianggap sama, karena bedanya hanya 1–3 soal. Pada kasus seri, pengaturan awal dipertahankan.

---

## Uji 2.1: Prompt

**Yang diuji:** tiga versi prompt.

| Prompt | Isi |
|---|---|
| A | Perintah sederhana: buat soal dari materi ini |
| B | A ditambah aturan kaidah Puspendik per tipe soal |
| C | B ditambah level Bloom dan satu contoh soal per tipe |

**Data:** 140 soal per prompt (chunk 350, tanpa deskripsi gambar).

**Hasil otomatis:**

| Prompt | Valid | Grounded | Duplikat | Peringatan kaidah | Token prompt | Skor |
|---|---|---|---|---|---|---|
| A | 100 % | 97,9 % | 0,0 % | **10,7 %** | 1.533 | 0,979 |
| B | 100 % | 98,6 % | 1,1 % | 3,6 % | 1.947 | 0,975 |
| C | 99,3 % | 97,8 % | 0,4 % | 4,3 % | 2.320 | 0,967 |

Skor ketiganya seri (selisih ≤ 0,02), jadi metrik otomatis belum bisa membedakan. Karena itu dinilai manual, yaitu 8 soal per prompt, dinilai tanpa tahu asal promptnya.

**Hasil manual:**

| Prompt | Diterima tanpa edit | Soal melanggar kaidah | Kunci benar |
|---|---|---|---|
| A | 37,5 % | 50 % | 100 % |
| B | 62,5 % | 25 % | 100 % |
| C | **75 %** | 25 % | 100 % |

**Keputusan:** prompt **C**.

**Alasan:**
- Prompt A melanggar kaidah paling banyak (10,7 %, kira-kira tiga kali B dan C).
- C paling banyak diterima tanpa edit.
- C lebih mahal sekitar 370 token per permintaan, tetapi ini tidak masalah karena batas kuota Gemini adalah jumlah permintaan per hari, bukan token.
- Catatan: sampel manualnya kecil (8 soal), jadi selisih B dan C belum kuat. B bisa jadi cadangan yang lebih hemat.

---

## Uji 2.2: Ukuran chunk

**Yang diuji:** materi dipotong per 200, 350, atau 500 token.

**Data:** 140 soal per ukuran (prompt C).

**Hasil:**

| Ukuran | Valid | Grounded | Duplikat | Peringatan kaidah | Skor |
|---|---|---|---|---|---|
| 200 | 99,3 % | 95,7 % | 0,4 % | 7,9 % | 0,946 |
| **350** | 99,3 % | **97,8 %** | 0,4 % | **4,3 %** | **0,967** |
| 500 | 100 % | 94,3 % | 1,4 % | 5,0 % | 0,930 |

**Keputusan:** **350 token**.

**Alasan:**
- Skor, grounded, dan peringatan kaidahnya paling baik.
- Chunk 200 memotong penjelasan terlalu pendek, jadi kutipan sering tidak utuh dan pelanggaran kaidah naik.
- Chunk 500 terlalu panjang, jadi soal lebih sering melenceng dari kutipannya.

---

## Uji 2.3: Deskripsi gambar

**Yang diuji:** chunk berisi teks saja, dibandingkan teks ditambah deskripsi gambar dari PoC-1.

**Data:** 140 soal per varian (prompt C, chunk 350).

**Hasil:**

| Varian | Valid | Grounded | Duplikat | Peringatan kaidah | Skor |
|---|---|---|---|---|---|
| teks | 99,3 % | 97,8 % | 0,4 % | 4,3 % | 0,967 |
| **gambar** | **100 %** | **99,3 %** | 0,4 % | 5,0 % | **0,989** |

**Keputusan:** deskripsi gambar **dipakai**.

**Alasan:**
- Skornya lebih tinggi dan grounded naik ke 99,3 %.
- 21 dari 140 soal (15 %) memakai isi deskripsi gambar. Sebagian informasinya hanya ada di gambar, misalnya ilustrasi kegagalan K-means.
- Kekurangannya: setiap unggah materi butuh sekitar 2 panggilan LLM tambahan.

---

## Uji 2.4: Cara memilih chunk

**Yang diuji:** cara memilih potongan materi yang dikirim ke LLM.

| Mode | Penjelasan |
|---|---|
| `topic` | Ambil chunk dari topik itu (tanpa embedding) |
| `topic_vector` | Ambil chunk dari topik itu, diurutkan berdasarkan kemiripan embedding |

**Data:** 70 soal per mode (PG dan JS).

**Hasil:**

| Mode | Valid | Grounded | Duplikat | Peringatan kaidah | Skor |
|---|---|---|---|---|---|
| **topic** | 100 % | 100 % | 0,7 % | 5,7 % | 0,993 |
| topic_vector | 100 % | 100 % | 0,7 % | 0,0 % | 0,993 |

**Keputusan:** **`topic`**.

**Alasan:**
- Skor keduanya sama persis.
- `topic` lebih sederhana karena tidak butuh embedding, pgvector, atau kuota embedding.
- Selisih peringatan kaidah 5,7 % vs 0 % hanya 4 soal dari 70, jadi masih dianggap derau.
- Catatan: topik uji relatif pendek. Manfaat `topic_vector` mungkin baru terlihat pada topik yang sangat panjang, dan itu belum diuji.

---

## Uji 2.5: Jumlah chunk (k)

**Yang diuji:** berapa chunk yang dikirim ke LLM per permintaan: 3, 5, atau 8.

**Data:** 70 soal per nilai k.

**Hasil:**

| k | Valid | Grounded | Duplikat | Peringatan kaidah | Token prompt | Skor |
|---|---|---|---|---|---|---|
| 3 | 98,6 % | 98,6 % | 1,5 % | 5,8 % | 1.934 | 0,958 |
| **5** | 100 % | 100 % | 0,7 % | 5,7 % | 2.378 | **0,993** |
| 8 | 100 % | 100 % | 1,4 % | 1,4 % | 2.827 | 0,986 |

**Keputusan:** **k = 5**.

**Alasan:**
- Skornya tertinggi.
- k = 3 terlalu sedikit konteks, sehingga valid dan grounded turun.
- k = 8 menambah sekitar 450 token per permintaan tanpa menaikkan skor. Skornya seri dengan k = 5, jadi nilai awal (5) dipertahankan.

---

## Uji 2.6: Temperature

**Yang diuji:** tingkat "kreativitas" LLM, yaitu 0,2 (lebih konsisten) atau 0,7 (lebih bervariasi).

**Data:** 70 soal per nilai.

**Hasil:**

| Temperature | Valid | Grounded | Duplikat | Peringatan kaidah | Skor |
|---|---|---|---|---|---|
| **0,2** | 100 % | 100 % | 0,7 % | 5,7 % | 0,993 |
| 0,7 | 100 % | 100 % | 0,7 % | 5,7 % | 0,993 |

**Keputusan:** **0,2**.

**Alasan:** hasilnya sama persis, jadi nilai awal dipertahankan. Nilai 0,2 juga membuat hasil lebih stabil kalau dijalankan ulang.

---

## Uji 2.7: Jumlah soal per permintaan

**Yang diuji:** satu permintaan menghasilkan 5 atau 10 soal.

**Data:** 70 soal (5 per permintaan) dan 140 soal (10 per permintaan).

**Hasil:**

| Soal per permintaan | Valid | Grounded | Duplikat | Peringatan kaidah | Waktu | Skor |
|---|---|---|---|---|---|---|
| **5** | 100 % | 100 % | 0,7 % | **5,7 %** | 5,9 detik | **0,993** |
| 10 | 97,1 % | 99,3 % | 0,3 % | 11,8 % | 8,2 detik | 0,961 |

**Keputusan:** **5 soal per permintaan**. Kalau dosen minta lebih dari 5, permintaannya dibagi per 5.

**Alasan:**
- Dengan 10 soal, pelanggaran kaidah naik dua kali lipat (5,7 % → 11,8 %).
- Ada 4 soal yang tidak valid: 3 jawaban singkat lebih dari 3 kata, dan 1 PG yang jumlah jawaban benarnya bukan satu.
- Waktu tunggu juga lebih lama.

---

## Uji 2.8: Konfigurasi akhir

**Pengaturan:** prompt C, chunk 350, dengan deskripsi gambar, mode `topic`, k = 5, temperature 0,2, 5 soal per permintaan.

**Data:** 140 soal otomatis; 20 soal dinilai manual.

| Kriteria | Target | Hasil | Lulus? |
|---|---|---|---|
| Format valid | ≥ 95 % | 100 % | Ya |
| Grounded | ≥ 85 % | 99,3 % | Ya |
| Duplikat | < 10 % | 0,4 % | Ya |
| Relevan / jelas / benar (manual, 1–5) | ≥ 3,5 | 5,0 / 4,8 / 5,0 | Ya |
| Layak pakai (manual) | ≥ 70 % | 100 % (85 % tanpa edit) | Ya |
| Kunci jawaban benar (manual) | — | 100 % | — |

**Keputusan:** konfigurasi ini dipakai untuk aplikasi (menunggu persetujuan Anda di POC_FINDINGS §18).

**Alasan:** semua target tercapai.

---

## Kelemahan yang perlu diingat

1. **Penilai manual PoC-2 adalah Claude, bukan dosen.** Sebaiknya nanti dosen menilai ulang sampel soal final.
2. **Sampel manual kecil:** 8 soal per prompt dan 20 soal final.
3. **Soal cenderung terlalu mudah.** Kesesuaian tingkat kesulitan hanya sekitar 2,5 dari 5, dan kebanyakan soal sifatnya mengingat atau memahami. Ini akan diperbaiki di M7.
4. **Data sedikit:** 3 materi dan 7 topik. Materi berisi kode program (PHP, C) belum diuji untuk pembuatan soal.
5. **Target dan ambang tidak dari jurnal.** Target (F1 ≥ 0,7, nilai ≥ 3,5, layak ≥ 70 %) berasal dari rencana proyek. Ambang grounded 80 % dan duplikat 85 % ditetapkan saat eksperimen. Yang punya rujukan resmi hanya kaidah penulisan soal Puspendik.
