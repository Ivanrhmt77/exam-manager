# ExamManager — System Flow

> Alur proses utama sistem (scope MVP). Komponen: [`SYSTEM_ARCHITECTURE.md`](SYSTEM_ARCHITECTURE.md). Tabel/kolom: [`DATABASE_DESIGN.md`](DATABASE_DESIGN.md). ID fitur: [`FEATURE_SCOPE.md`](FEATURE_SCOPE.md).

## 1. Login dan otorisasi (AUTH-1..5)

```mermaid
sequenceDiagram
    participant U as Pengguna
    participant F as Frontend
    participant A as API
    participant D as PostgreSQL
    U->>F: Isi email dan password
    F->>A: POST /auth/login
    A->>D: SELECT users WHERE email
    alt tidak ada / password salah / is_active false
        A-->>F: 401
        F-->>U: Pesan error
    else valid
        A-->>F: access_token, must_change_password, user
        F->>F: Simpan token (localStorage)
        alt must_change_password
            F-->>U: Halaman ganti password
            U->>F: Password baru
            F->>A: POST /auth/change-password
            A->>D: UPDATE password, must_change_password=false
        end
        F-->>U: Redirect ke beranda sesuai role
    end
    Note over F,A: Request berikutnya membawa Bearer token
    F->>A: GET endpoint terproteksi
    A->>D: Muat user (aktif?)
    A->>A: Cek role, akses mata kuliah, lalu kepemilikan
    A-->>F: 200 / 401 / 403 / 404
```

Aturan: `must_change_password = true` → semua endpoint kecuali `me` dan `change-password` membalas 403. Pemulihan sesi saat reload memakai `GET /auth/me`; 401 → kembali ke `/login`.

## 2. Admin mengelola user (ADM-1..3)

```mermaid
flowchart TD
    A[Admin buka halaman Dosen / Mahasiswa] --> B{Aksi}
    B -->|Tambah| C["Isi nama, email, NIP atau NRP; password awal = NIP/NRP"]
    C --> D{Validasi: email unik, NIP/NRP unik}
    D -->|gagal| E[409 / 422, tampilkan pesan]
    D -->|lolos| F["INSERT users role dosen/mahasiswa, must_change_password=true"]
    B -->|Ubah| G[PATCH users]
    B -->|Nonaktifkan| H["is_active=false, token lama langsung ditolak"]
    B -->|Reset password| I["Password kembali ke NIP/NRP, must_change_password=true"]
    B -->|Hapus| J{Konfirmasi}
    J -->|ya| K{"Dosen masih memiliki konten?"}
    K -->|ya| L["Ditolak 409 (FK RESTRICT), nonaktifkan saja"]
    K -->|tidak| M["DELETE users, cascade ke user_courses dan class_students"]
```

Penyerahan password awal ke pengguna dilakukan di luar sistem. Akun admin tidak dikelola lewat halaman ini (endpoint membalas 403).

**Impor dosen/mahasiswa (ADM-9).** Admin memilih file `.csv` (pemisah `,`/`;`/tab, baris pertama header `nama,email,nip` untuk dosen atau `nama,email,nrp` untuk mahasiswa; alias `name`, `nim`, dll.) atau `.json` (array objek atau objek berisi satu array, mis. `{"lecturers": [...]}`), maks. 2 MB dan 2.000 baris. File diurai di browser lalu ditampilkan pratinjau per baris dengan status "Siap" atau alasan: nama kosong, email tidak valid, NIP/NRP kosong, duplikat dalam file, email sudah terdaftar, NIP/NRP sudah terdaftar, teks terlalu panjang (`too_long`, D-67: nama > 100 atau NIP/NRP > 30 karakter). Hanya baris "Siap" yang dikirim ke `POST /users/import` per batch 100 baris berurutan. Server memeriksa ulang alasan yang sama (sumber kebenaran), membuat akun yang valid (password awal = NIP/NRP, `must_change_password=true`) dan melaporkan baris yang dilewati beserta nomor barisnya; satu baris gagal tidak membatalkan baris lain. Hasil akhir: jumlah akun dibuat dan daftar baris dilewati.

**Impor mata kuliah (ADM-9).** Sama seperti di atas dengan kolom `kode,nama,sks,kategori,jenis` (+ `deskripsi` opsional). Kategori: MW/MPP/MPI/MPK/MBKM (huruf besar/kecil bebas); jenis: Teori/Praktikum/Workshop atau `theoretical/practicum/workshop`. Alasan dilewati: kode kosong, nama kosong, SKS bukan angka 0–99, kategori/jenis tidak dikenal, kode ganda di file, kode sudah terdaftar, teks terlalu panjang (`too_long`, D-67: kode > 20, nama > 255, deskripsi > 1000 karakter). Endpoint `POST /courses/import`. Dosen pengampu ditugaskan di halaman Pengampu Mata Kuliah (dulu Penugasan Dosen, D-66) (D-53). Sejak D-54 impor dosen wajib berisi kolom `departemen` (kode atau nama, mis. DTIK) dan impor mahasiswa kolom `prodi` (jenjang + nama, mis. S.Tr. Teknik Informatika; huruf besar/kecil dan spasi ganda diabaikan); alasan dilewati tambahan: departemen/prodi kosong atau tidak ditemukan.

**Impor kelas (ADM-9, D-53).** Sama seperti di atas dengan kolom `kode_mk,nip` (wajib) dan `tahun,semester,hari,jam_mulai,jam_selesai,ruang` (opsional). Semester: Ganjil/Genap/Antara Ganjil/Antara Genap atau `odd/even/odd_short/even_short`; tahun boleh `2026` atau `2026/2027`; jam `08:00` atau `8.00`; tahun dan semester kosong = periode sekarang. Alasan dilewati: kode mata kuliah kosong/tidak ditemukan, NIP kosong/tidak ditemukan, dosen nonaktif, hanya salah satu dari tahun/semester diisi, tahun bukan 2000–2100, semester/hari tidak dikenal, jam tidak valid, jam selesai tidak setelah jam mulai, nama ruang > 50 karakter (`too_long`, D-67). Endpoint `POST /classes/import`; setiap baris valid dibuat seperti tambah kelas (huruf kelas berikutnya sesuai urutan baris); bila dosen belum ditugaskan ke mata kuliah itu, penugasan dibuat otomatis (pratinjau menandainya "Penugasan baru").

**Impor program studi (ADM-9, D-65).** Tombol **Impor** di panel Program studi; kolom `departemen,jenjang,nama` (semua wajib). Departemen diisi kode atau nama (tanpa membedakan huruf besar/kecil); jenjang `D3`, `S.Tr.`/`S.Tr`/`D4`/`Sarjana Terapan`, atau `LJ`/`Lanjut Jenjang`; spasi ganda di nama dirapikan. Alasan dilewati: departemen kosong/tidak ditemukan, jenjang tidak dikenal, nama kosong atau > 255 karakter, program studi ganda di file atau sudah terdaftar (jenjang + nama, tanpa membedakan huruf besar/kecil). Endpoint `POST /study-programs/import` (1–200 baris; balasan `{created, skipped}`). Departemen tidak diimpor; jumlahnya sedikit dan ditambah lewat form.

## 3. Admin mengelola mata kuliah dan kelas (ADM-3..6)

```mermaid
flowchart TD
    A[Admin] --> B[Buat mata kuliah: kode, nama]
    B --> C["Pengampu Mata Kuliah: INSERT user_courses (dosen aktif, belum ditugaskan)"]
    C --> D["Buat kelas (form atau impor): mata kuliah, dosen yang ditugaskan, academic_year, term"]
    D --> P{"Dosen ditugaskan ke mata kuliah?"}
    P -->|"belum (form)"| Q["Ditolak 400"]
    P -->|"belum (impor)"| C2["INSERT user_courses otomatis"] --> R
    P -->|sudah| R["class_index = indeks terkecil yang belum dipakai untuk (user_course, academic_year, term)"]
    R --> E{"Unik (user_course_id, academic_year, term, class_index)?"}
    E -->|"tidak (permintaan bersamaan)"| F[409]
    E -->|ya| G["Kelas dibuat: Kelas A, B, …"]
    G --> H["Tambah peserta: pilih mahasiswa atau tempel daftar NRP"]
    C --> X["Lepas penugasan: DELETE user_courses, cascade classes dan class_students; materi dan soal dosen tetap ada"]
    H --> I{"Per NRP: mahasiswa ada? sudah di kelas?"}
    I -->|tidak ada| N["Dilaporkan: NRP tidak ditemukan"]
    I -->|sudah terdaftar| O["Dilaporkan: sudah terdaftar"]
    I -->|valid| J[Peserta terdaftar]
    B --> K{"Hapus mata kuliah"}
    K -->|"ada materi atau soal"| L["Ditolak 409 (FK RESTRICT)"]
    K -->|kosong| M["DELETE, cascade user_courses, classes, class_students"]
```

**Periode akademik dan status kelas (D-42).** Urutan periode: Ganjil → Antara Ganjil → Genap → Antara Genap. Tanggal mulai bawaan tahun akademik Y: 1 Agu Y, 1 Jan Y+1, 1 Feb Y+1, 1 Jul Y+1; admin dapat menggantinya per periode (`academic_period_starts`), asalkan tetap setelah tanggal mulai periode sebelumnya dan sebelum periode berikutnya. Periode sekarang = periode dengan tanggal mulai terakhir yang ≤ hari ini (WIB), jadi periode berganti sendiri tanpa tindakan admin. Status kelas dihitung saat respons dibuat: sama = Aktif, lebih awal = Selesai, lebih akhir = Mendatang. Ringkasan admin dan `active_class_count` di `GET /me/courses` menghitung kelas pada periode sekarang.

## 4. Dosen mengelola materi dan upload (MAT-1..5)

```mermaid
sequenceDiagram
    participant U as Dosen
    participant A as API
    participant S as Storage
    participant D as DB
    U->>A: POST /courses/{id}/materials (file, judul)
    A->>A: Cek role dan akses mata kuliah
    A->>A: Validasi ekstensi (pdf docx pptx txt) dan ukuran
    alt tidak valid
        A-->>U: 422
    else valid
        A->>D: INSERT materials status=pending
        A->>S: Simpan original.ext
        A-->>U: 202 id materi
        A->>A: add_task proses materi (Alur 5)
    end
    U->>A: GET /courses/{id}/materials
    A-->>U: Daftar + status
    U->>A: DELETE /materials/{id}
    A->>D: 409 bila ada generasi berjalan dari topik materi ini
    A->>D: UPDATE questions SET material_title_snapshot = judul materi
    A->>D: DELETE materials (cascade segmen dan chunk; questions.material_id → NULL)
    A->>S: Hapus folder materi
```

Berkas `.ppt` dan `.doc` (format lama) ditolak dengan 422 dan pesan "Format .ppt/.doc belum didukung. Simpan ulang sebagai .pptx/.docx (File → Save As) lalu unggah kembali." Frontend menampilkan pesan yang sama sebelum mengunggah.

Urutan hapus: baris DB dahulu, folder file sesudahnya; sisa file yatim dapat dibersihkan manual (DATABASE_DESIGN §10.1).

## 5. Pemrosesan materi dan ekstraksi (PROC-1..4)

```mermaid
flowchart TD
    S([Task latar dimulai]) --> A["status=extracting"]
    A --> B[Baca file dan ekstrak elemen]
    B --> C{Ada teks?}
    C -->|tidak| X["failed: dokumen tidak berisi teks"]
    C -->|ya| D[Simpan elements.json]
    D --> P["Non-PDF: konversi ke preview.pdf (LibreOffice); gagal hanya dicatat di log, D-36"]
    P --> E["status=segmenting → Alur 6"]
    E --> F["status=chunking → Alur 7"]
    F --> H["status=ready (+ warning bila deskripsi gambar gagal, D-34)"]
    B -.->|exception| X
    E -.->|exception| X
    F -.->|exception| X
    X --> Y["materials.status=failed, error_message terisi"]
    Y --> Z["Dosen klik Proses ulang: segmen lama dihapus, status=pending"]
    Z --> S
```

Frontend melakukan polling `GET /materials/{id}` hingga status `ready` atau `failed`.

Implementasi (M5): topik, segmen, dan chunk disimpan sekaligus dalam satu transaksi pada akhir tahap `chunking` (setelah deskripsi gambar, yang menggeser indeks elemen). Pesan `failed` untuk dosen: dokumen tidak terbaca/tidak berisi teks (ekstraksi); materi tidak berisi apa pun setelah sampul, latihan, referensi, dan penutup dibuang; segmentasi gagal karena layanan AI tidak merespons atau hasilnya tidak valid; pada mode manual, tidak ada nama dari daftar yang ditemukan di materi. Rincian teknis hanya di log server.

## 6. Segmentasi topik (TOP-1..2)

Saat unggah, dosen memilih **Otomatis** atau **Manual** (D-30). Pada mode manual, dosen hanya mengisi daftar nama topik. Server memvalidasinya saat unggah (minimal satu nama, tidak kosong, tidak kembar; 422 bila salah) dan menyimpannya di `materials.manual_topics`.

```mermaid
flowchart TD
    A0[elements.json] --> M{"Mode materi manual?"}
    M -->|ya| N["mode manual: LLM memeriksa setiap nama (found + kutipan bukti, D-37) lalu memetakan nama yang dibahas ke rentang elemen; nama tanpa bukti dilewati dan dicatat di warning"]
    N --> G
    M -->|tidak| B{"Penomoran judul konsisten? (≥3 judul, ≥60% cocok)"}
    B -->|ya| C["mode numbering: batas topik dari penomoran"]
    B -->|tidak| D{Ada daftar topik / outline di awal?}
    D -->|ya| E["mode overview: LLM memetakan topik ke rentang elemen"]
    D -->|tidak| F["mode full_llm: LLM menentukan topik dan rentang"]
    C --> G[Validasi rentang: berurutan, tidak tumpang tindih]
    E --> G
    F --> G
    G -->|tidak valid| H{Sudah diulang sekali?}
    H -->|belum| E2[Ulang panggilan LLM]
    H -->|sudah| X[failed]
    G -->|valid| I["Cocokkan nama dengan topics milik dosen di mata kuliah ini (case-insensitive), buat bila belum ada"]
    I --> J["INSERT material_segments per rentang, catat segmentation_mode"]
```

Dosen kemudian dapat mengoreksi: ubah nama topik, gabung dua topik (nama hasil: tujuan, asal, atau baru; topik asal tercatat di topik gabungan), pisahkan kembali topik yang pernah digabung (TOP-3, D-39, D-40), atau hapus topik satu per satu, terpilih, atau semua yang tanpa materi (TOP-4). Topik tidak dapat ditambah manual; topik hanya lahir dari materi. Ganti nama, gabung, dan pisahkan hanya mengubah baris `topics` (nama atau `merged_into_topic_id`), sehingga chunk tidak dibuat ulang. Hapus topik ikut menghapus bagian materi bertopik itu beserta chunk-nya (D-38); bagian itu tidak lagi dipakai generasi soal sampai dosen memakai Atur ulang topik.

Untuk mengubah **batas** topik, dosen memakai **Atur ulang topik** di halaman materi (D-30, PROC-6): form Manual terisi nama topik materi itu (urut posisi segmen) → dosen mengubah daftar → konfirmasi → alur proses ulang (Alur 5): segmen dan chunk materi itu dihapus, `segmentation_mode='manual'`, `manual_topics` diganti, status `pending`, lalu segmentasi dan chunking dijalankan ulang untuk seluruh materi. Atur ulang (dan proses ulang materi `ready`) ditolak 409 hanya selama ada generasi `pending`/`processing` yang memakai topik dari materi itu. Soal di bank soal tetap ada; soal pada topik yang tidak lagi punya segmen diberi tanda (D-31). Topik yang menjadi kosong tidak dihapus otomatis.

## 7. Chunking

```mermaid
flowchart TD
    A0["Deskripsi gambar (fig-v4) disisipkan ke halaman terkait"] --> A
    A[Segmen] --> B["Gabungkan elemen text menjadi chunk ±350 token, tanpa melintasi segmen"]
    B --> C["INSERT material_chunks (chunk_index, content, page_number, token_count)"]
    C --> H[status=ready]
```

Chunk bersifat permanen; tidak dibuat ulang saat generasi. Chunk tidak di-embed (D-33).

## 8. Generasi soal (GEN-1..3)

```mermaid
sequenceDiagram
    participant U as Dosen
    participant A as API
    participant T as Task latar
    participant L as LLM
    participant D as DB
    U->>A: POST /courses/{id}/generations (materi, topik?, tipe, kesulitan, jumlah, Bloom?)
    A->>A: Validasi (jumlah 1-10, materi milik dosen pada mata kuliah, topik milik materi itu, ada chunk)
    A->>D: INSERT question_generations status=pending, params
    A-->>U: 202 id
    A->>T: add_task jalankan generasi
    T->>D: status=processing
    T->>T: Retrieval (Alur 9)
    T->>D: Simpan context (chunk terpilih)
    loop per batch 5 soal (k = 5 chunk)
        T->>L: Prompt + konteks
        L-->>T: JSON soal
        T->>T: Parse dan validasi per tipe
        T->>D: INSERT generated_questions (pending), context, raw_output; COMMIT
    end
    T->>D: status=completed (atau failed + error_message)
    loop polling
        U->>A: GET /generations/{id}
        A-->>U: status
    end
```

Jika tidak ada chunk pada topik terpilih, permintaan ditolak 422 sebelum membuat generasi. Kandidat yang gagal validasi dibuang; jumlah kurang dari diminta tetap `completed` dengan catatan (jumlah dibuat, alasan pembuangan, catatan model). Kandidat disimpan per batch, sehingga layar review menampilkannya bertahap selama status `processing`. Bila panggilan LLM tetap gagal setelah retry, batch berikutnya tidak dijalankan: generasi `completed` dengan catatan bila sudah ada kandidat, selain itu `failed`. Generasi `pending`/`processing` saat server restart menjadi `failed` (D-43). Agar soal bervariasi, setiap batch menyertakan daftar soal yang sudah ada (batch sebelumnya, bank soal, dan kandidat generasi lain pada topik yang sama) di prompt, dan kandidat yang mirip ≥ 85 % dengan salah satunya dibuang (D-44). Kandidat yang lolos tetapi melanggar pemeriksaan tambahan (SYSTEM_ARCHITECTURE §9.2) disimpan dengan peringatan untuk layar review.

Riwayat generasi dapat dihapus dari tabel riwayat atau layar review setelah modal konfirmasi (D-45): `DELETE /generations/{id}` menghapus generasi beserta kandidatnya; generasi yang masih berjalan ditolak 409; soal yang sudah diterima tetap ada di bank soal.

## 9. Retrieval RAG

```mermaid
flowchart TD
    A["Input: material_id, topic_ids opsional, question_count (D-57)"] --> B["k = 5 chunk per batch 5 soal (D-32)"]
    B --> D["Chunk dari segmen materi terpilih (topik efektif terpilih bila ada) ORDER BY dipakai batch ini, random LIMIT k"]
    D --> I["Konteks: daftar chunk bernomor"]
    I --> J["Simpan ke question_generations.context"]
```

## 10. Review hasil generasi (GEN-4)

```mermaid
flowchart TD
    A[Dosen buka hasil generasi] --> B[Daftar kandidat pending]
    B --> C{Aksi per kandidat}
    C -->|Edit| D["PUT: ubah teks, opsi, kunci, pembahasan, rubrik"]
    D --> E{Validasi tipe}
    E -->|gagal| F[422]
    E -->|lolos| B
    C -->|Tolak| G["review_status=rejected"]
    C -->|Terima| H[Alur 11]
    C -->|"Terima semua"| H
    C -->|"Tolak semua"| G
```

Kandidat hanya dapat berubah status dari `pending` (selain itu 409); kandidat `accepted` tidak dapat diedit dari layar ini (edit lewat bank soal). Edit divalidasi dengan aturan bank soal (M6) dan menandai `is_edited` bila isinya berubah; form edit memuat jawaban alternatif (isian singkat) dan kata kunci + sinonim (esai) yang dibuat LLM (`gen-C-v5`, D-55), dan keduanya ikut disalin saat diterima. Peringatan (SYSTEM_ARCHITECTURE §9.2) dihitung ulang setiap kali hasil generasi dibuka. **Terima semua** dan **Tolak semua** memproses semua kandidat `pending` dalam satu transaksi (D-44).

## 11. Simpan ke bank soal (GEN-5, BANK-1..4)

```mermaid
sequenceDiagram
    participant U as Dosen
    participant A as API
    participant D as DB
    U->>A: POST /generated-questions/{id}/accept
    A->>A: Cek akses mata kuliah, kepemilikan, dan status pending
    A->>D: BEGIN
    A->>D: INSERT questions (course_id, topic_id, material_id chunk sumber, source=ai, created_by_user_id)
    A->>D: INSERT question_options (hanya multiple_choice, dari generated_questions.options)
    A->>D: UPDATE generated_questions review_status=accepted, question_id
    A->>D: UPDATE material_chunks used_count+1, last_used_at=now() (chunk sumber soal, D-43)
    A->>D: COMMIT
    A-->>U: 200 soal
```

Soal bank juga dapat dibuat manual (`POST /courses/{id}/questions`, `source=manual`), diedit (`PUT /questions/{id}`, isi lengkap; opsi diganti), difilter (topik/materi/tipe/kesulitan/sumber/kata kunci, dengan paginasi), dan dihapus satu per satu atau massal (`POST /courses/{id}/questions/bulk-delete`, semua atau tidak sama sekali). Filter topik memakai topik efektif, sehingga soal pada topik yang sudah digabung ikut tampil di topik gabungan dan kembali ke topik asal setelah Pisahkan (D-40). Saat mengedit, memilih topik/materi baru mengosongkan salinan namanya (D-31). Hapus soal tidak menghapus kandidat asal (`generated_questions.question_id` → SET NULL).

**Hapus massal di frontend (D-63, D-64).** Semua daftar CRUD memiliki tombol **Pilih** yang memunculkan kotak centang; Batal atau hapus yang selesai mengakhiri mode pilih. Materi, topik, dan soal memakai endpoint massal masing-masing (semua atau tidak sama sekali). Entitas lain (pengguna, departemen, program studi, mata kuliah, penugasan, kelas, peserta kelas, riwayat generasi, paket soal, ujian) dihapus satu per satu lewat endpoint `DELETE` yang sudah ada, berurutan; tiap item tetap melewati pemeriksaan akses dan aturan 409 di backend, item yang gagal dilaporkan dengan pesannya, dan item yang sudah terhapus tidak dikembalikan. Penghapusan data penting dan penghapusan ≥ 5 item meminta pengguna mengetik HAPUS.

## 12. Ringkasan status

| Objek | Status | Terminal |
|---|---|---|
| `classes` (dihitung, D-42) | upcoming, active, completed | — |
| `materials` | pending, extracting, segmenting, chunking, ready, failed | ready, failed |
| `question_generations` | pending, processing, completed, failed | completed, failed |
| `generated_questions` (`review_status`) | pending, accepted, rejected | accepted, rejected |

## 13. Tahap Ujian (D-46)

§13.1 **[ada, M8]**; §13.2–§13.4 **[ada, M9–M10]**. Tabel: DATABASE_DESIGN §13. Naskah dan penilaian: SYSTEM_ARCHITECTURE §9.4.

### 13.1 Menyusun paket soal, membuat ujian, dan mengunduh naskah (SET, EXM, PRN; M8, D-47)

1. **Paket soal.** Dosen membuat paket di menu **Paket Soal** mata kuliah (judul, deskripsi opsional; tanpa tanggal, kelas, atau periode) dan diarahkan ke detail paket.
2. Di detail paket, dosen menyusun soal dengan salah satu atau gabungan cara berikut. Perubahan dibuat di daftar lokal (tanda "belum disimpan", tombol Simpan/Batalkan; berpindah halaman meminta konfirmasi), lalu disimpan sekaligus:
   - **Manual:** memilih soal dari bank soal (pencarian, filter topik/tipe/kesulitan) dan mengisi bobot.
   - **Otomatis:** mengisi baris distribusi (topik atau semua, tipe, kesulitan atau semua, jumlah, bobot per soal). Sistem menampilkan jumlah tersedia per baris; baris yang kekurangan ditandai. Sistem memilih soal secara acak tanpa duplikat antarbaris dan mendahulukan soal yang belum ada di paket soal lain; hasilnya usulan (dengan tanda soal yang sudah ada di paket lain) yang dapat diacak ulang; **Pakai usulan** mengganti daftar lokal, lalu dapat diubah manual. Distribusi terakhir disimpan di paket dan menjadi isian awal berikutnya.
   - **Urutan:** manual (naik/turun), acak, per tipe soal (PG → B/S → isian singkat → esai), per topik, atau per kesulitan (mudah → sulit), acak di dalam kelompok.
   Paket merujuk soal bank: edit soal di bank langsung terlihat di paket; soal yang dihapus dari bank keluar dari paket.
3. **Ujian.** Dari paket yang sudah tersimpan dan berisi soal, dosen menekan **Pakai untuk ujian** (atau **Buat ujian** di menu Ujian lalu memilih paket) dan mengisi jenis, judul (default judul paket), kelas peserta (wajib; kotak centang kelas Aktif dosen pada mata kuliah itu, dengan jadwal dan jumlah mahasiswa; kelas Mendatang dan Selesai tidak ditawarkan; periode ujian mengikuti kelas terpilih), sifat, jadwal (tanggal + jam mulai–selesai WIB, boleh kosong), durasi (harus muat di rentang jam), catatan. Soal, bobot, dan urutan paket **disalin** ke ujian (`exam_questions`); perubahan bank atau paket setelahnya tidak mengubah ujian sampai dosen menekan **Ambil ulang dari paket soal** (konfirmasi). Satu paket dapat dipakai untuk banyak ujian; menghapus paket tidak menghapus ujian.
4. Detail ujian menampilkan panel **Peserta**: mahasiswa di kelas peserta (NRP, nama, kelas). Kelas diubah lewat **Ubah informasi**; hanya kelas Aktif yang dapat ditambahkan (D-48). Status pengerjaan dan nilai per peserta ditambah di M9.
5. Status ujian diturunkan dari status terbit dan jadwal (D-49): Draf (belum diterbitkan), lalu untuk ujian terbit Terjadwal, **Berlangsung**, Selesai. Status tampil di daftar dan detail ujian, di panel Ujian pada detail kelas dosen, dan di dashboard dosen (ujian berlangsung dan terjadwal lintas mata kuliah).
5. **Unduh naskah** (detail ujian): pilih Naskah soal atau Kunci jawaban, lihat pratinjau PDF, lalu unduh PDF atau DOCX. Server membuat DOCX lalu PDF saat diminta.

| Bagian naskah | Sumber |
|---|---|
| Logo, nama kampus, alamat | Tetap di kode (A-18); logo dicetak hanya bila berkas `server/app/exams/assets/logo.png` tersedia |
| Program studi, departemen | Program studi (label, mis. S.Tr. Teknik Informatika) dan departemen dari mahasiswa peserta kelas-kelas ujian, digabung tanpa duplikat dan urut label bila lebih dari satu; baris tidak dicetak bila peserta tidak punya prodi (D-54) |
| Judul kop | Jenis: `uts` → Ujian Tengah Semester, `uas` → Ujian Akhir Semester, `quiz` → Kuis, `other` → judul ujian; lalu "‹label periode›" (untuk Kuis/Lainnya didahului kata "Semester") memakai label periode aplikasi (`odd` → Ganjil, `even` → Genap, `odd_short`/`even_short` → Antara Ganjil/Genap) dan "Tahun Akademik ‹tahun›/‹tahun+1›" |
| Mata Kuliah, Dosen, Kelas | Mata kuliah, nama dosen pemilik ujian, nama kelas peserta ujian |
| Sifat, Durasi, Hari/tanggal | `nature`, `duration_minutes` + jam `starts_at`–`ends_at`, tanggal `starts_at` |
| "Awali dengan membaca doa / Semoga diberikan kemudahan", Catatan | Teks tetap + `instructions` |
| Soal | Nomor, teks, bobot persen (bobot ÷ total × 100), opsi A, B, C… untuk PG, pilihan Benar/Salah untuk BS |
| Penutup | "Kerjakan dengan jujur / Semoga sukses" |

### 13.2 Mengerjakan ujian online (ATT; M9, D-50, D-51)

Dosen menekan **Terbitkan** di detail ujian (jadwal wajib dan belum berakhir). Mahasiswa menemukan ujian di dashboard, menu **Ujian**, atau detail kelas di **Kelas Saya**, membuka detail ujian, lalu menekan **Mulai ujian** (konfirmasi aturan: waktu berjalan, layar penuh, pencatatan, satu kali).

```mermaid
sequenceDiagram
    participant M as Mahasiswa
    participant F as Frontend
    participant A as API
    participant D as PostgreSQL
    M->>F: buka Ujian / detail kelas
    F->>A: GET /student/exams[?class_id=]
    A->>D: ujian published untuk kelas mahasiswa
    A-->>F: daftar + status (akan datang, berlangsung, selesai)
    M->>F: Mulai (konfirmasi: hanya sekali)
    F->>A: POST /student/exams/{id}/start
    A->>D: cek peserta, jendela, belum pernah mulai; INSERT exam_attempts (deadline_at) + exam_answers kosong
    A-->>F: soal tanpa kunci + deadline_at + server_time
    M->>F: Masuk layar penuh (gestur)
    loop setiap jawaban berubah
        F->>A: PUT /student/attempts/{id}/answers/{qid}
        A->>D: cek now ≤ deadline_at; UPDATE exam_answers
    end
    M->>F: Kumpulkan
    F->>A: POST /student/attempts/{id}/submit
    A->>D: submitted_at; nilai PG/BS/isian singkat
    A-->>F: 200
    A->>A: M10: BackgroundTasks penilaian esai (kata kunci + LLM)
```

- Sisa waktu di layar hanya tampilan (dikoreksi selisih jam server); batas ditegakkan server. Jawaban setelah `deadline_at` → 409. Saat sisa waktu habis, frontend mengirim jawaban tertunda lalu `submit`; server tetap memfinalisasi bila permintaan itu gagal.
- Jawaban PG/BS dikirim langsung; isian singkat dan esai dikirim 0,8 detik setelah berhenti mengetik, dan semua jawaban tertunda dikirim sebelum dikumpulkan.
- Penjagaan (D-50) untuk ujian **Tertutup**; ujian **Terbuka** (D-52) tanpa layar penuh dan tanpa penutup soal, tetapi meninggalkan halaman dan PrintScreen tetap dicatat. Ujian Tertutup: soal hanya tampil dalam layar penuh dengan jendela aktif; keluar layar penuh, pindah tab, jendela kehilangan fokus, atau PrintScreen menyembunyikan soal dan memanggil `POST /student/attempts/{id}/violations`. Layar penuh diminta langsung saat menekan Mulai/Lanjutkan ujian. Salin/tempel/klik kanan diblokir. Membuka ulang halaman ruang ujian (`GET /student/exams/{id}/attempt`) melanjutkan pengerjaan yang sama.
- Pengerjaan yang lewat batas tetapi belum dikumpulkan difinalisasi (`submitted_at = deadline_at`, lalu dinilai) ketika dibaca mahasiswa atau dosen, dan saat startup. Tidak ada timer latar.
- Ujian tanpa esai: hasil langsung terlihat setelah pengerjaan dikumpulkan. Halaman hasil tidak memuat kunci; bila dosen mengaktifkan "Kunci dan pembahasan" (`exams.show_answer_key`), halaman hasil yang sama berubah menjadi kunci dan pembahasan setelah jadwal ujian berakhir (D-52). Ujian berisi esai: sebelum semua jawaban esainya ditinjau dosen, mahasiswa hanya melihat status "Menunggu nilai"; hasil muncul otomatis begitu semuanya ditinjau (D-55); mahasiswa yang tidak mulai sampai ujian berakhir melihat "Tidak dikerjakan".

### 13.3 Penilaian dan terbit nilai otomatis (GRD; M9–M10)

1. Saat dikumpulkan (atau difinalisasi karena lewat batas): PG/BS dan isian singkat dinilai langsung (`auto_graded`). Isian singkat dinormalisasi (huruf besar/kecil diabaikan) lalu dicocokkan dengan kunci (`exact`) atau alternatif (`alternative`) → penuh; bila tidak sama tetapi salah ketiknya masih dalam toleransi (1 per 4 huruf, maks. 3; jawaban ≤ 4 huruf dan yang memuat angka harus persis; susunan kata berbeda dihitung 1 kesalahan; koma/titik desimal dan spasi angka–satuan disamakan, D-58) → `approximate` dengan potongan 25 % per salah ketik; selain itu 0 (D-55, D-56). Esai menjadi `needs_review` dan dijadwalkan ke task latar penilaian AI.
2. M10 (D-55): task latar menilai esai satu per satu: skor kata kunci (termasuk sinonim, toleran salah ketik) dan skor LLM 0–5 + alasan, disimpan sebagai **usulan** (`ai_score`, `keyword_score`, `ai_reason`); status tetap `needs_review`. Jawaban kosong → usulan 0 tanpa LLM; jawaban tanpa satu pun kata kunci tetap dinilai LLM (D-56). Kegagalan LLM → `failed` + pesan; dosen menekan **Nilai ulang dengan AI** atau menilai manual. Server restart di tengah penilaian → `failed` saat startup.
3. Dosen membuka panel **Peserta dan nilai** di detail ujian (status pengerjaan, jumlah keluar layar, nilai, jumlah perlu ditinjau; diperbarui tiap 15 detik selama ujian berlangsung), menekan **Tinjau** pada satu mahasiswa, menyaring "Hanya perlu ditinjau", lalu mengisi nilai dan umpan balik per jawaban **esai** (`reviewed`, `method=manual`); PG/BS/isian singkat langsung bernilai dari kunci dan tidak perlu ditinjau (D-52). M10: kartu esai menampilkan usulan AI (poin, skor LLM, skor kata kunci + kata kunci yang ditemukan, alasan) dan form nilai terisi usulan itu; **Terima semua usulan AI** menyimpan semua usulan sekaligus (`method=ai`). Selama ada esai yang sedang dinilai AI, halaman memuat ulang tiap 4 detik. Setelah pengerjaan dikumpulkan, nilai yang sudah tersimpan (semua tipe) ditampilkan tanpa input dan dapat diubah lewat tombol **Ubah**; umpan balik hanya untuk esai.
4. **Nilai terbit otomatis** (D-55, menggantikan tombol Terbitkan nilai M9): nilai seorang mahasiswa terlihat begitu pengerjaannya tidak memiliki jawaban `ungraded`, `needs_review`, atau `failed`, sehingga ujian tanpa esai langsung terlihat setelah dikumpulkan. Kunci dan pembahasan tetap hanya setelah jadwal berakhir bila diaktifkan (D-52). Mengubah nilai setelahnya tetap boleh dan langsung terlihat.
5. **Unduh rekap (CSV)** di panel Peserta dan nilai: NRP, nama, kelas, status pengerjaan, keluar layar, skor, nilai 0–100 (kosong bila masih ada yang perlu ditinjau), jumlah perlu ditinjau.

### 13.4 Status Tahap Ujian

| Objek | Status | Terminal |
|---|---|---|
| `exams` | draft, published | — |
| `exam_attempts` (dihitung dari `submitted_at`) | mengerjakan, dikumpulkan | dikumpulkan |
| `exam_answers` | ungraded, auto_graded, needs_review, failed, reviewed | auto_graded, reviewed (`failed` → `needs_review` lewat Nilai ulang dengan AI, atau → `reviewed` lewat nilai manual) |
