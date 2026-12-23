# File uji impor

File untuk mencoba tombol **Impor dari file** di halaman admin.

Setiap data punya satu file CSV dan satu file JSON. Isinya campuran: baris yang benar ada di atas, baris yang sengaja salah ada di bawah. Isi file CSV dan JSON sama persis. Pilih salah satu untuk diimpor. Bila file kedua diimpor setelah yang pertama, semua barisnya dilewati karena datanya sudah terdaftar, dan itu bisa dipakai untuk menguji impor ulang.

Urutan impor: **program studi → dosen → mahasiswa → mata kuliah → kelas**. File kelas membutuhkan dosen dan mata kuliah dari file sebelumnya.

Kata sandi awal akun hasil impor **sama dengan NIP (dosen) atau NRP (mahasiswa)**, dan akun wajib mengganti kata sandi saat pertama masuk.

Pada pasangan baris "Ganda A" dan "Ganda B", baris pertama tetap berhasil. Baris berikutnya yang memakai email, NIP/NRP, atau kode yang sama akan dilewati.

## 1. Program studi: `1-program-studi/program-studi.csv` dan `program-studi.json`

Tombol **Impor** ada di panel Program studi, halaman **Program Studi**.

| File | Berhasil | Dilewati |
|---|---|---|
| `program-studi.csv` atau `program-studi.json` | 5 | 6 |

- Baris benar: departemen ditulis dengan kode, nama lengkap, dan huruf kecil. Jenjang ditulis `D3`, `LJ`, `S.Tr.`, `d4`, dan `Sarjana Terapan`; `D4` dan `Sarjana Terapan` dibaca sebagai S.Tr. Spasi ganda di nama dirapikan.
- Baris dilewati: departemen kosong, departemen tidak ditemukan (DTE), jenjang tidak dikenal (S1), nama kosong, program studi ganda di file (D3 Teknik Komputer), dan program studi sudah terdaftar (S.Tr. Teknik Informatika).

## 2. Dosen: `2-dosen/dosen.csv` dan `dosen.json`

| File | Berhasil | Dilewati |
|---|---|---|
| `dosen.csv` atau `dosen.json` | 8 | 9 |

- Baris benar: departemen ditulis dengan kode (`DTIK`), nama lengkap departemen, dan huruf kecil (`dtik`).
- Baris dilewati: nama kosong, email tidak valid, NIP kosong, departemen kosong, departemen tidak ditemukan, email ganda di file, NIP ganda di file, email sudah terdaftar (dosen1), dan NIP sudah terdaftar.

## 3. Mahasiswa: `3-mahasiswa/mahasiswa.csv` dan `mahasiswa.json`

| File | Berhasil | Dilewati |
|---|---|---|
| `mahasiswa.csv` atau `mahasiswa.json` | 22 | 9 |

- Baris benar: tersebar di 4 prodi. Dua baris menulis prodi dengan spasi berlebih dan huruf besar semua, dan prodinya tetap dikenali.
- Baris dilewati: jenisnya sama seperti dosen. Bedanya, departemen diganti program studi, misalnya "S1 Teknik Informatika" yang tidak ada.
- Untuk tab **Tempel daftar NRP** di detail kelas, salin beberapa NRP dari `mahasiswa.csv` setelah diimpor. Tambahkan `3199999999` untuk menguji pesan "tidak ditemukan" dan `3124600001` untuk menguji pesan "sudah terdaftar" (bila kelasnya Fisika Kelas A).

## 4. Mata kuliah: `4-mata-kuliah/mata-kuliah.csv` dan `mata-kuliah.json`

| File | Berhasil | Dilewati |
|---|---|---|
| `mata-kuliah.csv` atau `mata-kuliah.json` | 8 | 8 |

- Baris benar mencakup semua kategori (MW, MPP, MPI, MPK, MBKM) dan semua jenis (Teori, Praktikum, Workshop).
- Ada juga deskripsi yang mengandung koma dan tanda kutip, serta kategori dan jenis yang ditulis dengan huruf kecil.
- Baris dilewati: kode kosong, nama kosong, SKS bukan angka, SKS lebih dari 99, kategori tidak dikenal, jenis tidak dikenal, kode ganda di file, dan kode sudah terdaftar (FIS-101).

## 5. Kelas: `5-kelas/kelas.csv` dan `kelas.json`

**Sebelum impor:**
- impor dulu file dosen dan mata kuliah;
- nonaktifkan dosen **Hendra Wijaya** di halaman Dosen untuk menguji alasan "Dosen nonaktif".

| File | Berhasil | Dilewati |
|---|---|---|
| `kelas.csv` atau `kelas.json` | 9 | 11 |

Baris yang benar mencakup:
- dua kelas Basis Data, yang menjadi Kelas A dan B;
- tahun ditulis `2026/2027` atau `2026`, dan jam ditulis `8.00`;
- satu kelas di semester Genap (status Mendatang) dan satu di 2025 Antara Genap (status Selesai);
- satu kelas tanpa jadwal;
- satu kelas Fisika tambahan untuk dosen1, yang menjadi Kelas C;
- satu kelas Fisika hari Kamis. Impor kelas tidak memeriksa kelas yang sama, jadi bila file kedua ikut diimpor, kelas-kelas ini terbuat lagi dengan huruf berikutnya.

Penugasan dosen yang belum ada ikut ditambahkan otomatis.

Baris dilewati karena:
- kode mata kuliah kosong atau tidak ditemukan;
- NIP kosong atau tidak ditemukan;
- dosen nonaktif;
- tahun diisi tanpa semester, tahun tidak valid, atau semester tidak dikenal;
- hari tidak dikenal (Minggu);
- jam tidak valid, atau jam selesai sebelum jam mulai.

## 6. Format file salah (bisa dicoba di halaman impor mana saja)

| File | Seharusnya |
|---|---|
| `file-kosong.csv` | Pesan "File kosong" |
| `hanya-judul-kolom.csv` | Pesan "File tidak berisi data" |
| `kolom-wajib-kurang.csv` | Pesan "Kolom wajib tidak ditemukan", diikuti nama kolom yang kurang |
| `json-rusak.json` | Pesan "File JSON tidak valid" |
| `json-bukan-daftar.json` | Pesan bahwa JSON harus berupa daftar |
| `json-daftar-kosong.json` | Pesan "Kolom wajib tidak ditemukan" (karena daftarnya kosong) |
| `bukan-csv.txt` | Tidak muncul di jendela pilih file. Bila dipaksa (pilih "Semua file"), muncul pesan "Format file tidak didukung" |
