# ExamManager — Development Plan

> Roadmap implementasi. Scope: [`FEATURE_SCOPE.md`](FEATURE_SCOPE.md) (ID fitur dirujuk di bawah). Arsitektur: [`SYSTEM_ARCHITECTURE.md`](SYSTEM_ARCHITECTURE.md). Migration: [`DATABASE_DESIGN.md`](DATABASE_DESIGN.md) §14.

## 1. Fase dan urutan pengerjaan

Urutan yang dipilih: **fondasi aplikasi dikerjakan lebih dulu (refactor sesuai audit, auth, admin), lalu kedua PoC berurutan (segmentasi, kemudian generasi soal dari chunk hasil segmentasi) sebelum kode AI apa pun ditulis di aplikasi** (D-28). Fondasi tidak bergantung pada hasil eksperimen, sedangkan pendekatan segmentasi dan generasi soal harus tervalidasi sebelum kodenya ditulis. Beberapa keputusan segmentasi (ukuran chunk, deskripsi gambar) baru dapat dinilai dari kualitas soal, sehingga PoC-2 mendahului M3.

```mermaid
flowchart LR
    P1["Fase 1<br/>Perencanaan<br/>(selesai)"] --> F["Fase 2<br/>Fondasi<br/>M0 M1 M2"] --> X1["PoC-1<br/>Notebook 01<br/>segmentasi"] --> X2["PoC-2<br/>Notebook 02<br/>generasi soal"] --> A["Fase 3a<br/>Pipeline materi<br/>M3 M4 M5"] --> M6["M6<br/>Bank soal"] --> B["Fase 3b<br/>Generasi<br/>M7"] --> U["Fase 3c<br/>Tahap Ujian<br/>M8 M9 M10"] --> P4["Fase 4<br/>Integrasi dan evaluasi<br/>M11"]
```

| Tahap | Isi | Gerbang keluar |
|---|---|---|
| **1. Perencanaan & desain** | Konteks, scope, database, arsitektur, alur, UI, rencana | Dokumen final (selesai) |
| **2. Fondasi (M0–M2)** | Refactor backend, auth sederhana, migrasi frontend ke Vite, admin user/mata kuliah/kelas | Admin dan login berjalan; tes lulus |
| **PoC-1** | Notebook 01: ekstraksi dan segmentasi topik (§3) | Keputusan segmentasi tercatat di `docs/POC_FINDINGS.md` |
| **PoC-2** | Notebook 02: generasi soal dari chunk keluaran PoC-1 | Keputusan generasi, ukuran chunk, dan deskripsi gambar tercatat di `POC_FINDINGS.md` |
| **3a. Pipeline materi (M3–M5)** | Porting hasil PoC-1 dan PoC-2, upload materi, ekstraksi, segmentasi, topik, chunk | Materi menjadi topik dan chunk di UI |
| **M6** | Bank soal manual (tidak bergantung AI) | Bank soal berjalan |
| **3b. Generasi (M7)** | Generasi, review, retrieval berbasis topik | Alur materi → soal → bank soal end-to-end |
| **3c. Tahap Ujian (M8–M10, D-46)** | Paket soal manual/otomatis, ujian dari paket + unduh naskah (M8, D-47), ujian online + penilaian PG/BS/isian singkat (M9), penilaian esai LLM mengikuti PA Salsabilla tanpa PoC-3 (M10, D-55) | Alur bank soal → paket soal → ujian → naskah/ujian online → nilai terbit berjalan end-to-end |
| **4. Integrasi & evaluasi (M11)** | Pengujian end-to-end, evaluasi terhadap tujuan | Skenario demo dan data evaluasi |

**Aturan gerbang:**
- **M0–M2 dan M6 boleh dikerjakan tanpa PoC** (tidak memuat logika AI).
- **PoC-2 dimulai setelah gerbang PoC-1**; keputusan PoC-1 yang bergantung pada kualitas soal boleh ditandai "diputuskan di PoC-2".
- **M3–M5 (ekstraksi, segmentasi, chunking, `llm.py`) tidak dimulai sebelum gerbang PoC-1 dan PoC-2 terpenuhi** (§3.8).
- **M7 (generasi, retrieval) tidak dimulai sebelum PoC-2 memenuhi gerbangnya.**
- **M8 dan M9 tidak memuat LLM.** PoC-3 dibatalkan (D-55): M10 langsung menerapkan metode PA Salsabilla, dan kesesuaian usulan AI dengan nilai dosen diukur di M11.
- Tidak ada kode AI di `server/` yang mendahului PoC-nya.
- Notebook hanya lingkungan eksperimen; bukan bagian runtime aplikasi dan tidak diimpor oleh `server/`.


## 2. Prinsip perencanaan

- **End-to-end per milestone** (DB → API → UI → tes), bukan semua frontend dahulu.
- **Risiko terbesar divalidasi paling awal.** Fondasi dikerjakan dulu; segmentasi topik dan kualitas soal (inti penelitian) diuji di PoC tepat sebelum kode AI terkait ditulis.
- **Ukuran relatif, tanpa tanggal** (A-01): S ≈ 2–4 hari kerja, M ≈ 1 minggu, L ≈ 2 minggu.
- **Satu milestone selesai = tes lulus + dokumen yang berubah diperbarui + commit.**
- Migration dibuat **per milestone yang membutuhkannya**.
- Hasil PoC yang menyimpang dari dokumen desain ditulis sebagai **rekomendasi** di `POC_FINDINGS.md`; dokumen desain baru diubah setelah disetujui pengguna (CLAUDE.md §10).
- Di luar scope: fitur Ditunda (Tahap 2).

## 3. Eksperimen (PoC) dengan Jupyter Notebook

Status: **PoC-1 selesai (2026-12-16): `notebooks/01_topic_segmentation.ipynb` dijalankan dengan Gemini (`gemini-3.5-flash-lite`) pada 5 dokumen (4 PDF, 1 PPTX) berlabel emas; F1 `auto` rata-rata 0,95; penilaian manual topik dan deskripsi gambar sudah diisi; rekomendasi di `POC_FINDINGS.md` disetujui dan diterapkan (D-29). PoC-2: eksperimen selesai (2026-12-17) dengan `notebooks/02_question_generation.ipynb` pada 3 dokumen/7 topik (PraktikumAngka, CT101, Clustering); konfigurasi terpilih dan capaian kriteria di `POC_FINDINGS.md` §11–§19; rekomendasi §18 disetujui dan diterapkan (D-32); **PoC-2 selesai (gerbang terpenuhi 2026-12-17)**. Berikutnya M3.** E0: dokumen uji (5 dokumen berlabel emas), API key, `requirements.txt`, `.env.example`, dan `.gitignore` selesai. **PoC-3 (notebook 04, penilaian esai, D-46): dibatalkan (D-55), §3.10 hanya arsip rencana.**

### 3.1 Urutan

```mermaid
flowchart LR
    M2["M2 selesai"] --> E0["E0 Persiapan<br/>provider, dokumen, label emas"] --> E1["PoC-1<br/>Notebook 01<br/>segmentasi"] --> D1["Catat keputusan<br/>POC_FINDINGS bagian 1"] --> E2["PoC-2<br/>Notebook 02<br/>generasi soal"] --> D2["Catat keputusan<br/>POC_FINDINGS bagian 2"] --> M3["M3 - M5"]
    M3 --> M6["M6"] --> M7["M7"]
    E1 -. "chunk keluaran segmentasi (JSON)" .-> E2
```

- **PoC-1** dikerjakan setelah M2. **PoC-2** dikerjakan langsung setelah PoC-1 dan sebelum M3 (D-28); ia memakai chunk keluaran PoC-1 (`outputs/segmentation/`), bukan data dari aplikasi.
- Keputusan PoC-1 yang bergantung pada kualitas soal (ukuran chunk, susun ulang tabel, deskripsi gambar) dicatat sebagai "diputuskan di PoC-2" lalu dilengkapi di `POC_FINDINGS.md` setelah PoC-2.
- Selama PoC berlangsung, pekerjaan aplikasi yang tidak memuat AI (mis. M6) boleh berjalan.

**E0 — Persiapan (sebelum PoC-1):** (1) provider LLM Gemini (D-26): buat API key dan simpan di `notebooks/.env`; (2) kumpulkan dokumen uji dan catat di `MANIFEST.md`; (3) buat label emas untuk ≥ 6 dokumen; (4) siapkan `notebooks/requirements.txt` dan `.env.example`; (5) tambahkan `notebooks/.env` dan `notebooks/outputs/` ke `.gitignore` (perubahan di luar dokumentasi; dilakukan saat E0 dimulai dan atas persetujuan pengguna). Untuk PoC-2 cukup menambah rubrik dan, bila ada, penilai kedua.

### 3.2 Struktur direktori

```text
notebooks/
├─ README.md                  # cara menyiapkan environment dan menjalankan
├─ requirements.txt           # dependency khusus notebook (terpisah dari server/)
├─ .env.example               # LLM_API_KEY, LLM_MODEL, LLM_MODEL_STRONG, EMBEDDING_MODEL (tanpa nilai rahasia)
├─ 01_topic_segmentation.ipynb
├─ 02_question_generation.ipynb
├─ data/
│  ├─ raw/                    # dokumen uji (tidak di-commit bila berhak cipta / besar)
│  ├─ gold/                   # label topik manual per dokumen (JSON)
│  ├─ review/                 # penilaian manual segmen (CSV)
│  └─ MANIFEST.md             # daftar dokumen: sumber, format, jumlah halaman, karakteristik
└─ outputs/                   # keluaran run (elements, segmen, soal, skor); di-gitignore
   ├─ segmentation/
   └─ generation/
```

`notebooks/` berada di root repo, di luar `server/` dan `client/`; tidak masuk image Docker. `.env` dan `outputs/` tidak boleh di-commit. Logika pembantu dijaga **di dalam notebook** (sel fungsi) agar tidak membangun paket tersendiri; bila fungsi sudah stabil, ia dipindah ke modul aplikasi pada M3, bukan diimpor dari notebook.

### 3.3 Dependency dan kebutuhan data (belum dipasang)

| Kebutuhan | Rincian |
|---|---|
| Python | Versi sama dengan server (3.12), virtual environment terpisah |
| Notebook | `jupyterlab` (atau `notebook`), `ipykernel` |
| Ekstraksi dokumen | `pdfminer.six`, `python-docx`, `python-pptx`; `pypdf` untuk memotong halaman PDF yang dikirim ke Gemini (varian deskripsi gambar). Notebook memakai `pdfminer.six`, bukan `pymupdf`, karena DLL PyMuPDF diblokir Windows Smart App Control di laptop pengembang. Library PDF untuk server diputuskan di POC_FINDINGS |
| LLM | `google-genai` (D-26) + `pydantic` untuk validasi keluaran |
| Analisis | `pandas` untuk tabel hasil; `matplotlib` bila perlu grafik sederhana |
| Embedding (opsional di PoC) | Panggilan embedding provider yang sama + `numpy` untuk kosinus (cukup untuk membandingkan konteks; tanpa database) |
| Kunci API | Disimpan di `notebooks/.env` lokal; kuota provider perlu dipastikan (A-02) |
| Semua versi | Dipin di `notebooks/requirements.txt` agar reproducible |

**Data yang dibutuhkan:**

- **Dokumen uji, 8–12 berkas** dari materi kuliah nyata (izin penggunaan perlu dipastikan), mencakup: PDF slide dosen, PDF modul/buku bab, DOCX terstruktur dengan heading, PPTX, TXT; dengan/tanpa penomoran judul; dengan/tanpa daftar isi/outline; panjang pendek (≤ 10 halaman) hingga panjang (≥ 50 halaman); minimal 2 mata kuliah berbeda. Sertakan 1–2 kasus sulit (PDF hampir tanpa struktur, banyak gambar).
- **Label emas (gold):** untuk ≥ 6 dokumen, daftar topik dan batas manual (judul topik + elemen/halaman awal-akhir), dibuat oleh Anda atau dosen pengampu.
- **Rubrik penilaian soal** (§3.6) dan, bila memungkinkan, **penilai manusia kedua** (dosen) untuk sampel soal.

### 3.4 Notebook 01 — `01_topic_segmentation.ipynb`

**Tujuan (sesuai permintaan):** menguji ekstraksi, pendekatan segmentasi, kebermaknaan batas topik, ketahanan lintas format dan karakteristik dokumen, dan kualitas sebelum dipakai generasi soal.

**Isi notebook:**

**Tahapan dan keluaran (D-26, D-27):**

| Tahap | Isi | Berkas di `outputs/segmentation/{doc}/` | Selesai jika |
|---|---|---|---|
| P1.1 Ekstraksi | Dokumen → elemen `title`/`text` + halaman; tabel PDF disusun ulang per baris | `01_elements_raw.json` | Halaman kosong atau hanya gambar dilaporkan |
| P1.2b Deskripsi gambar (pembanding) | Gambar di PDF (potongan halaman), PPTX, dan DOCX (berkas gambar asli + teks sekitarnya) dikirim ke Gemini untuk dideskripsikan; dokumen tanpa gambar dilewati; batas topik varian `gambar` diambil dari varian `teks` (deskripsi tidak mengubah segmentasi), lalu chunking dan evaluasi dijalankan untuk kedua varian | `01_figures.json`, folder `{doc}__gambar/`, `comparison_variants.csv` | Ketepatan deskripsi dinilai manual per versi prompt (`figure_review_{versi}.csv`); pemakaiannya di aplikasi diputuskan setelah PoC-2 membandingkan soal dari kedua varian |
| P1.2 Pre-processing | Buang header/footer dan nomor halaman, perbaiki karakter rusak, tandai sampul/latihan/referensi/penutup/ringkasan, buang baris yang hanya berisi link atau email | `02_elements_clean.json`, `02_removed.json` | Semua yang dibuang atau dikecualikan tercatat beserta alasannya |
| P1.3 Segmentasi | Deteksi struktur, lalu `numbering`, `overview`, `full_llm`, baseline; nama topik berbahasa Indonesia | `03_structure.json`, `04_llm/`, `04_segments.{metode}.json` | Ada hasil per dokumen per metode |
| P1.4 Chunking | Beberapa ukuran; teks dalam bahasa asli | `05_chunks.{metode}.json` | Tidak ada chunk yang melintasi batas topik |
| P1.5 Evaluasi | Label emas dan tinjauan manual | `06_evaluation.json` | Kriteria keberhasilan di bawah |
| P1.6 Kesimpulan | Metode, urutan fallback, parameter | `docs/POC_FINDINGS.md` | Disetujui pengguna |

**Set uji awal:** (1) *PraktikumAngka* (PDF 39 halaman, heading bernomor; daftar bernomor di isi bisa terbaca sebagai heading), (2) *Dasar Pemrograman C* (PDF slide, ada overview; sebagian tabel berupa gambar), (3) *Clustering* (PDF slide tanpa overview; ada slide daftar yang mirip overview dan footer berulang), (4) satu PPTX berbahasa Inggris. Disarankan ditambah DOCX ber-heading dan PPTX berbahasa Indonesia agar mencapai minimal 6 dokumen berlabel emas.

Dokumen uji ditaruh di `data/raw/`; materi lain dapat dicoba dengan menambahkan berkas lalu Run All. Dokumen tanpa label emas tetap diproses, evaluasinya dilewati. Jawaban LLM disimpan dan dipakai ulang bila prompt dan dokumen tidak berubah, agar hemat kuota. PoC tidak membuat tabel atau migration.

**Isi notebook:**

1. Konfigurasi (path data, model, parameter) di satu sel; seed dan versi library dicetak.
2. **Ekstraksi:** fungsi per format menghasilkan daftar `elements` `{i, type, text, page}` (skema = SYSTEM_ARCHITECTURE §8.1). Ringkasan per dokumen: jumlah elemen, jumlah `title`, jumlah halaman, teks kosong.
3. **Tiga pendekatan segmentasi** (SYSTEM_ARCHITECTURE §8.2): `numbering`, `overview`, `full_llm`; masing-masing dijalankan pada semua dokumen, plus pembanding **baseline** sederhana (potong tiap N elemen tanpa makna) untuk menunjukkan nilai tambah.
4. **Varian yang diuji:** ambang konsistensi penomoran (jumlah minimum dan persentase title cocok), strategi deteksi judul PDF (ukuran font vs bold), ukuran jendela untuk dokumen panjang, dan dua model LLM (murah vs kuat) bila kuota memungkinkan.
5. **Chunking:** ukuran target (mis. 200/350/500 token) dan overlap; statistik distribusi ukuran chunk; pastikan tidak melintasi batas segmen.
6. **Evaluasi** terhadap label emas (§3.5) dan tinjauan manual; tabel hasil per dokumen × metode.
7. **Keluaran:** berkas per tahap di `outputs/segmentation/{doc}/` (tabel tahapan di atas); segmen dan chunk dalam format yang sama dengan tabel `material_segments` / `material_chunks`; ringkasan CSV; ringkasan keputusan.

**Metrik evaluasi segmentasi:**

| Metrik | Definisi singkat |
|---|---|
| Akurasi batas | Persentase batas topik prediksi yang berada dalam toleransi (mis. ±1 elemen atau ±1 halaman) dari batas emas; presisi dan recall |
| Kecocokan jumlah topik | Selisih jumlah topik prediksi vs emas |
| Kesamaan nama topik | Penilaian manual 0/1/2 (salah / sebagian / tepat) |
| Kebermaknaan | Skor manual 1–5: apakah isi tiap segmen koheren dan satu topik |
| Kelengkapan | Persentase elemen teks yang masuk segmen (tanpa celah) |
| Biaya dan waktu | Jumlah panggilan LLM, token, detik per dokumen |
| Kegagalan | Persentase dokumen yang gagal valid/ekstraksi kosong |

**Deliverables:**

- `01_topic_segmentation.ipynb` yang dapat dijalankan dari awal sampai akhir (Restart & Run All) pada data di `notebooks/data/`.
- Tabel hasil per dokumen dan metode; contoh keluaran per format.
- Bagian "Kesimpulan" di akhir notebook: mode mana yang dipakai, urutan fallback, nilai ambang, parameter chunk, batas dokumen, dan keterbatasan.

**Kriteria keberhasilan (target awal, dapat disesuaikan dengan persetujuan pengguna dan dicatat):**

- Ekstraksi menghasilkan teks bermakna pada ≥ 90 % dokumen uji non-pindai; kegagalan (mis. PDF pindai) terdeteksi dan terlapor, bukan menghasilkan data kosong diam-diam.
- Metode terpilih (dengan fallback) mencapai **F1 batas topik ≥ 0,7** terhadap label emas dan **skor kebermaknaan rata-rata ≥ 3,5/5**, serta jelas lebih baik dari baseline.
- Strategi terbaik per jenis dokumen dapat dipilih secara otomatis oleh aturan sederhana (numbering → overview → full_llm) atau aturan itu direvisi.
- Biaya/waktu per dokumen tipikal dapat diterima untuk pemrosesan latar (mis. < 3 menit dan kuota provider mencukupi).
- Hasil dapat direproduksi: menjalankan ulang menghasilkan keluaran setara (LLM `temperature` rendah; perbedaan kecil dicatat).

### 3.5 Label emas segmentasi

Per dokumen, berkas JSON `{doc, topics:[{name, start_page|start_index, end_page|end_index}]}`. Dibuat manual sebelum menjalankan evaluasi agar tidak bias terhadap keluaran sistem. Toleransi pencocokan batas dan aturan pencocokan nama ditulis di sel konfigurasi notebook.

### 3.6 Notebook 02 — `02_question_generation.ipynb`

**Tujuan (sesuai permintaan):** menguji generasi soal dari topik tersegmentasi, penggunaan konten topik sebagai konteks, variasi prompt dan parameter, relevansi, format keluaran, dan kualitas soal.

**Masukan:** keluaran notebook 01 untuk ≥ 4 dokumen / ≥ 8 topik: topik dari `04_segments.auto.json` dan chunk dari `05_chunks.auto.json` (kunci `size_N`), untuk varian `teks` (`outputs/segmentation/{doc}/`) dan `gambar` (`outputs/segmentation/{doc}__gambar/`). Notebook 02 membaca berkas ini apa adanya; tidak menjalankan ulang segmentasi.

**Isi notebook:**

1. Konfigurasi dan pemuatan topik/chunk dari `outputs/segmentation/`. Faktor masukan yang dibandingkan (satu faktor per langkah, konfigurasi lain tetap): ukuran chunk dan varian `teks` vs `gambar`. Hasilnya melengkapi keputusan PoC-1 yang ditunda (A-13, deskripsi gambar).
2. **Pemilihan konteks** sesuai SYSTEM_ARCHITECTURE §9.1: mode `topic` (least-used + acak) dan, bila embedding tersedia, `topic_vector` (kandidat teratas kosinus di dalam topik lalu least-used). Variasi jumlah chunk `k` dan anggaran token konteks.
3. **Skema keluaran** (Pydantic) untuk empat tipe: `multiple_choice`, `true_false`, `short_answer`, `essay`, sama dengan kebutuhan `generated_questions` (DATABASE_DESIGN §5.11–5.12), plus validator per tipe.
4. **Varian prompt** (versi bernomor): minimal 3 — (A) dasar, (B) dengan kaidah penulisan soal + larangan pengetahuan luar, (C) B + contoh (few-shot) dan level Bloom. Variasi bahasa instruksi bila relevan.
5. **Varian parameter LLM:** `temperature` (mis. 0.2 / 0.7), model (murah vs kuat), dan jumlah soal per panggilan (5 vs 10).
6. **Desain eksperimen terkontrol:** untuk set topik tetap, jalankan kombinasi terpilih (bukan seluruh grid; pilih satu faktor berubah per langkah agar kecil dan murah), simpan keluaran mentah, parse-nya, dan catat kegagalan.
7. **Evaluasi otomatis:** keberhasilan parse, kepatuhan skema, validitas per tipe (satu kunci benar, panjang jawaban singkat), duplikasi antar soal (kemiripan), proporsi soal yang istilah kuncinya ada di konteks (pemeriksaan *grounding* sederhana), biaya/token/waktu.
8. **Evaluasi manual** pada sampel (mis. 60–100 soal): rubrik di bawah, minimal oleh Anda; ideal juga satu dosen.
9. **Keluaran:** `outputs/generation/{run_id}/…` (konfigurasi run, konteks, keluaran mentah, soal terparse, skor), tabel ringkasan perbandingan, rekomendasi konfigurasi.

**Rubrik penilaian manual (skala 1–5 per aspek, mengacu kaidah penulisan soal):**

| Aspek | Pertanyaan |
|---|---|
| Relevansi | Soal berasal dari dan sesuai konteks/topik terpilih |
| Kejelasan | Bahasa dan konstruksi soal tidak ambigu |
| Ketepatan jawaban | Kunci benar menurut konteks; pengecoh masuk akal tetapi salah (pilihan ganda) |
| Kesesuaian kesulitan | Tingkat kesulitan sesuai label yang diminta |
| Kelayakan pakai | Dosen akan menerima apa adanya / dengan edit kecil / menolak |

Daftar kaidah per tipe soal (ya/tidak), pemeriksaan kunci jawaban, dan prompt uji awal ada di [`QUESTION_CRITERIA.md`](QUESTION_CRITERIA.md).

**Deliverables:**

- `02_question_generation.ipynb` yang dapat dijalankan ulang (Restart & Run All) dengan data keluaran notebook 01.
- Tabel perbandingan varian prompt, parameter, dan mode retrieval (otomatis + manual).
- Versi prompt final (teks) siap dipindah ke `prompts.py`, skema keluaran final, dan nilai default parameter (model, temperature, `k`, batch).
- Bagian "Kesimpulan": konfigurasi terpilih, alasan, kegagalan yang diketahui, dan keterbatasan.

**Kriteria keberhasilan (target awal):**

- **≥ 95 %** panggilan menghasilkan keluaran yang dapat di-parse dan valid skema (setelah ≤ 1 percobaan ulang).
- Pada konfigurasi terpilih, rata-rata skor manual **≥ 3,5/5** untuk Relevansi, Kejelasan, dan Ketepatan jawaban; **≥ 70 %** soal sampel "layak dipakai (apa adanya atau edit kecil)".
- Pemeriksaan grounding menunjukkan mayoritas soal (≥ 85 %) bersandar pada konteks.
- Duplikasi dalam satu generasi rendah (< 10 % pasangan sangat mirip).
- Perbedaan antar varian prompt/parameter terdokumentasi sehingga pilihan konfigurasi memiliki dasar; bila tersedia, perbandingan `topic` vs `topic_vector` tercatat (bahan Bab 4).
- Keempat tipe soal menghasilkan struktur data yang dapat langsung dimasukkan ke skema database.

### 3.7 E3 — Dokumentasi keputusan PoC

Berkas baru **`docs/POC_FINDINGS.md`** (dibuat setelah eksperimen, bukan sekarang) berisi: konfigurasi dan versi yang dipakai, set data, tabel hasil, pendekatan yang dipilih beserta alasannya, parameter final (ambang numbering, ukuran/overlap chunk, `k`, model, temperature, prompt version), kegagalan dan keterbatasan, dan **rekomendasi perubahan dokumen desain** (mis. A-02, A-04 dimensi embedding, A-13, skema keluaran) dalam tabel *dokumen — bagian — perubahan yang disarankan — alasan*. Dokumen desain **tidak diubah otomatis**; pengguna menyetujui rekomendasi lebih dahulu.

### 3.8 Gerbang PoC

**Gerbang PoC-1 (membuka PoC-2):** (1) notebook 01 memenuhi kriteria §3.4, atau penyimpangannya diputuskan pengguna; (2) `POC_FINDINGS.md` bagian segmentasi selesai (mode terpilih, urutan fallback, ambang, batas dokumen), dengan ukuran chunk dan deskripsi gambar boleh ditandai "diputuskan di PoC-2"; (3) provider LLM dikonfirmasi (A-02); (4) rekomendasi perubahan desain terkait segmentasi diputuskan pengguna.

**Gerbang PoC-2 (membuka M3–M5, lalu M7):** (1) notebook 02 memenuhi kriteria §3.6, atau penyimpangannya diputuskan; (2) `POC_FINDINGS.md` bagian generasi selesai (prompt final, skema keluaran, model, temperature, `k`, ukuran batch, perbandingan mode retrieval bila ada) dan keputusan PoC-1 yang ditunda (ukuran chunk, deskripsi gambar) sudah dilengkapi; (3) dimensi embedding dikonfirmasi (A-04); (4) rekomendasi perubahan desain terkait segmentasi dan generasi diputuskan.

M3 dan M7 hanya memindahkan hasil PoC ke kode aplikasi, bukan menemukan ulang pendekatannya. M0–M2 dan M6 tidak menunggu gerbang apa pun.

### 3.9 Risiko PoC

| Risiko | Mitigasi |
|---|---|
| Dokumen uji tidak mewakili materi sebenarnya | Libatkan ≥ 2 mata kuliah dan kasus sulit; tambah dokumen bila hasil tidak stabil |
| Penilaian manual subjektif/bias | Rubrik tertulis; sampel acak; penilai kedua untuk sebagian sampel |
| Biaya/kuota LLM | Grid terbatas (satu faktor per langkah), cache keluaran mentah ke `outputs/`, model murah untuk iterasi |
| Notebook membengkak jadi proyek sendiri | Logika di sel notebook; tanpa paket/CI; berhenti saat kriteria terpenuhi |
| Hasil tidak dapat direproduksi | Versi dipin, seed/`temperature` rendah, keluaran mentah disimpan |
| Hak cipta/privasi dokumen | Dokumen uji tidak di-commit bila tidak boleh; hanya MANIFEST dan label emas |

### 3.10 Notebook 04 — `04_essay_grading.ipynb` (PoC-3, D-46) — **dibatalkan (D-55)**

> Rencana di bawah tidak dikerjakan. Pengguna memilih menerapkan langsung metode PA Salsabilla di M10; konfigurasi final (bobot 0,3/0,7, prompt `grade-essay-v1`, kata kunci + sinonim) tercatat di D-55 dan evaluasi QWK/MAE terhadap nilai dosen dipindah ke M11.

**Tujuan:** memilih cara penilaian otomatis jawaban **esai** sebelum kodenya ditulis di `server/` (M10). Rujukan utama: PA Salsabilla Azzahra (penilaian esai hibrida kecocokan kata kunci + LLM few-shot, skala 0–5, dievaluasi dengan QWK, MAE, RMSE, akurasi). PG/BS (kunci) dan isian singkat (kunci + jawaban alternatif) tidak memakai LLM dan tidak perlu PoC.

**Hasil PA Salsabilla sebagai pembanding** (bukan target mutlak; data, bahasa soal, dan model berbeda):

| Model | QWK | MAE | RMSE | Akurasi |
|---|---|---|---|---|
| LLM (LLaMA lewat Groq) few-shot tanpa kata kunci | 0,937 | 0,319 | 0,603 | 0,703 |
| LLM few-shot + kecocokan kata kunci | 0,926 | 0,358 | 0,648 | 0,669 |
| IndoBERT regresi (encoder beku) | 0,867 | – | – | – |
| IndoBERT + kata kunci | 0,698 | 1,044 | – | – |

Kesimpulan PA: LLM saja sedikit lebih baik daripada gabungan dengan kata kunci; sarannya kamus sinonim untuk kata kunci. IndoBERT tidak diuji ulang (FEATURE_SCOPE §4).

**Data (A-17):**

- ≥ 10 soal esai dengan jawaban model dan rubrik (dari bank soal atau keluaran notebook 03), masing-masing ≥ 15 jawaban dengan mutu bervariasi: jawaban mahasiswa nyata bila ada izin, dilengkapi jawaban sukarelawan yang sengaja ditulis pada berbagai tingkat mutu. Label emas skor 0–5 dari dosen pengampu memakai deskripsi rubrik per skor; ≥ 20 % jawaban dinilai penilai kedua untuk kesepakatan antarpenilai (QWK manusia–manusia sebagai batas atas yang wajar).
- **Dataset PA Salsabilla** (360 jawaban, 3 kompetensi, kolom soal/jawaban/kata kunci/skor): bila diizinkan pemiliknya (pengguna akan menghubungi), dijalankan juga agar perbandingan dengan tabel di atas setara.
- Disimpan di `notebooks/data/grading/`; jawaban mahasiswa tidak di-commit, hanya MANIFEST.

**Langkah:**

| Langkah | Isi | Keluaran |
|---|---|---|
| P3.1 Data | Muat soal, kunci, rubrik, jawaban, label emas; sebaran skor | `outputs/grading/00_data.json` |
| P3.2 Kata kunci | Huruf kecil, tanpa tanda baca, rasio kata kunci yang muncul (0 cocok → 0), skala 0–5; dengan dan tanpa sinonim | metrik per varian |
| P3.3 LLM | (a) rubrik + kunci tanpa contoh; (b) few-shot contoh umum skor 0–5 seperti PA; (c) few-shot dari 3–6 jawaban soal yang sama yang sudah dinilai dosen. Temperature rendah, keluaran JSON `{score, reason}`, skor divalidasi 0–5 | metrik per varian, contoh alasan |
| P3.4 Gabungan | Skor = w1 · kata kunci + w2 · LLM untuk (0,2/0,8), (0,3/0,7), (0,5/0,5) | metrik per bobot |
| P3.5 Kestabilan | Varian terpilih diulang 3× pada sampel | % skor identik, simpangan antarulangan |
| P3.6 Kesimpulan | Konfigurasi terpilih, prompt final (`grade-essay-v1`), perlu tidaknya kata kunci, keterbatasan | bagian PoC-3 di `POC_FINDINGS.md` |

**Metrik:** QWK (utama), MAE, RMSE, akurasi persis, akurasi ±1, matriks konfusi; waktu dan jumlah panggilan LLM per jawaban.

**Kriteria keberhasilan (disetujui pengguna):** QWK ≥ 0,80 dan MAE ≤ 0,6 terhadap label emas pada konfigurasi terpilih; ≥ 99 % keluaran LLM dapat di-parse menjadi skor 0–5; pilihan LLM saja vs gabungan kata kunci dan jenis contoh few-shot punya dasar angka.

**Gerbang PoC-3 (membuka M10):** (1) kriteria di atas terpenuhi atau penyimpangannya diputuskan pengguna; (2) `POC_FINDINGS.md` bagian penilaian esai selesai (konfigurasi, prompt, kebutuhan kolom `questions.keywords`); (3) rekomendasi perubahan dokumen desain diputuskan pengguna.

## 4. Ringkasan milestone

```mermaid
flowchart LR
    M0["M0 Fondasi backend"] --> M1["M1 Fondasi frontend"] --> M2["M2 Admin akademik"] --> M3["M3 Porting hasil PoC"] --> M4["M4 Materi + ekstraksi"] --> M5["M5 Segmentasi + topik + chunk"] --> M6["M6 Bank soal"] --> M7["M7 Generasi + review"] --> M8["M8 Paket ujian + unduh naskah"] --> M9["M9 Ujian online + nilai objektif"] --> M10["M10 Penilaian esai LLM"] --> M11["M11 Evaluasi + rilis"]
```

| Milestone | Hasil yang bisa didemokan | Ukuran |
|---|---|---|
| M0 | API bersih, auth sederhana, tes berjalan | M |
| M1 | Login dan shell tiga role di Vite | M |
| M2 | Admin mengelola user, mata kuliah, kelas, peserta | M |
| PoC-1 | Notebook 01 + keputusan segmentasi | S–M |
| PoC-2 | Notebook 02 + keputusan generasi, ukuran chunk, deskripsi gambar | S–M |
| M3 | Modul ekstraksi/segmentasi/chunk/llm hasil PoC, teruji | S–M |
| M4 | Dosen upload materi dan melihat status ekstraksi | M |
| M5 | Materi menjadi topik dan chunk, dikoreksi dosen | L |
| M6 | Bank soal manual dengan filter | M |
| M7 | Generasi soal (mode `topic`), review, simpan | L |
| M8 | Dosen menyusun paket soal (manual/otomatis) dari bank soal, membuat ujian dari paket, dan mengunduh naskah PDF/DOCX dengan template institusi (D-46; nomor M8 lama dihapus oleh D-33) | M–L |
| M9 | Mahasiswa mengerjakan ujian online; PG/BS/isian singkat dinilai otomatis; dosen meninjau dan menerbitkan nilai (D-46) | L |
| M10 | Penilaian esai LLM (skor 0–5, kata kunci + LLM) sebagai usulan yang ditinjau dosen, isian singkat toleran salah ketik, nilai terbit otomatis (D-46, D-55; PoC-3 dibatalkan) | M |
| M11 | Evaluasi (termasuk penilaian esai), polish, dashboard, deploy demo (sebelumnya M9, D-46) | M |

## 5. Milestone (detail)

### M0 — Fondasi backend

- **Tujuan:** Backend mengikuti arsitektur final; titik awal bersih untuk fitur.
- **Fitur:** AUTH-1..5 (disederhanakan), fondasi seluruh fitur.
- **Frontend:** — (belum disentuh).
- **Backend:** commit titik aman (perubahan Docker/dependency yang menggantung); `postgres` → `pgvector/pgvector:pg16` (volume lama direset, `docker compose down -v` + seed ulang); hapus Redis, RQ, `worker`, token blocklist, refresh token, endpoint `test-*`; `JWT_SECRET_KEY` wajib; `must_change_password` ditegakkan (403); user nonaktif ditolak; restruktur ke modul per domain (`auth/ users/ academic/`), hapus lapisan `crud`; `GET /auth/me`; pytest + fixture DB uji + tes auth/RBAC.
- **Perubahan DB:** M0: `users.is_active`, email lowercase + unique, unique parsial NIP/NRP, CHECK identitas per role; unique `classes (user_course_id, academic_year, term, class_index)` (M0 mengganti image Postgres ke `pgvector/pgvector:pg16`; D-33 mengembalikannya ke `postgres:16`).
- **Kriteria:** `docker compose up` berjalan dengan `postgres` dan `api` (tanpa Redis/worker); semua tes lulus; login/ganti password berfungsi; tidak ada referensi Redis/RQ tersisa; `.env.example` sesuai.

### M1 — Fondasi frontend

- **Tujuan:** Frontend Vite berjalan dan terhubung ke API.
- **Fitur:** AUTH-1..7, PRO-1.
- **Frontend:** migrasi Next.js → Vite + React Router (komponen UI, token Tailwind, form login diportasi); `lib/api.ts`, `AuthProvider`, `RequireAuth`/`RequireRole`; halaman login dan ganti password; shell (sidebar/topbar) untuk admin, dosen, mahasiswa dengan navigasi MVP; halaman profil; halaman placeholder untuk rute yang belum ada; nginx untuk image produksi.
- **Backend:** penyesuaian kecil (CORS, bentuk error).
- **Perubahan DB:** —
- **Kriteria:** login tiga role mengarah ke shell masing-masing; reload mempertahankan sesi; role salah dialihkan; build produksi berjalan di container `client`; `client/CLAUDE.md`/`AGENTS.md` Next.js diganti.
- **Status:** kode selesai; typecheck, 23 tes Vitest, build produksi, dan container `client` (nginx, port 3000 → 80) terverifikasi. Uji manual alur login tiga role di browser dilakukan pengguna. `client/CLAUDE.md`/`AGENTS.md` dihapus (aturan frontend di `CLAUDE.md` root).

### M2 — Admin: user, mata kuliah, kelas

- **Tujuan:** Data akademik dasar dapat dikelola lewat UI.
- **Fitur:** ADM-1..6, DASH-1 (admin), CLS-1.
- **Frontend:** halaman admin Dosen, Mahasiswa, Mata Kuliah (penugasan dosen), Kelas (peserta); modal tambah/ubah/hapus; state loading/empty/error; dashboard admin minimal.
- **Backend:** lengkapi endpoint users (aktivasi, reset password), `courses`, `user_courses`, `classes`, `class_students`; 409 untuk duplikat; `/me/courses`, `/me/classes` untuk dosen.
- **Perubahan DB:** perubahan kecil pada tabel yang ada bila diperlukan; `class_students` bila belum sesuai desain.
- **Kriteria:** admin dapat alur lengkap: buat dosen → mata kuliah → penugasan → kelas → peserta; dosen melihat mata kuliah dan kelasnya; tes RBAC dan duplikasi lulus.
- **Status:** selesai. Termasuk ADM-7 (reset password), ADM-8 (tempel daftar NRP), dan ADM-9 (impor dosen, mahasiswa, dan mata kuliah dari CSV/JSON), serta huruf kelas otomatis saat tambah kelas. pytest 102, Vitest 49. Migration M2: CHECK enum (`7c1e4b2a9d55`). pytest 92 lulus, Vitest 37 lulus, uji browser alur admin → dosen lulus.

### M3 — Porting hasil PoC ke modul pemrosesan

- **Prasyarat:** gerbang PoC-1 dan PoC-2 (§3.8, D-28).
- **Tujuan:** Memindahkan pendekatan yang **sudah tervalidasi di PoC** (PoC-1, dengan ukuran chunk dan keputusan deskripsi gambar dari PoC-2) menjadi modul backend yang teruji, tanpa UI.
- **Fitur:** (persiapan) PROC-1..3, TOP-1.
- **Frontend:** —
- **Backend:** `extract.py`, `segment.py`, deskripsi gambar (`fig-v4`), `chunk.py` (350 token), `llm.py` (`generate_json`; timeout 90 detik, retry 5 kali) mengikuti `docs/POC_FINDINGS.md` dan D-32; tes unit dengan LLM di-mock; fixture dokumen kecil dari set PoC (tanpa dokumen berhak cipta di repo bila tidak boleh).
- **Perubahan DB:** —
- **Kriteria:** modul dapat dipanggil dari skrip CLI pada dokumen uji dan menghasilkan keluaran setara hasil notebook; parameter hasil PoC (D-32) tertulis di SYSTEM_ARCHITECTURE; tes lulus.
- **Status:** selesai (2026-12-17). `app/llm.py`, `app/materials/{extract,segment,figures,chunk,cli}.py`; dependency `google-genai`, `pdfminer.six`, `pypdf`, `python-docx`, `python-pptx`, `pillow` (versi sama dengan notebook); `Settings` + `.env.example`: `LLM_API_KEY`, `LLM_MODEL`, `MAX_CONCURRENT_AI_TASKS`. Setelah D-33, `embed()`, variabel embedding, dan konstanta yang tidak dipakai dihapus; image Postgres menjadi `postgres:16`. Mode `manual` (D-30) dan prompt `seg-manual-v1` ikut dibuat. Kesetaraan dengan notebook untuk 6 dokumen: tahap deterministik dan jalur lengkap dengan jawaban LLM dari cache identik; run nyata Gemini memberi topik dan batas yang sama (SYSTEM_ARCHITECTURE §8.5–§8.6). Tes unit baru 49 (LLM di-mock, dokumen uji sintetis dibuat saat tes, tanpa dokumen PoC di repo).

### M4 — Materi: upload dan ekstraksi

- **Tujuan:** Dosen dapat mengunggah materi dan melihat statusnya.
- **Fitur:** MAT-1..5, PROC-1.
- **Frontend:** halaman `Materials` mata kuliah (upload dengan validasi, daftar + status badge, detail, hapus, proses ulang), polling status.
- **Backend:** modul `materials` (router, `storage.py`); `BackgroundTasks` + pipeline tahap ekstraksi; status machine; recovery saat startup; batas ukuran dan ekstensi.
- **Perubahan DB:** M4: `materials` tanpa kolom segmentasi/peringatan (D-35).
- **Kriteria:** upload PDF/DOCX/PPTX/TXT → `ready` tahap ekstraksi (`elements.json` tersimpan); file rusak/kosong → `failed` dengan pesan jelas; restart server mengubah status menggantung menjadi `failed`; dosen lain (termasuk pengampu mata kuliah yang sama) tidak bisa mengakses; hapus dosen yang punya materi → 409.
- **Status:** selesai (2026-12-17).
  - Backend: `storage.py`, `materials/{models,schemas,router,pipeline}.py`, `require_course_access` + `GET /me/courses/{id}`, pemulihan status saat startup, migration `84bceed0758c`, `STORAGE_DIR`/`MAX_UPLOAD_MB`, volume `storage_data`.
  - Frontend: halaman mata kuliah `/courses/:courseId` dengan sidebar konteks mata kuliah (menu Materi), daftar materi, modal unggah dengan progres, detail materi (ubah, proses ulang, hapus), polling 3 detik.
  - Tes: 27 tes pytest baru (total 176) dan 1 berkas Vitest baru (total 56). Uji manual dengan API lokal: 3 dokumen PoC (2 PDF, 1 PPTX) `ready` dalam ≤ 3 detik.
  - Tambahan setelah M4 (MAT-6, D-36): pratinjau file asli per halaman (`pdfjs-dist`; DOCX/PPTX/TXT dikonversi LibreOffice di image `api`) dan tombol unduh; endpoint `GET /materials/{id}/file` dan `/preview`; total 178 tes pytest.

### M5 — Segmentasi, topik, chunking

- **Tujuan:** Materi otomatis menjadi topik dan chunk yang bisa dikoreksi.
- **Fitur:** PROC-2..3, PROC-5 (segmentasi manual, D-30), PROC-6 (atur ulang topik, D-30), TOP-1..2, TOP-3 (pendukung bila sempat).
- **Frontend:** halaman `Topics`: daftar topik + segmen/chunk, ubah nama, tambah, hapus, gabung, pindah segmen; status pemrosesan menampilkan tahap. Form unggah: pilihan Otomatis/Manual dan isian daftar nama topik; tombol "Atur ulang topik" di detail materi (form yang sama, terisi topik saat ini, dengan modal konfirmasi).
- **Backend:** pipeline lengkap (segmentasi 3 mode atau manual → deskripsi gambar → chunking); validasi isian manual saat unggah; modul `topics`; pencocokan nama topik antar materi.
- **Perubahan DB:** M5: `topics`, `material_segments`, `material_chunks`; kolom `materials.segmentation_mode`, `materials.warning`, nilai status `segmenting`/`chunking` (D-35); `materials.manual_topics` dan nilai `manual` pada CHECK `segmentation_mode`.
- **Kriteria:** dokumen uji PoC menghasilkan topik/chunk di UI; koreksi dosen tersimpan; hapus materi menghapus segmen/chunk; tes segmentasi tiga mode dan mode manual (termasuk daftar nama kosong/kembar → 422) lulus; atur ulang topik mengganti segmen dan chunk materi itu saja; soal di bank soal tetap ada dengan tanda (D-31, diuji di M6); ditolak 409 selama ada generasi berjalan (pemeriksaan ditambahkan di M7, saat tabelnya ada).
- **Status:** selesai (2026-12-18).
  - Backend: migration `5d2f9a7c3e61` (`topics`, `material_segments`, `material_chunks`; `materials.segmentation_mode`, `manual_topics`, `warning`; status `segmenting`/`chunking`); `pipeline.py` lengkap (segmen, topik, dan chunk disimpan dalam satu transaksi di akhir tahap chunking); `figures.add_figures` dipakai bersama CLI dan pipeline; modul `topics` (daftar + segmen, tambah, ubah, hapus, gabung, pindah segmen); `GET /materials/{id}/segments`; unggah menerima `manual_topics`; proses ulang menerima daftar baru atau kembali ke otomatis; `LLM_API_KEY`/`LLM_MODEL`/`MAX_CONCURRENT_AI_TASKS` diteruskan ke service `api` (D-35).
  - Frontend: pilihan Otomatis/Manual + daftar nama topik di modal unggah; detail materi menampilkan mode segmentasi, peringatan, panel Topik dan segmen (pindah topik per segmen, isi chunk), dan tombol Atur ulang topik (form terisi + konfirmasi); halaman Topik `/courses/:courseId/topics` (kartu topik dengan jumlah materi/segmen/chunk, ubah, gabung, hapus, segmen belum terklasifikasi); badge peringatan di daftar materi.
  - Tes: pytest 210 (32 baru; LLM selalu di-mock lewat `llm_stub`), Vitest 61. Uji asap dengan API lokal dan Gemini: PraktikumAngka (PDF) → `numbering` 5 topik, CT101 (PPTX) → `overview` 7 topik, atur ulang CT101 dengan 4 nama → `manual` 4 topik; materi dan topik uji dihapus sesudahnya.
  - Perbaikan setelah uji UI (D-37): mode manual memeriksa relevansi setiap nama (`found` + kutipan bukti, `seg-manual-v2`), nama tanpa bukti dilewati dan dilaporkan di peringatan; segmen dipindahkan lewat tombol Pindahkan (modal) dan detail materi menampilkan "juga di N materi lain". pytest 212, Vitest 62.
  - Perbaikan kedua (D-38): istilah segmen dihapus dari UI (hanya Topik); migration `9e4b1c7a2f08` (`material_segments.topic_id` NOT NULL ON DELETE CASCADE, tanpa "Belum terklasifikasi"); hapus topik ikut menghapus bagian materi dan chunk-nya; halaman Topik menampilkan materi per topik dengan kotak centang, Hapus terpilih, dan Hapus topik tanpa materi (`POST /courses/{id}/topics/bulk-delete`); detail materi: panel Topik dengan tombol Ganti topik. pytest 214, Vitest 64.
  - Perbaikan ketiga (D-39): tanpa Tambah topik; aksi topik seragam di halaman Topik dan detail materi (Ubah, Gabungkan dengan pilihan nama, Pisahkan; Ganti topik dan `PATCH /segments` dihapus); `POST /topics/{id}/split`, `GET /topics/{id}/chunks`, `name` opsional pada merge; mode Pilih untuk hapus massal; isi chunk per materi di halaman Topik. pytest 216, Vitest 65.
  - Perbaikan keempat (D-40): gabung mencatat riwayat (`topics.merged_into_topic_id`, migration `c3a8e5d1b7f4`, unique nama parsial); Pisahkan mengembalikan topik yang pernah digabung (`{merged_topic_id, name}`), menggantikan pisah per materi; badge "Gabungan N topik"; materi baru dengan nama topik yang sudah digabung masuk ke topik gabungan. pytest 219, Vitest 66.
  - Perbaikan kelima (D-41): hapus materi massal (mode Pilih, `POST /courses/{id}/materials/bulk-delete`); pesan sukses pemrosesan hanya sekali; badge "Gabungan N segmen"; pencarian topik tujuan di modal Gabungkan. pytest 221, Vitest 65.
  - Belum: jumlah soal per topik dan tanda soal (D-31) menunggu tabel `questions` (M6); penolakan 409 selama generasi berjalan menunggu M7. Materi yang sudah `ready` di M4 belum punya segmen: tekan Proses ulang.

### Perbaikan sebelum M6 (D-42)

- **Status:** selesai (2026-12-18). Periode akademik berjalan otomatis + jadwal tanggal mulai oleh admin (`academic_period_starts`, `/admin/academic-calendar`, halaman admin Kalender Akademik berupa tabel per tahun ajaran), chip periode di topbar semua role (`GET /academic-period`); `classes.status` dihapus, status kelas dihitung (Aktif/Selesai/Mendatang), migration `b7d4e2f9a1c6`; `active_class_count` di `GET /me/courses` dan kartu Mata Kuliah Saya; halaman Ringkasan mata kuliah `/courses/:courseId`. pytest 239, Vitest 66.

### M6 — Bank soal

- **Tujuan:** Bank soal dapat dipakai penuh tanpa AI.
- **Fitur:** BANK-1..4.
- **Frontend:** halaman `Bank` (daftar + filter topik/tipe/kesulitan/sumber/kata kunci, form tambah/ubah per tipe, hapus); halaman `Questions` ringkas bila diperlukan.
- **Backend:** modul `questions`: CRUD + validasi per tipe (opsi, kunci, rubrik).
- **Perubahan DB:** M6: `questions`, `question_options`, CHECK dan unique parsial.
- **Kriteria:** dosen membuat soal keempat tipe; validasi menolak data tidak sah; filter dan paginasi berjalan; tes validasi lulus.
- **Status:** selesai (2026-12-20).
  - Backend: migration `e5f1a9c3d7b2` (`questions`, `question_options`, CHECK enum, `ck_questions_answer_key_by_type`, `ck_questions_rubric_essay_only`, unique parsial `ux_question_options_correct`); modul `questions` (`GET/POST /courses/{id}/questions` dengan filter topik efektif/materi/tipe/kesulitan/sumber/kata kunci dan paginasi server, `GET/PUT/DELETE /questions/{id}`, `POST /courses/{id}/questions/bulk-delete`, validasi per tipe di Pydantic + CHECK); D-31: hapus materi (satu/massal) dan hapus topik (satu/massal, termasuk topik yang digabung ke dalamnya) mengisi salinan nama sebelum `DELETE`; `question_count` di `GET /courses/{id}/topics`.
  - Frontend: menu **Bank Soal** `/courses/:courseId/bank` (daftar + pencarian + filter topik/materi/tipe/kesulitan/sumber yang tersimpan di URL, paginasi 20 per halaman, empty state berbeda untuk bank kosong dan hasil filter kosong), detail soal `/courses/:courseId/bank/:questionId`, form tambah/ubah per tipe (modal), hapus dengan konfirmasi, hapus massal (mode Pilih; pilihan tetap saat pindah halaman dan dikosongkan saat filter berubah); tanda "topik dihapus"/"materi dihapus"/"tidak ada di materi"; jumlah soal di kartu topik; modal hapus topik/materi dan Atur ulang topik menyebut soal yang tetap ada.
  - Tes: pytest 292 (49 baru), Vitest 78 (12 baru). Migration diuji upgrade → downgrade → upgrade dan tanpa selisih model (`alembic check`).

### M7 — Generasi soal dan review

- **Prasyarat:** gerbang PoC-2 (§3.8); M5 dan M6 selesai.
- **Tujuan:** Alur inti sistem: materi → soal AI → review → bank soal.
- **Fitur:** GEN-1..5, GEN-6..7 (pendukung bila sempat).
- **Frontend:** halaman `Generate` (form: satu topik [D-45], satu tipe, satu kesulitan, jumlah, bloom opsional), polling status, layar review (edit/tolak/terima/terima semua valid), riwayat generasi.
- **Backend:** modul `generation`: retrieval mode `topic` (`k` = 5), prompt `gen-C-v3` versioned, temperature 0,2, parser + validator per tipe + peringatan (SYSTEM_ARCHITECTURE §9.2), `source_quote`/`source_chunk_id`, transaksi penerimaan (+ `used_count`), batch 5 soal, recovery.
- **Perbaikan dari PoC-2 (D-32):** kalibrasi tingkat kesulitan di prompt (contoh per tingkat; larangan menyebut poin jawaban di soal esai), lalu diuji ulang dengan penilaian dosen; cocokkan kriteria esai ES1–ES9 (`QUESTION_CRITERIA.md` §2.4) dengan redaksi asli panduan Puspendik sebelum evaluasi M11.
- **Perubahan DB:** M7: `question_generations`, `generated_questions`.
- **Kriteria:** dari materi nyata, dosen menghasilkan soal keempat tipe, mengedit, dan menyimpan ke bank; `context` merekam chunk; kegagalan LLM menghasilkan `failed` rapi; semua tes memakai LLM mock.
- **Status:** selesai (2026-12-20), kecuali kalibrasi tingkat kesulitan dan pencocokan ES1–ES9 (lihat Belum).
  - Backend: migration `f3b8d2a6c4e9` (`question_generations`, `generated_questions`, CHECK enum, `question_count` 1–20, unique `(question_generation_id, position)` dan `question_id`); modul `generation`: `prompts.py` (`gen-C-v3`, teks identik dengan notebook 03 untuk 4 tipe × 3 kesulitan; skema keluaran), `rules.py` (penolakan dan peringatan, hasil identik dengan run akhir notebook 03 pada 120 soal), `retrieval.py` (mode `topic`, topik efektif D-40, `k` = 5 dibagi antartopik, chunk batch sebelumnya diletakkan terakhir), `run.py` (task latar per batch 5 soal, commit per batch, catatan kandidat dibuang, pemulihan saat startup), router (`POST/GET /courses/{id}/generations`, `GET /generations/{id}`, `POST /generations/{id}/accept-all`, `PUT /generated-questions/{id}`, `POST /generated-questions/{id}/accept|reject`); penerimaan satu transaksi ke `questions` (+ `used_count` chunk sumber); hapus/proses ulang/atur ulang materi ditolak 409 selama generasi berjalan dari topiknya (D-43).
  - Frontend: menu **Generasi Soal** `/courses/:courseId/generations` (riwayat: waktu, topik, tipe, kesulitan, status, jumlah diterima, durasi; polling saat berjalan), modal **Buat soal dengan AI** (satu topik dengan jumlah chunk, tipe, kesulitan, jumlah 1–10, Bloom opsional; D-45), layar review `/courses/:courseId/generations/:generationId` (kartu kandidat dengan kunci, pembahasan, peringatan, sumber di materi; Ubah/Tolak/Terima; Terima semua dan Tolak semua; kandidat muncul per batch). Komponen isian soal dan tampilan jawaban dipakai bersama Bank Soal (`QuestionFields.tsx`, `QuestionMeta.tsx`).
  - Perbaikan setelah uji (D-44): soal antarbatch mirip karena batch tidak mengetahui soal sebelumnya. Prompt `gen-C-v4` menyertakan soal yang sudah ada (batch sebelumnya, bank soal, kandidat generasi lain pada topik yang sama) dan kandidat mirip ≥ 85 % dibuang; instruksi tambahan dihapus; endpoint dan tombol Tolak semua.
  - Penyederhanaan (D-45): satu topik per generasi, pilihan materi dihapus, jumlah 1–10 (CHECK DB tetap 1–20), `DELETE /generations/{id}` dan tombol hapus riwayat (409 saat berjalan), tombol kembali ke atas di layar review.
  - Tes: pytest 325 (28 generasi + 5 CHECK enum), Vitest 83. Migration diuji upgrade → downgrade → upgrade dan tanpa selisih model (`alembic check`).
  - Belum: kalibrasi tingkat kesulitan di prompt (D-32 butir 9; perlu run LLM nyata dan penilaian dosen, versi berikutnya `gen-C-v5`); pencocokan kriteria esai ES1–ES9 dengan panduan Puspendik (D-32 butir 10); uji manual di browser dengan LLM nyata.

### M8 — Paket soal, ujian, dan unduh naskah (D-46, D-47)

Nomor M8 dipakai ulang (D-46). M8 lama (embedding chunk dan mode retrieval `topic_vector`) dihapus oleh D-33 (2026-12-17) karena di PoC-2 tidak berbeda terukur dari mode `topic`.

- **Tujuan:** dosen menyusun paket soal yang dapat dipakai berulang dari bank soal (manual atau otomatis), membuat ujian dari paket dengan info pelaksanaan, dan mengunduh naskah sesuai template institusi.
- **Fitur:** SET-1, EXM-1..7, PRN-1..2, BANK-5, ADM-10.
- **Kriteria:** naskah PDF/DOCX sesuai contoh template institusi; edit soal bank terlihat di paket tetapi tidak mengubah ujian yang sudah dibuat sampai diambil ulang; susun otomatis memenuhi distribusi persis.
- **Dibutuhkan dari pengguna:** berkas logo (PNG/SVG), nama dan alamat kampus final.
- **Status:** selesai (2026-12-20), kecuali berkas logo dan uji manual di browser (lihat Belum). Versi pertama (paket ujian dengan tanggal dan kelas) diganti sebelum di-commit oleh D-47.
  - Backend: migration `a6d2c8e4f1b3` (`question_sets`, `question_set_items`, `exams` tanpa kolom M9 dengan `question_set_id`, `exam_classes`, `exam_questions`, kolom `courses.study_program`/`department`, `questions.accepted_answers` + CHECK). Modul `exams`: `sets.py` (router paket soal: CRUD, `PUT /question-sets/{id}/items` mengganti daftar `{question_id, points}` berurutan, `POST /question-sets/{id}/assemble` usulan + simpan `assembly_rules`), `router.py` (ujian: `POST /courses/{id}/exams` dengan `question_set_id` menyalin soal paket, `PUT /exams/{id}` mengganti info utuh, `POST /exams/{id}/sync-questions`, `GET /exams/{id}/participants`, `GET /exams/{id}/document`, `GET /me/upcoming-exams`, `GET /me/classes/{id}/exams`), `assembly.py`, `document.py` (DOCX `python-docx`, PDF lewat LibreOffice; gagal → 503; tata letak PDF dicek visual dengan LibreOffice di image `api`). Jadwal diisi berdua, bertimezone, durasi muat di rentang; `class_ids` wajib dikirim bersama info ujian, periode mengikuti kelas, hanya kelas Aktif (D-48). `study_program`/`department` di form dan impor mata kuliah (kolom opsional `prodi`, `departemen`); `accepted_answers` di bank soal.
  - Frontend: menu **Paket Soal** (`features/question-sets/`: daftar, detail dengan editor daftar soal lokal + Simpan/Batalkan + konfirmasi saat meninggalkan halaman, modal Tambah dari bank soal, Susun otomatis, Urutkan, tombol **Pakai untuk ujian**) dan menu **Ujian** (`features/exams/`: daftar dengan paket asal, form ujian dengan pilihan kelas peserta, detail satu halaman dengan info, panel Peserta, salinan soal read-only, **Ambil ulang dari paket soal**, Unduh naskah dengan pratinjau PDF memakai `shared/PdfPreview.tsx` yang diekstrak dari pratinjau materi). Isian Jawaban alternatif di form bank soal (tidak di review generasi); Program studi dan Departemen di form mata kuliah admin.
  - Tes: pytest 361 (31 paket soal/ujian/naskah + CHECK enum M8 + impor prodi/departemen), Vitest 100 (bobot, persen, urutan, editor paket, baris distribusi, jadwal WIB, form ujian, kelompok kelas peserta, status ujian, nama berkas, jawaban alternatif). Migration diuji upgrade → downgrade → upgrade dan tanpa selisih model (`alembic check`).
  - Belum: berkas logo `server/app/exams/assets/logo.png` (kop tanpa logo sampai berkas tersedia); uji manual di browser; image `api` perlu dibangun ulang dan `alembic upgrade head` dijalankan pada database dev.

### M9 — Ujian online dan penilaian tanpa LLM (D-46) — selesai (D-50, D-51)

- **Tujuan:** mahasiswa mengerjakan ujian di aplikasi; PG/BS/isian singkat dinilai otomatis; esai dinilai dosen; dosen menerbitkan nilai.
- **Fitur:** ATT-1..4, GRD-1, GRD-2, GRD-5 (manual), GRD-6, GRD-7, DASH-4.
- **Perubahan DB:** migration `exam_attempts`, `exam_answers` (tanpa kolom LLM); `exams.status`, `exams.results_published_at`.
- **Backend:** terbit/batal terbit; endpoint mahasiswa (daftar, detail, mulai, simpan jawaban, kumpulkan, hasil); batas waktu dihitung server, pengerjaan yang lewat batas difinalisasi saat dibaca dan saat startup; `exams/grading.py` (cocok kunci PG/BS; isian singkat: normalisasi + kunci/alternatif); esai → `needs_review`; ubah nilai dan umpan balik per jawaban; rekap; terbitkan nilai.
- **Frontend:** mahasiswa `/student/exams`, `/student/exams/:examId`, ruang ujian `/student/exams/:examId/attempt` (sisa waktu, navigasi nomor dengan tanda terjawab, status tersimpan, konfirmasi Kumpulkan), `/student/results/:attemptId`; dosen: tab Peserta & Nilai di detail paket, halaman tinjau jawaban per mahasiswa.
- **Tes:** mahasiswa bukan peserta kelas → 404; mulai di luar jendela atau dua kali → 409; simpan jawaban setelah batas → 409; kunci tidak terkirim sebelum nilai terbit; tabel kasus normalisasi dan jawaban alternatif isian singkat; ujian yang sudah dikerjakan tidak dapat diubah, diambil ulang dari paket, atau dihapus (409); hapus mahasiswa yang punya pengerjaan → 409.
- **Kriteria:** skenario demo: dosen menerbitkan → mahasiswa mengerjakan → PG/BS/isian dinilai otomatis, esai dinilai dosen → nilai terbit → mahasiswa melihat hasil.
- **Status:** selesai (2026-12-20) dengan penjagaan ruang ujian D-50 dan rincian D-51; uji manual di browser belum.
  - Backend: migration `c4f7a1e9b2d6` + `e2a9d4b7c3f8` [`exams.show_answer_key`, D-52] (`exams.status`, `exams.results_published_at`, `exam_attempts` + `violation_count`, `exam_answers` tanpa kolom LLM, CHECK). `exams/grading.py` (normalisasi isian singkat, nilai otomatis, finalisasi pengerjaan lewat batas saat dibaca dan saat startup), `exams/attempts.py` (peserta + status pengerjaan + nilai, tinjau, nilai manual), `exams/student.py` (daftar/detail ujian mahasiswa, mulai, lanjutkan, simpan jawaban, kumpulkan, catat pelanggaran, hasil), `academic/student.py` (Kelas Saya mahasiswa); `router.py` ditambah terbit/batal terbit/terbitkan nilai dan kunci 409 setelah ada pengerjaan; `require_student`.
  - Frontend: mahasiswa `features/student/` (Kelas Saya + detail, Ujian, detail ujian, ruang ujian `ExamRoomPage` dengan `useExamGuard` [masuk layar penuh langsung saat Mulai], hasil, dashboard); dosen: Terbitkan/Batalkan terbit, panel Peserta dan nilai (polling 15 detik, rekap, Terbitkan nilai), `AttemptReviewPage`, `AnswerCard`.
  - Tes: pytest 378 (17 di di `test_exam_attempts.py`: normalisasi, aturan terbit, visibilitas mahasiswa, mulai sekali di dalam jendela, batas waktu dibatasi `ends_at`, validasi + penilaian jawaban, finalisasi lewat batas saat dibaca dan saat startup, status peserta, kunci 409 + hapus mahasiswa 409, nilai manual + terbit nilai + hasil, hasil langsung untuk ujian tanpa esai, nilai manual hanya esai + kunci jawaban opsional [D-52], dosen lain 404), Vitest 108 (fase, aksi mahasiswa, sisa waktu, terjawab, urutan, nilai 0–100, rekap, validasi nilai). Migration diuji upgrade → downgrade → upgrade dan `alembic check`.
  - Belum: uji manual layar penuh di beberapa browser; screenshot tidak dapat dicegah sepenuhnya (D-50).

### M10 — Penilaian esai LLM (D-46, D-55)

- **Tujuan:** penilaian esai otomatis mengikuti PA Salsabilla sebagai usulan bagi dosen, tanpa PoC-3 (D-55).
- **Fitur:** GRD-2 (toleransi salah ketik), GRD-4, GRD-5 (usulan AI + alasan), GRD-6 (terbit otomatis), GRD-8, GEN-5/BANK-5 (jawaban alternatif dan kata kunci dari generasi).
- **Perubahan DB:** migration `d8c3f5a2e7b1`: `questions.keywords`, `exam_questions.keywords` (CHECK esai), `generated_questions.accepted_answers`/`keywords`, `exam_answers.ai_score`/`keyword_score`/`ai_reason`/`prompt_version`/`error_message` (+ CHECK 0–5), status `failed`, metode `approximate` dan `ai`, drop `exams.results_published_at`.
- **Status: selesai (2026-12-21).**
  - Backend: `exams/essay.py` (pra-proses, skor kata kunci, prompt `grade-essay-v1` few-shot KDD, `grade_attempt` task latar per pengerjaan dengan update bersyarat agar nilai dosen tidak tertimpa, `fail_interrupted` saat startup, `suggested_score`); `typos.py` (jarak Damerau–Levenshtein OSA, toleransi 1 salah ketik per 4 huruf maks. 3, susunan kata berbeda = 1 kesalahan, jawaban berangka harus persis, D-56; juga untuk kata kunci esai); `grading.py` ( −25 % per salah ketik, metode `approximate`; `settle` menutup pengerjaan lewat batas dan menjadwalkan penilaian esai); endpoint `POST /exams/{id}/attempts/{attempt_id}/accept-ai` dan `/ai-grading`; `publish-results` dihapus, hasil mahasiswa terlihat bila tidak ada jawaban `ungraded`/`needs_review`/`failed`. Generasi `gen-C-v5`: `accepted_answers` (kepanjangan singkatan wajib, batas 3 kata hanya untuk kunci) dan `keywords` esai, dibersihkan di `run.py`, ikut diubah/diterima di review. Kata kunci di bank soal, salinan ujian, dan naskah kunci.
  - Frontend: kata kunci (satu baris per kata kunci, sinonim dipisah koma) dan jawaban alternatif di form bank soal dan form ubah kandidat; tinjau pengerjaan: usulan AI + skor LLM + skor kata kunci + alasan, form terisi usulan, **Terima semua usulan AI**, **Nilai ulang dengan AI**, muat ulang tiap 4 detik selama AI menilai, keterangan "Mendekati (n salah ketik)"; tombol Terbitkan nilai dihapus; **Unduh rekap (CSV)** di panel Peserta dan nilai.
  - Tes: pytest 423 (`test_essay_grading.py`: toleransi dan jumlah salah ketik, skor kata kunci, salinan kata kunci, nilai isian singkat bertahap, singkatan harus persis, esai kata kunci + LLM + Terima semua usulan, tanpa kata kunci cocok tetap memanggil LLM (D-56), kata kunci toleran salah ketik, LLM saja, gagal → Nilai ulang, nilai dosen tidak ditimpa, startup → `failed`, validasi kata kunci; `test_generation.py`: alternatif singkatan dan kata kunci esai), Vitest 114 (kata kunci draf, AI tertunda, jumlah salah ketik, rekap CSV). LLM selalu di-mock.
  - Belum: uji dengan Gemini asli pada jawaban nyata; evaluasi QWK/MAE usulan AI vs nilai dosen (M11).

### M11 — Evaluasi, polish, rilis demo (sebelumnya M9, D-46)

- **Tujuan:** Siap untuk pengujian Bab 4 dan demo/sidang.
- **Fitur:** DASH-1..3, OPS-1, EVAL-1, penutupan celah PRO-1/COM-1; evaluasi penilaian esai: QWK, MAE, dan akurasi usulan AI (`exam_answers.ai_score`, `keyword_score`) terhadap nilai akhir dosen (D-46, D-55).
- **Frontend:** dashboard dosen/mahasiswa/admin dengan data nyata; pesan error; responsif dasar; penyisiran `UI_DESIGN` §9.
- **Backend:** ekspor/query data evaluasi (kueri atau skrip dari `question_generations`, `generated_questions`, `questions`, `exam_answers`); logging; seed demo.
- **Perubahan DB:** hanya bila temuan nyata.
- **Kriteria:** `docker compose up` dari clone bersih + `.env` menjalankan seluruh sistem; skenario demo lengkap berjalan; data untuk evaluasi (mode segmentasi, penerimaan/penolakan/edit, penilaian esai) dapat diekspor; dokumen sesuai kondisi akhir.

## 6. Tahap 2 (opsional, setelah M11)

Dikerjakan hanya bila waktu tersisa dan atas keputusan eksplisit (FEATURE_SCOPE aturan perubahan scope). Paket ujian (manual dan otomatis), unduh naskah, ujian online, dan penilaian sudah dipindah ke M8–M10 (D-46). Urutan prioritas sisa: statistik nilai lanjutan (D-5) → acak urutan soal/opsi per mahasiswa (D-11) → duplikat paket (D-12) → distribusi Bloom (D-9) → regenerate per soal (D-6) → lainnya. Tiap item memerlukan migration baru dan pembaruan dokumen.

## 7. Ketergantungan dan risiko jadwal

| Risiko | Mitigasi |
|---|---|
| Kualitas segmentasi rendah pada materi nyata | PoC-1 (notebook 01); mode `full_llm` sebagai jaring pengaman; koreksi manual dosen (TOP-2) |
| Kuota/rate limit LLM | Retry + semaphore; mock di tes; satu provider; model ekonomis untuk segmentasi |
| Migrasi Next.js → Vite memakan waktu | Komponen UI sudah ada; hanya lapisan routing/auth yang ditulis ulang; dikerjakan di M1 sebelum fitur |
| Scope merayap | FEATURE_SCOPE sebagai gerbang; fitur baru masuk Tahap 2 |
| Hilangnya data saat reset volume Postgres (M0) | Dilakukan sekali, hanya data seed/uji; konfirmasi pengguna sebelum eksekusi |
| Tahap Ujian (D-46) menggeser evaluasi (M11) | M8 diselesaikan lebih dulu; bila waktu habis, potong dari belakang: M10 (esai tetap dinilai dosen manual) → M9 |
| Usulan penilaian esai AI belum divalidasi (PoC-3 dibatalkan, D-55) | Usulan selalu ditinjau dosen; skor AI dan nilai akhir dosen tersimpan untuk evaluasi QWK/MAE di M11 |
| Penilaian esai LLM tidak konsisten atau bias | Temperature rendah, uji kestabilan (P3.5), nilai AI hanya usulan, dosen menerbitkan nilai |
