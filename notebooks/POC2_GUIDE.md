# Cara kerja PoC-2: dari chunk sampai jadi soal

## Gambaran besar

```
topik + chunk (PoC-1) → 1. pilih konteks → 2. susun prompt → 3. Gemini → 4. validasi → 5. evaluasi
                          (chunk mana)      (aturan soal)                  (bentuk benar?)  (otomatis + manual)
```

Notebook 02 tidak membaca file materi lagi. Ia memakai topik dan chunk yang sudah dibuat notebook 01 di `outputs/segmentation/`.

## 1. Memilih konteks

Satu permintaan soal = satu topik, satu tipe soal, satu tingkat kesulitan. Dari chunk topik itu diambil `k` chunk sebagai **konteks**:

| Mode | Cara memilih |
|---|---|
| `topic` | acak (di aplikasi: chunk yang paling jarang dipakai dulu, lalu acak) |
| `topic_vector` | chunk yang paling mirip dengan nama + deskripsi topik, diukur dengan embedding (kosinus) |

Chunk terpilih ditulis di prompt dengan nomor `[1]`, `[2]`, … sesuai urutan materi.

Topik uji: tiga topik PraktikumAngka (Representasi Bilangan Bulat, Floating-Point, Pengkodean Karakter; 12–21 chunk per topik), dua topik CT101 (berbahasa Inggris, dengan diagram; 3–6 chunk), dan dua topik Clustering (K-means, Pengukuran Jarak; 1–3 chunk). Pada topik yang chunk-nya ≤ `k`, kedua mode memilih chunk yang sama.

## 2. Menyusun prompt

| Varian | Isi |
|---|---|
| A | peran dosen, tugas, konteks, format keluaran |
| B | A + "hanya dari konteks", definisi tingkat kesulitan, kaidah penulisan soal (Puspendik) per tipe |
| C | B + level Bloom + satu contoh soal dari materi lain (basis data) |

Setiap soal wajib menyebut `source_chunk` (nomor konteks) dan `source_quote` (kutipan persis dari konteks). Keduanya dipakai untuk memeriksa apakah soal benar-benar bersumber dari materi.

## 3. Memanggil Gemini

Gemini diminta mengembalikan JSON sesuai skema (keluaran terstruktur). Jawaban disimpan di cache, jadi menjalankan ulang dengan prompt yang sama tidak memakai kuota. `MAX_NEW_CALLS` membatasi jumlah panggilan baru per run.

## 4. Validasi

Soal yang bentuknya salah dibuang, sama seperti nanti di aplikasi:

| Tipe | Harus |
|---|---|
| Pilihan ganda | tepat 1 opsi benar, opsi tidak kosong dan tidak kembar |
| Benar/salah | kunci `true` atau `false` |
| Jawaban singkat | kunci paling banyak 3 kata |
| Esai | ada jawaban model dan rubrik |

Selain itu dicatat **peringatan** yang tidak membuang soal, misalnya soal menyebut "pada slide", kunci PG paling panjang, atau kata mutlak di soal benar/salah.

## 5. Evaluasi

**Otomatis**, per konfigurasi:

- berapa persen panggilan menghasilkan JSON yang benar;
- berapa persen soal valid dibanding yang diminta;
- **grounding**: berapa persen kutipan sumbernya benar-benar ada di konteks;
- duplikasi: pasangan soal yang hampir sama dalam satu panggilan;
- token dan waktu.

**Manual**, karena ukuran otomatis tidak bisa menilai mutu soal. Template CSV diisi dengan rubrik 1–5 (relevansi, kejelasan, ketepatan, kesesuaian kesulitan), kelayakan (terima/edit/tolak), kunci benar (0/1), dan kode kaidah yang gagal dari `docs/QUESTION_CRITERIA.md`. Nama konfigurasi disembunyikan agar penilaian tidak bias.

## Tahapan eksperimen

Satu faktor diubah per tahap, yang lain tetap:

| Tahap | Yang dibandingkan | Dipilih oleh |
|---|---|---|
| P2.1 | prompt A / B / C | penilaian manual putaran 1 |
| P2.2 | ukuran chunk 200 / 350 / 500 | otomatis |
| P2.3 | varian `teks` / `gambar` | otomatis |
| P2.4 | mode `topic` / `topic_vector` | otomatis |
| P2.5 | `k` = 3 / 5 / 8 | otomatis |
| P2.6 | temperature 0.2 / 0.7 | otomatis |
| P2.7 | 5 / 10 soal per panggilan | otomatis |
| P2.8 | konfigurasi akhir, semua tipe | penilaian manual putaran 2 |

Pilihan otomatis mengambil skor tertinggi, tetapi bila selisihnya ≤ 0,02 (sekitar 1–3 soal, masih derau) nilai rancangan awal (`DEFAULTS`) dipertahankan. Pilihan bisa ditimpa lewat `DECISIONS` di sel konfigurasi. Hasil run 2026-12-17 ada di `docs/POC_FINDINGS.md` §11–§19.

## Langkah menjalankan

1. **Putaran 1:** Restart & Run All. Notebook berhenti setelah P2.1.
2. Salin `outputs/generation/generation_review_template_r1.csv` ke `data/review/generation_review_r1.csv` dan isi.
3. Isi `DECISIONS = {"prompt": "…"}` sesuai hasil penilaian.
4. **Putaran 2:** Restart & Run All. P2.2–P2.8 berjalan.
5. Salin `generation_review_template_r2.csv` ke `data/review/generation_review_r2.csv` dan isi, lalu Run All sekali lagi untuk melihat skornya.

## Keluaran

| Berkas | Isi |
|---|---|
| `outputs/generation/runs/{run}/{topik}__{tipe}.json` | konteks, soal, hasil validasi dan grounding per panggilan |
| `outputs/generation/stage_summary.csv` | metrik semua tahap |
| `outputs/generation/questions.csv` | semua soal beserta hasil validasi |
| `outputs/generation/_llm/`, `_embeddings.json` | cache |
| `data/review/generation_review_r{n}.csv` | hasil penilaian manual (di-commit) |
