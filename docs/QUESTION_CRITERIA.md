# Kriteria Kualitas Soal dan Prompt Uji

Bahan evaluasi generasi soal: dipakai untuk uji manual awal dan untuk PoC-2 (DEVELOPMENT_PLAN §3.6).

## 1. Sumber

Buku Proyek Akhir Khanza Fadila Azhara (PENS), Lampiran F, yang mengacu pada Puspendik Kemendikbud, *Panduan Penilaian Tes Tertulis* (2019). Daftar di bawah adalah ringkasan; redaksi asli ada pada lampiran buku tersebut.

## 2. Kriteria per tipe soal

Setiap butir dinilai terpenuhi (1) atau tidak (0).

### 2.1 Pilihan ganda (PG)

| Kode | Kriteria |
|---|---|
| PG1 | Soal sesuai indikator pembelajaran |
| PG2 | Semua pilihan jawaban relevan dan setara |
| PG3 | Hanya satu jawaban yang benar |
| PG4 | Pertanyaan jelas dan tegas |
| PG5 | Pertanyaan dan pilihan berfokus pada materi |
| PG6 | Tidak membocorkan jawaban |
| PG7 | Tidak memakai negatif ganda |
| PG8 | Panjang pilihan jawaban seimbang |
| PG9 | Tidak memakai pilihan "semua benar" atau "semua salah" |
| PG10 | Pilihan berupa angka diurutkan secara logis |
| PG11 | Gambar, grafik, atau tabel jelas dan berfungsi |
| PG12 | Soal berdiri sendiri, tidak bergantung pada soal lain |
| PG13 | Menggunakan Bahasa Indonesia yang benar |
| PG14 | Bahasa mudah dipahami |
| PG15 | Tidak memakai bahasa daerah atau istilah lokal |
| PG16 | Kata yang berulang di pilihan dipindahkan ke pokok soal |

### 2.2 Jawaban singkat (JS)

| Kode | Kriteria |
|---|---|
| JS1 | Soal sesuai indikator pembelajaran |
| JS2 | Soal logis dan relevan |
| JS3 | Hanya satu kunci jawaban yang benar |
| JS4 | Pertanyaan jelas dan tegas |
| JS5 | Soal jawaban singkat memakai kalimat tanya |
| JS6 | Soal isian memakai kalimat pernyataan |
| JS7 | Berfokus pada materi |
| JS8 | Tidak membocorkan jawaban |
| JS9 | Tidak memakai negatif ganda |
| JS10 | Gambar atau tabel jelas |
| JS11 | Soal berdiri sendiri |
| JS12 | Jawaban berupa kata, frasa, angka, atau simbol yang singkat |
| JS13 | Menggunakan Bahasa Indonesia yang benar |
| JS14 | Bahasa mudah dipahami |
| JS15 | Tidak memakai bahasa daerah |

### 2.3 Benar/Salah (BS)

| Kode | Kriteria |
|---|---|
| BS1 | Konsep benar, terbaru, dan tidak ambigu |
| BS2 | Soal sesuai indikator pembelajaran |
| BS3 | Soal logis dan relevan |
| BS4 | Pernyataan jelas dan tegas |
| BS5 | Berfokus pada materi |
| BS6 | Tidak membocorkan jawaban |
| BS7 | Tidak memakai negatif ganda |
| BS8 | Gambar atau tabel jelas |
| BS9 | Menggunakan Bahasa Indonesia yang benar |
| BS10 | Bahasa mudah dipahami |
| BS11 | Tidak memakai bahasa daerah |

### 2.4 Esai

Buku rujukan tidak mencakup tipe ini. Daftar berikut disusun untuk PoC-2 mengikuti aspek yang sama pada panduan Puspendik untuk soal uraian (materi, konstruksi, bahasa). Ini ringkasan, belum dicocokkan dengan redaksi asli panduan; pencocokan dijadwalkan di M7 (D-32), sebelum evaluasi M9.

| Kode | Kriteria |
|---|---|
| ES1 | Soal sesuai indikator pembelajaran |
| ES2 | Batasan pertanyaan dan jawaban yang diharapkan jelas (lingkup, jumlah poin) |
| ES3 | Berfokus pada materi |
| ES4 | Memakai kata tanya atau perintah yang menuntut uraian (jelaskan, bandingkan, uraikan) |
| ES5 | Ada pedoman penskoran (rubrik) yang sesuai dengan jawaban model |
| ES6 | Soal berdiri sendiri, tidak bergantung pada soal lain |
| ES7 | Tidak memakai negatif ganda atau kalimat bertafsiran ganda |
| ES8 | Menggunakan Bahasa Indonesia yang benar dan mudah dipahami |
| ES9 | Tidak memakai bahasa daerah |

Kriteria gambar/grafik/tabel (PG11, JS10, BS8) dicatat "tidak berlaku" bila soal tidak memakainya, dan tidak ikut dihitung.

## 3. Pemeriksaan tambahan

Daftar di §2 terutama menilai bentuk soal. Pada contoh soal di buku rujukan, ada kunci jawaban yang tidak cocok dengan modulnya (mis. soal 39, 49, 59) dan soal yang menyebut jawabannya sendiri (soal 38) tetapi tetap dinilai memenuhi. Karena itu ditambahkan:

| Kode | Pemeriksaan | Cara |
|---|---|---|
| X1 | Kunci jawaban benar | Cocokkan dengan materi; hitungan dihitung ulang manual |
| X2 | Bersumber dari materi | `source_quote` benar-benar ada di halaman `source_page` dan mendukung kunci |
| X3 | Bahasa sesuai D-27 | Soal berbahasa Indonesia walau materi berbahasa Inggris; istilah teknis dipertahankan |
| X4 | Cakupan benar | Tidak diambil dari sampul, latihan, atau referensi |
| X5 | Tidak duplikat | Tidak ada dua soal yang menanyakan hal yang sama |

## 4. Cara menghitung

- **Kepatuhan butir** = butir terpenuhi ÷ butir yang berlaku × 100 % (sama dengan buku rujukan, agar bisa dibandingkan).
- **Soal lolos penuh** = persentase soal yang memenuhi semua butir yang berlaku. Lebih ketat, karena butir yang hampir selalu terpenuhi membuat angka kepatuhan butir tampak tinggi.
- **Kunci benar (X1)** dilaporkan terpisah. Soal dengan kunci salah dianggap tidak layak pakai, berapa pun skor lainnya.
- Jumlah butir yang berlaku per soal di notebook 02: PG 15 (tanpa PG11), JS 13 (tanpa JS10, dan hanya satu dari JS5/JS6), BS 10 (tanpa BS8), esai 9. Penilai menuliskan kode yang **tidak** terpenuhi di kolom `kaidah_gagal`.

Penilaian ini melengkapi, bukan menggantikan, rubrik skala 1–5 di DEVELOPMENT_PLAN §3.6.

## 5. Prompt uji `v1`

Prompt di bawah untuk uji manual awal. Prompt PoC-2 (varian A, B, C) ada di sel "Varian prompt" `notebooks/02_question_generation.ipynb`; varian B dan C memakai aturan yang sama dengan prompt ini, dengan "materi yang dilampirkan" diganti konteks chunk bernomor.

Untuk uji manual di Google AI Studio: lampirkan satu PDF materi, isi `{mata_kuliah}` dan `{topik}`, lalu kirim. Komposisi 4 PG, 3 BS, 3 JS hanya untuk uji coba; di aplikasi satu permintaan memakai satu tipe dan satu tingkat kesulitan (A-06).

```text
Anda adalah dosen ahli mata kuliah {mata_kuliah} yang menyusun soal ujian untuk mahasiswa.

TUGAS
Buat tepat 10 soal tentang topik "{topik}" berdasarkan HANYA materi yang dilampirkan:
- 4 soal pilihan ganda (multiple_choice)
- 3 soal benar/salah (true_false)
- 3 soal jawaban singkat (short_answer)
Tingkat kesulitan semua soal: medium. Utamakan pemahaman dan penerapan konsep, bukan hafalan dangkal.

ATURAN UMUM
1. Jangan memakai pengetahuan di luar materi. Bila materi tidak cukup untuk 10 soal yang baik, buat lebih sedikit dan jelaskan alasannya di "notes".
2. Jangan membuat soal dari halaman sampul, daftar isi, latihan, atau referensi.
3. Gunakan Bahasa Indonesia yang baku dan mudah dipahami, walaupun materi berbahasa Inggris. Istilah teknis tetap dalam bahasa aslinya. Jangan memakai bahasa daerah.
4. Setiap soal harus berdiri sendiri: jangan bergantung pada soal lain dan jangan memakai frasa seperti "menurut materi", "pada slide", "pada gambar di atas", atau "pada contoh tersebut". Jika soal memerlukan data atau potongan kode, tuliskan lengkap di dalam soal.
5. Pertanyaan jelas, tegas, dan hanya menanyakan satu hal.
6. Jangan memakai negatif ganda.
7. Jangan membocorkan jawaban, baik di dalam soal itu sendiri maupun di soal lain.
8. Jangan membuat dua soal yang menanyakan hal yang sama.
9. Jika soal melibatkan perhitungan atau keluaran kode, hitung atau telusuri ulang langkah demi langkah sebelum menetapkan kunci, dan cantumkan langkahnya di "explanation".

ATURAN PILIHAN GANDA
- Tepat 4 pilihan, tepat 1 benar.
- Pengecoh masuk akal, setara jenisnya dengan kunci, tetapi jelas salah menurut materi.
- Panjang semua pilihan seimbang; kunci tidak boleh paling panjang atau paling rinci sendiri.
- Jangan memakai "semua benar", "semua salah", atau "A dan B benar".
- Pilihan berupa angka diurutkan dari kecil ke besar.
- Kata yang berulang di setiap pilihan dipindahkan ke pertanyaan.
- Sebarkan posisi jawaban benar, jangan selalu di posisi yang sama.

ATURAN BENAR/SALAH
- Berupa satu pernyataan dengan satu gagasan, bukan kalimat tanya.
- Jangan memakai kata mutlak: selalu, tidak pernah, semua, tidak ada.
- Campurkan jawaban benar dan salah.

ATURAN JAWABAN SINGKAT
- Berupa kalimat tanya, atau kalimat pernyataan dengan bagian rumpang.
- Jawaban hanya satu yang mungkin benar, berupa kata, frasa, angka, atau simbol, paling banyak 3 kata.

FORMAT KELUARAN
Kembalikan HANYA JSON valid, tanpa teks lain dan tanpa markdown:
{
  "topic": "string",
  "questions": [
    {
      "number": 1,
      "question_type": "multiple_choice | true_false | short_answer",
      "difficulty": "medium",
      "bloom_level": "remember | understand | apply | analyze | evaluate | create",
      "question_text": "string",
      "options": [
        { "position": 1, "content": "string", "is_correct": false }
      ],
      "answer_key": "string atau null",
      "explanation": "alasan singkat mengapa jawaban itu benar",
      "source_quote": "kutipan persis dari materi yang mendukung jawaban",
      "source_page": 0
    }
  ],
  "notes": "string atau null"
}

Ketentuan field:
- multiple_choice: "options" berisi 4 item, "answer_key" null.
- true_false: "options" null, "answer_key" "true" atau "false".
- short_answer: "options" null, "answer_key" berisi jawaban singkat.
- "source_page" adalah nomor halaman PDF.
```
