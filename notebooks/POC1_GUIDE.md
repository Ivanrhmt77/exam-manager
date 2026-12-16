# Cara kerja PoC-1: dari file materi sampai jadi chunk

## Gambaran besar

```
file materi → 1. ekstraksi → 2. pre-processing → 3. segmentasi → 4. chunking
              (baca isi)     (bersihkan)          (bagi topik)    (potong kecil)
```

Tujuannya: dosen mengunggah materi, sistem membaginya per topik, lalu memotong tiap topik menjadi potongan kecil (**chunk**) yang nanti dipakai AI untuk membuat soal.

## 1. Ekstraksi: membaca isi file

File diubah menjadi daftar **elemen** berurutan. Satu elemen adalah satu judul atau satu blok teks, beserta nomor halamannya.

```
[0] halaman 3  JUDUL  Tipe Data Standar
[1] halaman 3  teks   Data merupakan suatu nilai yang bisa dinyatakan...
[2] halaman 4  JUDUL  Tabel Tipe Data
```

Cara membedakan judul dari teks biasa:

| Jenis file | Sesuatu dianggap judul bila |
|---|---|
| PDF dokumen | Hurufnya lebih besar (≥ 1,15 kali) daripada huruf isi |
| PDF slide | Hurufnya paling besar di bagian atas slide. Kalau bagian atas kosong (slide pembatas, outline, penutup), baris pendek berhuruf paling besar di slide itu |
| PPTX | Ada di kotak judul slide |
| DOCX | Memakai gaya Heading atau Title |
| TXT | Baris pendek yang bernomor atau huruf kapital semua |

**Tabel di PDF** disusun ulang. PDF menyimpan tabel sebagai teks lepas, jadi teks yang sejajar dikumpulkan menjadi satu baris:

```
Data | supervised | unsupervised
Label | Ya | Tidak
```

## 2. Pre-processing: membuang yang bukan materi

Dikerjakan berurutan:

1. Rapikan karakter aneh (bullet, panah, kode rusak).
2. Buang baris yang isinya hanya link atau email (sumber, kontak dosen). LLM tidak membuka link, jadi baris seperti itu tidak menambah bahan soal. Link di dalam kalimat ("Situs resmi PHP beralamat di http://www.php.net") tetap dipertahankan karena itu isi materi.
3. Buang elemen yang hanya berisi simbol.
4. Buang nomor halaman di pinggir atas atau bawah.
5. Buang header dan footer, yaitu teks pinggir yang berulang di banyak halaman.
6. Buang sampul (halaman 1 yang teksnya sedikit).
7. Buang latihan, referensi, penutup, dan ringkasan/kesimpulan, dari judulnya sampai judul berikutnya. Ringkasan dibuang karena isinya mengulang topik-topik sebelumnya (judul harus "Ringkasan", "Kesimpulan", "Summary", dan sejenisnya, berdiri sendiri atau diikuti tanda pemisah).
8. Kalau ada slide "Overview", "Outline", atau "Contents" di 5 halaman pertama (sebagai judul, atau baris pertama sebuah blok teks), butirnya disimpan sebagai **daftar topik**, lalu slide itu dibuang. Butir yang berupa URL atau email tidak ikut.
9. Gabungkan potongan yang seharusnya satu: judul yang terbelah dua baris, dan teks pendek di halaman yang sama.

Semua yang dibuang dicatat beserta alasannya di `02_removed.json`, jadi bisa dicek.

### Tambahan: deskripsi gambar (PDF, PPTX, DOCX)

Gambar dan diagram tidak terbaca sebagai teks. Berlaku untuk semua format yang punya gambar; dokumen tanpa gambar (dan TXT) dilewati. Caranya:

1. Cari yang bergambar. PDF: halaman dengan gambar, diagram, atau hampir tanpa teks. PPTX: slide yang berisi gambar. DOCX: setiap gambar di badan dokumen. Gambar kecil dan gambar yang sama berulang di banyak halaman (logo, template) tidak dihitung, begitu juga yang ada di sampul, overview, latihan, dan referensi.
2. Kirim ke Gemini, 5 halaman/gambar sekali kirim. PDF dikirim sebagai potongan halaman PDF (supaya diagram vektor ikut). PPTX dan DOCX dikirim sebagai berkas gambar aslinya, ditemani teks di sekitarnya (isi slide, atau judul dan paragraf dekat gambar) supaya Gemini tahu konteksnya.
3. Gemini hanya mendeskripsikan gambar yang berisi informasi materi (diagram, grafik, tabel, kode beserta hasilnya, ilustrasi konsep). Logo, ikon, dan hiasan dilewati. Yang ditulis hanya intinya, yaitu hal yang bisa dijadikan bahan soal (fakta, angka, komponen dan hubungannya, tahapan, hasil), bukan tampilan seperti warna, posisi, atau bingkai, kecuali tampilan itu bermakna. Setiap halaman dijelaskan mandiri, tanpa merujuk halaman lain, karena nanti dipakai terpisah (prompt `fig-v4`).
4. Deskripsinya disisipkan sebagai teks `[Deskripsi gambar] ...` di akhir halaman/slide tersebut; untuk DOCX tepat di posisi gambarnya.

Yang tidak tertangkap: diagram yang digambar dengan shape, SmartArt, dan chart bawaan PowerPoint/Word, karena itu bukan berkas gambar.

Hasilnya disimpan sebagai versi terpisah (folder `__gambar`) agar bisa dibandingkan dengan versi teks saja. Batas topik versi gambar **disalin dari versi teks**, bukan dihitung ulang: deskripsi tidak menambah informasi untuk segmentasi, sedangkan perubahan kecil di daftar elemen bisa membuat LLM membagi topik secara berbeda. Jadi kedua versi hanya berbeda di isi chunk (`FIGURE_SEGMENT_FROM_TEXT`).

## 3. Segmentasi: membagi materi menjadi topik

Intinya mencari **topik dimulai dari elemen berapa sampai berapa**.

### a. `numbering`: ikuti nomor bab (tanpa AI)

Dipakai kalau sebagian besar judul bernomor (minimal 60%).

1. Ambil nomor tingkat paling atas (`1.`, `2.`, `3.`).
2. Setiap nomor itu memulai topik baru.
3. Topik selesai tepat sebelum nomor berikutnya. Subbab (`1.1`, `1.2`) ikut di dalamnya.

```
[0]  1. Sistem Angka          → topik 1: elemen 0–22
[23] 2. Memori Komputer       → topik 2: elemen 23–28
[29] 3. Bilangan Bulat        → topik 3: elemen 29–62
```

### b. `overview`: ikuti daftar topik dari dosen (AI mencari letaknya)

Dipakai kalau ada slide "Overview" atau "Contents".

1. Gemini diberi daftar topik dari slide itu, plus ringkasan semua elemen (judul utuh, teks hanya 160 karakter awal; deskripsi gambar diganti penanda `[gambar]`).
2. Gemini menjawab: setiap topik mulai dan selesai di elemen berapa.
3. Daftar dipakai sebagai acuan nama dan cakupan, tetapi urutan topik mengikuti urutan materi. Setiap butir yang ada isinya wajib menjadi satu topik (tidak boleh digabung dengan butir lain). Butir tanpa isi (misalnya "Praktikum") dilewati. Butir yang ternyata bagian besar boleh dipecah menjadi beberapa konsep.

Contoh yang dikirim:

```
Daftar topik: 1. Tipe Data Standar  2. Identifier  3. Variabel ...
[0] h3 JUDUL: Tipe Data Standar
[1] h3 teks: Data merupakan suatu nilai yang bisa dinyatakan...
```

Contoh jawabannya: `Tipe Data Standar: elemen 0–3`, `Identifier: elemen 4–5`, dan seterusnya.

AI tidak mengarang topik, hanya mencari letaknya. Kelemahannya: kalau slide itu ternyata bukan daftar topik (seperti CT101, isinya tujuan belajar), hasilnya jelek.

### c. `full_llm`: AI membagi sendiri

Dipakai kalau dua cara di atas tidak bisa. Gemini menerima ringkasan elemen **tanpa** daftar topik, lalu menentukan sendiri jumlah topik, nama, dan batasnya, dengan nama berbahasa Indonesia.

Aturan pembagian topik (prompt `seg-v2`, berlaku juga untuk `overview`):

- Satu topik = satu konsep utama beserta penjelasan lanjutannya: cara kerja, langkah/algoritma, rumus, ukuran atau perhitungan yang dipakainya, contoh, kelebihan dan kekurangan. Semua itu ikut topik konsepnya walau punya judul slide sendiri.
- Ilustrasi dan contoh kasus tidak pernah jadi topik sendiri.
- Topik baru dimulai hanya saat materi pindah ke konsep utama lain yang setara. Setiap topik harus cukup luas untuk beberapa soal.
- Slide pembatas bagian, daftar isi bagian, dan slide penutup ikut topik di dekatnya.

Deskripsi gambar tidak ikut dikirim saat segmentasi, hanya penanda `[gambar]`. Isinya kebanyakan tampilan visual ("ilustrasi berisi 6 objek…") yang justru mengaburkan pergantian topik.

Materi yang sangat panjang (lebih dari 300 elemen) dikirim bertahap, lalu topik yang terpotong di sambungan digabung lagi.

### d. `baseline`: bagi rata (hanya pembanding)

Elemen dibagi sama banyak tanpa membaca isinya. Dipakai untuk membuktikan bahwa tiga cara di atas memang lebih baik. **Tidak dipakai di aplikasi.**

### Setelah itu

- **Dirapikan:** kalau ada rentang yang tumpang tindih atau elemen yang terlewat, kode membetulkannya.
- **`auto` memilih** cara pertama yang bisa jalan: `numbering` → `overview` → `full_llm`. Inilah yang dipakai aplikasi. `auto` hanya mengecek bisa atau tidaknya, belum mengecek bagus atau tidaknya.
- **Jawaban Gemini disimpan**, jadi Run All berikutnya tidak memanggil ulang selama materi dan prompt tidak berubah.

## 4. Chunking: memotong topik menjadi potongan kecil

Satu topik bisa terlalu panjang untuk dikirim ke AI sekaligus, jadi dipotong.

1. Ambil elemen dalam satu topik, gabungkan berurutan.
2. Begitu mencapai batas ukuran (misalnya 200 token, sekitar 800 karakter), tutup chunk dan mulai yang baru.
3. Elemen yang terlalu panjang dipecah per baris atau kalimat. **Deskripsi gambar tidak pernah dipecah**, kecuali lebih panjang dari ukuran chunk; potongan berikutnya diberi awalan `[Deskripsi gambar, lanjutan]`.
4. Chunk baru diawali kalimat utuh terakhir dari chunk sebelumnya (**overlap**, maksimal 50 token), supaya konteksnya tidak putus. Overlap tidak pernah memotong kalimat dan tidak pernah mengambil deskripsi gambar.
5. Kalau sisa terakhir terlalu kecil, digabung ke chunk sebelumnya.

```
Topik "Operator"
  chunk 1: [ Operator ... Operator Aritmatika ... ]
  chunk 2:                        [ ...akhir chunk 1 | Operator Modulus ... ]
```

Aturan penting: **chunk tidak pernah melewati batas topik**, supaya soal untuk satu topik tidak tercampur isi topik lain. Teksnya tetap dalam bahasa asli materi.

Ukuran 200, 350, dan 500 token dicoba semua. Ukuran terbaik baru diputuskan di PoC-2, dari kualitas soalnya.

## 5. Cara menilai hasilnya

Batas topik dari sistem dibandingkan dengan **label emas** (pembagian topik yang benar menurut manusia). Batas yang meleset paling banyak 1 halaman masih dianggap benar. Skornya **F1**, dari 0 sampai 1; targetnya minimal 0,7.

Yang tidak bisa diukur dengan label emas dinilai manual lewat dua template di `outputs/segmentation/` (salin ke `data/review/` lalu isi):

- `manual_review_template.csv` → `manual_review.csv`: `name_score` (0/1/2, apakah nama topik cocok dengan isinya) dan `coherence` (1–5, apakah isi topik satu pokok bahasan).
- `figure_review_template.csv` → `figure_review_{versi}.csv`: `correct` (0/1/2, apakah deskripsi gambar benar dan lengkap).

Hasil lengkap eksperimen dan rekomendasinya ada di `docs/POC_FINDINGS.md`.

## Folder hasil

Di `outputs/segmentation/{materi}/`, nomor file sama dengan urutan tahap:

| File | Isinya |
|---|---|
| `01_elements_raw.json` | Hasil ekstraksi |
| `02_elements_clean.json`, `02_removed.json` | Sesudah dibersihkan, dan yang dibuang |
| `03_structure.json` | Nomor bab dan daftar overview yang ditemukan |
| `04_segments.auto.json` | **Pembagian topik** |
| `05_chunks.auto.json` | **Chunk** |
| `06_evaluation.json` | Skor |
