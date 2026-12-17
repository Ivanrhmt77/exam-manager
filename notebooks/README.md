# Notebook eksperimen (PoC)

Eksperimen PoC sesuai `docs/DEVELOPMENT_PLAN.md` §3. Folder ini tidak diimpor oleh `server/` dan tidak masuk image Docker.

| Notebook | Isi |
|---|---|
| `01_topic_segmentation.ipynb` | PoC-1: ekstraksi, pre-processing, segmentasi topik, chunking, evaluasi. Cara kerjanya: [`POC1_GUIDE.md`](POC1_GUIDE.md) |
| `02_question_generation.ipynb` | PoC-2: generasi soal dari topik dan chunk keluaran notebook 01, perbandingan prompt dan parameter, evaluasi otomatis dan manual. Cara kerjanya: [`POC2_GUIDE.md`](POC2_GUIDE.md). Jalankan setelah notebook 01 |
| `03_final_generation.ipynb` | Generasi soal dengan konfigurasi terpilih PoC-2 (D-32) untuk satu topik terpilih per materi (atur di `TOPICS`; kosongkan untuk semua topik), evaluasi otomatis per dokumen/tipe/topik, dan penilaian manual opsional. Konfigurasi di satu dict `CONFIG`; ubah satu nilai untuk mencoba konfigurasi lain. Jalankan setelah notebook 01 |

## Persiapan (sekali)

1. Pasang ekstensi VS Code **Python** dan **Jupyter** (Microsoft).
2. Dari folder `notebooks/`, buat environment dan pasang dependency:

   ```powershell
   py -3.12 -m venv .venv
   .venv\Scripts\python -m pip install -r requirements.txt
   ```

3. Salin `.env.example` menjadi `.env`, lalu isi `LLM_API_KEY` dan `LLM_MODEL` (nama model Gemini, D-26). `LLM_MODEL_STRONG` opsional untuk pembanding. `EMBEDDING_MODEL` opsional (bawaan `gemini-embedding-001`, 768 dimensi) untuk mode `topic_vector` di notebook 02. Jangan commit `.env`.
4. Buka notebook, pilih kernel `.venv`, lalu **Restart & Run All**.

Tanpa API key notebook tetap berjalan: metode `numbering` dan `baseline` tetap dihitung, sedangkan `overview` dan `full_llm` ditandai `skipped`.

## Data

| Lokasi | Isi | Di-commit |
|---|---|---|
| `data/raw/` | Materi uji (PDF, DOCX, PPTX, TXT). Tambah berkas lalu Run All untuk mencoba materi lain | Tidak (hak cipta) |
| `data/gold/{doc}.json` | Label emas topik, dibuat manual sebelum melihat hasil | Ya |
| `data/review/manual_review.csv` | Penilaian manual (salinan `manual_review_template.csv` yang sudah diisi) | Ya |
| `data/review/figure_review_{versi}.csv` | Penilaian deskripsi gambar per versi prompt (salinan `figure_review_template.csv`, kolom `correct` 0/1/2), mis. `figure_review_fig-v3.csv` | Ya |
| `data/review/final_review.csv` | Penilaian manual soal notebook 03 (salinan `final_review_template.csv` yang sudah diisi) | Ya |
| `data/review/generation_review_r{n}.csv` | Penilaian manual soal PoC-2 putaran 1 (prompt) dan 2 (konfigurasi akhir), salinan `generation_review_template_r{n}.csv` yang sudah diisi | Ya |
| `data/MANIFEST.md` | Daftar dokumen uji dan karakteristiknya | Ya |

`doc` adalah nama berkas tanpa ekstensi, huruf kecil, dengan karakter selain huruf/angka diganti `_`. Contoh: `Dasar Pemrograman C.pdf` → `dasar_pemrograman_c`.

Format label emas (halaman sampul, latihan, dan referensi tidak dijadikan topik):

```json
{
  "doc": "dasar_pemrograman_c",
  "topics": [
    {"name": "Tipe Data Standar", "start_page": 3, "end_page": 4},
    {"name": "Aturan Pendefinisian Identifier", "start_page": 5, "end_page": 5}
  ]
}
```

Untuk DOCX/TXT yang tidak punya halaman, pakai `start_index`/`end_index` (indeks elemen di `02_elements_clean.json`).

## Keluaran

`outputs/segmentation/{doc}/`: `01_elements_raw.json`, `02_elements_clean.json`, `02_removed.json`, `03_structure.json`, `04_llm/` (cache jawaban LLM), `04_segments.{metode}.json`, `05_chunks.{metode}.json`, `06_evaluation.json`. Folder `{doc}__gambar/` berisi tahap yang sama untuk varian dengan deskripsi gambar, ditambah `01_figures.json` (halaman/slide/gambar kandidat dan deskripsinya) dan `01_figures_llm/` (cache jawaban Gemini). Ringkasan lintas dokumen: `summary.csv`, `comparison_variants.csv` (varian `teks` vs `gambar`), `manual_review_template.csv`, dan `figure_review_template.csv` (hanya untuk dokumen di `MANUAL_REVIEW_DOCS` dan `FIGURE_REVIEW_DOCS`, diatur di sel konfigurasi). Folder `outputs/` tidak di-commit. Hapus `04_llm/` untuk memaksa panggilan ulang LLM.

`outputs/generation/` (notebook 02): `runs/{run}/{topik}__{tipe}.json` (konteks, soal, validasi, grounding per panggilan), `stage_summary.csv`, `questions.csv`, template penilaian `generation_review_template_r{n}.csv`, serta cache `_llm/` dan `_embeddings.json`.

`outputs/final_generation/` (notebook 03): `runs/{run}/{topik}__{tipe}.json`, `questions__{run}.csv` dan `questions__{run}.md` (semua soal, mudah dibaca), `summary__{run}.csv`, `final_review_template.csv`, dan cache `_llm/`. Nama run memuat seluruh `CONFIG`. Cache notebook 02 ikut dibaca sehingga prompt yang identik tidak memanggil LLM lagi.

## Catatan

- PDF dibaca dengan `pdfminer.six`. DLL PyMuPDF diblokir Windows Smart App Control di laptop pengembang. Pilihan library PDF untuk server diputuskan di `docs/POC_FINDINGS.md`.
- Tabel di PDF disusun ulang per baris (sel dipisah ` | `) berdasarkan posisi teks (`PDF_TABLES`). Grafik atau diagram yang berisi angka sumbu kadang ikut terbaca sebagai tabel; isinya memang tidak bermakna tanpa gambar.
- Varian `gambar` (`FIGURE_DESCRIPTIONS`) mengirim gambar ke Gemini untuk dideskripsikan (PDF: potongan halaman; PPTX/DOCX: berkas gambar asli beserta teks di sekitarnya), lalu membandingkannya dengan varian `teks`. Dokumen tanpa gambar dan TXT dilewati. Shape, SmartArt, dan chart bawaan PPTX/DOCX tidak ikut karena bukan berkas gambar. Bila Gemini sedang penuh (503), dokumen itu ditandai `failed`; jalankan ulang, karena yang sudah berhasil diambil dari cache.
- Panggilan LLM diberi jeda `MIN_SECONDS_BETWEEN_CALLS` agar tidak melewati batas RPM kuota gratis.
