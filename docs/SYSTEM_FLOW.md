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

**Impor dosen/mahasiswa (ADM-9).** Admin memilih file `.csv` (pemisah `,`/`;`/tab, baris pertama header `nama,email,nip` untuk dosen atau `nama,email,nrp` untuk mahasiswa; alias `name`, `nim`, dll.) atau `.json` (array objek atau objek berisi satu array, mis. `{"lecturers": [...]}`), maks. 2 MB dan 2.000 baris. File diurai di browser lalu ditampilkan pratinjau per baris dengan status "Siap" atau alasan: nama kosong, email tidak valid, NIP/NRP kosong, duplikat dalam file, email sudah terdaftar, NIP/NRP sudah terdaftar. Hanya baris "Siap" yang dikirim ke `POST /users/import` per batch 100 baris berurutan. Server memeriksa ulang alasan yang sama (sumber kebenaran), membuat akun yang valid (password awal = NIP/NRP, `must_change_password=true`) dan melaporkan baris yang dilewati beserta nomor barisnya; satu baris gagal tidak membatalkan baris lain. Hasil akhir: jumlah akun dibuat dan daftar baris dilewati.

**Impor mata kuliah (ADM-9).** Sama seperti di atas dengan kolom `kode,nama,sks,kategori,jenis` (+ `deskripsi` opsional). Kategori: MW/MPP/MPI/MPK/MBKM (huruf besar/kecil bebas); jenis: Teori/Praktikum/Workshop atau `theoretical/practicum/workshop`. Alasan dilewati: kode kosong, nama kosong, SKS bukan angka 0–99, kategori/jenis tidak dikenal, kode ganda di file, kode sudah terdaftar. Endpoint `POST /courses/import`. Dosen pengampu ditambahkan setelahnya (modal "Dosen pengampu" atau otomatis saat membuat kelas).

## 3. Admin mengelola mata kuliah dan kelas (ADM-3..6)

```mermaid
flowchart TD
    A[Admin] --> B[Buat mata kuliah: kode, nama]
    B --> C["Tugaskan dosen (opsional): INSERT user_courses"]
    B --> D["Buat kelas: pilih mata kuliah, dosen (semua dosen aktif), academic_year, term"]
    D --> P{"Dosen sudah mengampu mata kuliah?"}
    P -->|belum| Q["INSERT user_courses otomatis"]
    P -->|sudah| R
    Q --> R["class_index = indeks terkecil yang belum dipakai untuk (user_course, academic_year, term)"]
    R --> E{"Unik (user_course_id, academic_year, term, class_index)?"}
    E -->|"tidak (permintaan bersamaan)"| F[409]
    E -->|ya| G["Kelas dibuat: Kelas A, B, …"]
    G --> H["Tambah peserta: pilih mahasiswa atau tempel daftar NRP"]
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
    U->>A: POST /courses/{id}/generations (satu topik, tipe, kesulitan, jumlah, Bloom?)
    A->>A: Validasi (jumlah 1-10, topik milik dosen pada mata kuliah, ada chunk)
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
    A["Input: topic_id, question_count (D-45)"] --> B["k = 5 chunk per batch 5 soal (D-32)"]
    B --> D["Chunk dari segmen topik efektif terpilih ORDER BY used_count, last_used_at NULLS FIRST, random LIMIT k"]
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

Kandidat hanya dapat berubah status dari `pending` (selain itu 409); kandidat `accepted` tidak dapat diedit dari layar ini (edit lewat bank soal). Edit divalidasi dengan aturan bank soal (M6) dan menandai `is_edited` bila isinya berubah. Peringatan (SYSTEM_ARCHITECTURE §9.2) dihitung ulang setiap kali hasil generasi dibuka. **Terima semua** dan **Tolak semua** memproses semua kandidat `pending` dalam satu transaksi (D-44).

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

## 12. Ringkasan status

| Objek | Status | Terminal |
|---|---|---|
| `classes` (dihitung, D-42) | upcoming, active, completed | — |
| `materials` | pending, extracting, segmenting, chunking, ready, failed | ready, failed |
| `question_generations` | pending, processing, completed, failed | completed, failed |
| `generated_questions` (`review_status`) | pending, accepted, rejected | accepted, rejected |
