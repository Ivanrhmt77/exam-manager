# ExamManager — UI Design

> Acuan desain antarmuka. Visual (§2, §6–§9, §11) berasal dari prototype Figma dan **dipertahankan**; scope, role, navigasi, teknologi, dan aturan pengembangan diselaraskan dengan arsitektur final ([`FEATURE_SCOPE.md`](FEATURE_SCOPE.md), [`SYSTEM_ARCHITECTURE.md`](SYSTEM_ARCHITECTURE.md)). Versi lama (deskripsi prototype mock-only) ada di `docs/archive/UI_DESIGN.v1.md`.
>
> **Istilah:** *prototype* = proyek Figma Make (Vite + React Router, data mock) yang menjadi sumber desain; *target* = frontend produk di `client/`. Bila implementasi di repo berbeda dari dokumen ini, laporkan; jangan diam-diam memilih.

## 1. Ringkasan produk dan target UI

**ExamManager** adalah aplikasi web pembuatan soal ujian berbantuan LLM/RAG untuk tiga peran: **Admin**, **Dosen**, **Mahasiswa**. Prototype Figma menggambarkan produk yang lebih luas (ujian online, penilaian, statistik). **Target UI adalah subset MVP**: hanya halaman yang mendukung fitur Core/Pendukung di FEATURE_SCOPE. Halaman prototype di luar scope **tidak diportasi** (lihat §5.6) dan tidak ditampilkan di navigasi.

| Peran | UI MVP |
|---|---|
| Admin | Dashboard, Dosen, Mahasiswa, Program Studi, Mata Kuliah, Pengampu Mata Kuliah (dulu Penugasan Dosen, D-66), Kelas (+peserta, impor), Profil |
| Dosen | Dashboard, Mata Kuliah Saya, Kelas Saya, per mata kuliah: Ringkasan, Materi, Topik, Generasi Soal, Bank Soal; Profil |
| Mahasiswa | Dashboard sederhana, Profil (ujian online ditunda) |

Nama produk di seluruh UI: **ExamManager** (tidak ada lagi "EXAMGENERATOR").

## 2. Tujuan dan Karakter Pengalaman

Desain ExamManager harus terasa:

- Akademik, profesional, tenang, dan tepercaya.
- Padat informasi tetapi tetap mudah dipindai.
- Berorientasi pada workflow, bukan dekorasi.
- Konsisten untuk tiga peran meskipun kebutuhan tiap peran berbeda.
- Jelas dalam membedakan aksi, informasi, status, peringatan, dan error.
- Mendukung dosen sebagai pengambil keputusan akhir; AI hanya bertindak sebagai bantuan.

Bahasa antarmuka utama adalah **Bahasa Indonesia**. Istilah domain yang sudah umum, seperti _Dashboard_, _Overview_, atau _Essay/Esai_, dapat muncul sesuai implementasi saat ini, tetapi penamaan baru sebaiknya konsisten.


## 3. Teknologi dan arsitektur frontend

Target (D-02, D-19):

- **Vite + React 19 + TypeScript + React Router** (bukan Next.js; migrasi di M1).
- **Tailwind CSS 4**, token warna/tipografi dari `globals.css` repo (`client/`) yang sudah selaras dengan Figma.
- Komponen primitif **shadcn/base-ui** yang sudah ada di repo (`button`, `input`, `checkbox`, `label`, …) ditambah komponen yang diportasi dari prototype (Badge, Modal, Table, Tabs, dll.) sesuai kebutuhan halaman.
- `lucide-react` untuk ikon; `axios` untuk API; utilitas `cn()` dari `clsx` + `tailwind-merge`.
- **Recharts** hanya bila fitur statistik/dashboard grafik dikerjakan (ditunda).
- Tidak memakai server component, API route Next.js, atau state manager global.

Struktur folder target: `SYSTEM_ARCHITECTURE.md` §2.1. Pemetaan file prototype ke target: §15.

## 4. Sumber data dan state

Prototype memakai data mock lokal. Target memakai **API backend** (`/api/v1`); mock hanya boleh dipakai sementara selama endpoint belum ada pada milestone terkait, dan harus dihapus saat endpoint tersedia.

| Domain | Sumber target | Milestone |
|---|---|---|
| Sesi / profil | `POST /auth/login`, `GET /auth/me`, `POST /auth/change-password` | M1 |
| Dosen, mahasiswa, mata kuliah, kelas, peserta | endpoint admin, `/me/courses`, `/me/classes` | M2 |
| Materi + status pemrosesan | `/courses/{id}/materials`, `/materials/{id}` (polling) | M4 |
| Topik, segmen | `/courses/{id}/topics`, `/segments/{id}` | M5 |
| Bank soal | `/courses/{id}/questions` | M6 |
| Generasi dan review | `/courses/{id}/generations`, `/generated-questions/{id}` | M7 |

Pola state: state lokal per halaman + hook per fitur; sesi pada `AuthProvider`; proses panjang dengan polling (SYSTEM_ARCHITECTURE §2.3). Data akademik "semester" mengikuti `classes.academic_year` / `term`.

## 5. Struktur navigasi dan informasi

Struktur navigasi prototype dipertahankan agar desain Figma tetap rujukan, tetapi rute memakai bahasa Inggris (D-23); label menu dan isi halaman tetap berbahasa Indonesia. Kolom **MVP** menunjukkan apakah dipakai.

### 5.1 Rute mandiri

| Route | Fungsi | MVP |
|---|---|---|
| `/login` | Login email + password (tanpa pilihan peran/akun contoh) | ✔ |
| `/change-password` | Wajib bila `must_change_password` | ✔ |
| `*` | Halaman tidak ditemukan | ✔ |
| `/screens`, `/design-system` | Dokumentasi/peta layar prototype | ✘ tidak diportasi (§12) |
| `/student/exams/:id/take`, `/finish` | Ruang ujian | ✘ ditunda |

### 5.2 Navigasi Dosen (shell di root)

| Grup | Item | Route | MVP |
|---|---|---|---|
| Utama | Beranda (+ panel Ujian mendatang, D-49) | `/` | ✔ |
| | Mata Kuliah Saya | `/courses` | ✔ |
| | Kelas Saya / Detail Kelas (+ panel Ujian kelas, D-49) | `/classes`, `/classes/:id` | ✔ |
| Hasil Ujian | Penilaian | `/grading` | ✘ ditunda |
| | Statistik Nilai | `/statistics` | ✘ ditunda |
| Akun | Profil | `/profile` | ✔ |
| | Pengaturan | `/settings` | ✘ ditunda |

Grup "Hasil Ujian" **disembunyikan** pada MVP.

### 5.3 Detail Mata Kuliah (`/courses/:id`)

Sidebar berubah menjadi konteks satu mata kuliah: tautan **Semua mata kuliah** (kembali), lalu grup tanpa judul (Ringkasan), **Bahan ajar** (Materi, Topik), **Soal** (Generasi Soal, Bank Soal, Paket Soal), dan Ujian (D-63). Tanpa kartu konteks mata kuliah; kode, nama, dan pengampu hanya ditampilkan di Ringkasan (D-64).

| Label | Route relatif | MVP |
|---|---|---|
| Ringkasan | (index) `/courses/:id` | ✔ (D-42) |
| Materi | `materials` | ✔ |
| Topik | `topics` | ✔ |
| Generasi Soal | `generations` (riwayat + form), `generations/:generationId` (review) | ✔ |
| Bank Soal | `bank` | ✔ |
| Paket Soal | `question-sets` (daftar), `question-sets/:setId` (editor daftar soal, susun manual/otomatis, urutan, Pakai untuk ujian) | ✔ M8 (D-47) |
| Ujian (pelaksanaan + penilaian) | `exams` (daftar), `exams/:examId` (satu halaman: info, peserta, salinan soal, ambil ulang dari paket) ✔ M8; panel Peserta dan nilai + `exams/:examId/attempts/:attemptId` (tinjau jawaban) ✔ M9; usulan nilai esai AI, nilai terbit otomatis, rekap CSV ✔ M10 (D-55) | D-46, D-47; menu prototype Penyusunan Ujian, Paket Ujian, dan Penilaian diganti menu Paket Soal + Ujian |
| Unduh naskah | tombol Unduh naskah di detail ujian → modal pilih versi (naskah/kunci) + pratinjau PDF + Unduh PDF/DOCX | ✔ M8 (D-46) |
| Statistik Nilai | `stats` | ✘ ditunda |

### 5.4 Navigasi Mahasiswa (`/student`)

| Item | Route | MVP |
|---|---|---|
| Beranda | `/student` | ✔ (statistik, ujian berlangsung dan mendatang, nilai terbaru; M9, D-64) |
| Kelas Saya, Detail Kelas | `/student/classes`, `/student/classes/:id` | ✔ M9 (D-51) |
| Ujian, Detail Ujian, Hasil | `/student/exams`, `/student/exams/:examId`, `/student/exams/:examId/result` | ✔ M9 |
| Ruang ujian (tanpa sidebar/topbar) | `/student/exams/:examId/attempt` | ✔ M9 (D-50) |
| Profil | `/student/profile` | ✔ |

### 5.5 Navigasi Admin (`/admin`)

Beranda `/admin`; grup **Pengguna**: Dosen `/admin/lecturers`, Mahasiswa `/admin/students`; grup **Akademik**: Program Studi `/admin/study-programs`, Mata Kuliah `/admin/courses`, Pengampu Mata Kuliah `/admin/assignments`, Kelas `/admin/classes` (+ detail `/admin/classes/:id`), Kalender Akademik `/admin/academic-calendar` (D-42); grup **Akun**: Profil `/admin/profile` — **semuanya MVP** (pengelompokan D-63).

### 5.6 Pemetaan prototype → scope

| Elemen prototype | Keputusan | Alasan |
|---|---|---|
| Penilaian (global & per mata kuliah) | Panel Peserta dan nilai di detail ujian (M9); tanpa halaman penilaian global | D-46, D-51 |
| Statistik Nilai | Sembunyikan, tidak diportasi | Ditunda (D-5) |
| Penyusunan Ujian, Paket Ujian | Menu **Paket Soal** dan **Ujian** per mata kuliah (M8, ada) | D-46, D-47 |
| Halaman Ujian/Hasil mahasiswa, ruang ujian | Rencana: diportasi di M9 | D-46 |
| Pengaturan, notifikasi, pencarian global (topbar) | Sembunyikan kontrol | Ditunda |
| Aktivitas terbaru di dashboard | Tidak ditampilkan | Ditunda (butuh sumber data baru) |
| Kartu dashboard "Paket Ujian" | Ganti "Total Materi" (atau "Total Soal") | Data tersedia di MVP |
| Tombol "Generate Ulang" per soal | Tidak ada | Ditunda (D-6); alternatif: tolak lalu generate baru |
| Form generasi multi-tipe/multi-kesulitan | **Satu tipe + satu tingkat kesulitan** per permintaan | Sesuai skema `question_generations` |
| Pengelolaan topik | Ubah nama, tambah, hapus, gabung, pindah segmen | TOP-2 |
| `/design-system`, `/screens` | Tidak diportasi | Dokumentasi prototype; token/komponen terdokumentasi di dokumen ini |
| Pemetaan warna tipe soal | Satu pemetaan resmi: §7.3 | Hilangkan inkonsistensi prototype |

## 6. Shell dan Pola Layout

### 6.1 Shell aplikasi

Satu `RoleShell` (`client/src/shared/RoleShell.tsx`) dipakai ketiga role; menu per role di `shared/navigation.ts` (§5).

- Latar `bg-canvas`; sidebar, topbar, panel, dan tabel `bg-surface` dengan garis `border-line`.
- Sidebar tampil mulai `lg`; di bawahnya menjadi drawer `w-72` (tombol menu di topbar, tutup dengan Esc/klik latar, animasi `animate-drawer-in` + latar `animate-fade-in`).
- Item menu aktif: latar `primary-50`, teks tebal, dan bilah kiri biru; grup menu berjudul `type-overline`.
- Topbar: chip periode berjalan (D-42) dan tautan profil. Identitas pengguna dan tombol **Logout** (merah, D-66) di bawah sidebar; Logout meminta konfirmasi "Logout dari akun?" (D-64).
- Login dan `/change-password` berdiri sendiri tanpa shell. Login (D-67) berlatar foto gedung PENS yang di-blur dan ditutup gradasi biru gelap; isi halaman berada di tengah layar (lebar maks. 1024 px): di layar lebar kolom kiri berisi judul "Soal ujian dari materi kuliah." dan tiga poin fitur berwarna putih, kolom kanan kartu form putih (lebar 400 px, bayangan tebal) dengan logo ExamManager di bagian atas kartu agar tetap jelas; di layar kecil hanya kartu; © 2026 ExamManager di bagian bawah layar; area di belakang teks kiri digelapkan lagi dan teks memakai bayangan tipis agar tetap terbaca di atas foto; teks berlaku umum untuk semua peran. Halaman ganti password tetap berlatar polos.
- **Batas panjang input (D-67):** setiap input teks memakai `maxLength` dari `lib/limits.ts` (nama 100, NIP/NRP 30, email 254, password 128, kode 20, nama/judul 255, ruang 50, deskripsi 1000, petunjuk 2000, teks soal 5000, pilihan 1000, jawaban model/rubrik/pembahasan 3000); textarea soal menampilkan penghitung `n/batas` setelah 80 % batas.
- Setelah token kedaluwarsa, login menampilkan "Sesi Anda berakhir. Silakan masuk kembali." dan mengembalikan pengguna ke halaman terakhir.

### 6.2 Pola halaman (D-63)

Setiap halaman dibungkus `Page` (`shared/Layout.tsx`: lebar `max-w-7xl`, atau `narrow` = `max-w-3xl` untuk profil/form; padding responsif; jarak antarbagian 24 px; animasi masuk `animate-page-in`). Urutan isi:

1. `PageHeader`: **breadcrumb** (halaman detail; menggantikan tautan "Kembali"), judul `type-page-title`, baris **meta** (badge status + keterangan singkat), deskripsi satu kalimat bila perlu, dan aksi di kanan.
2. Kartu statistik (opsional, dapat diklik bila ada halaman tujuannya).
3. Konten dalam `Section` (panel berjudul `type-section-title` dengan deskripsi dan aksi di kepalanya) atau `Panel` tabel.
4. State loading/empty/error di dalam panel yang sama.

Tata letak stabil (D-64): header beserta tombolnya, bilah atas daftar, dan kerangka panel tetap ditampilkan saat loading, kosong, galat, maupun mode pilih; hanya isi panel yang berganti. Nilai yang belum dimuat ditampilkan "–" dan daftar memakai baris skeleton setinggi baris aslinya. Bilah yang muncul karena aksi pengguna (mis. "belum disimpan") melayang di atas konten, tidak mendorongnya.

Hierarki aksi di header: satu tombol primer (aksi utama halaman), maksimal dua tombol outline, sisanya di menu **Lainnya** (`ActionMenu`). Aksi hapus selalu di menu, dipisah garis, berwarna merah.

### 6.3 Tabel

- Container `Panel` (`rounded-xl`, `border-line`); header kolom `type-label-sm` di latar `surface-muted`; baris bergaris `line-subtle` dengan hover halus.
- **Tanpa gulir horizontal (D-66):** tabel selebar panel; teks panjang turun ke baris berikutnya, kecuali kolom yang ditandai `truncate` (dipotong dengan "…"). Teks yang terpotong (`truncate`/`line-clamp`) menampilkan tooltip berisi teks lengkap saat di-hover (`lib/truncateTitles.ts`, berlaku di seluruh aplikasi). Di bawah 768 px setiap baris tampil sebagai kartu: label kolom di atas nilainya (diisi otomatis dari judul kolom oleh `Table`), kolom pertama tanpa label, kotak centang di kanan atas. Pengecualian (D-67): tabel di modal impor (`Table scroll`) tidak menjadi kartu dan boleh bergulir horizontal; setiap baris tetap satu baris, nilai panjang dipotong "…" dengan tooltip; tanpa gulir vertikal: pratinjau dan daftar baris dilewati berpaginasi 5 baris agar modal tidak meluap.
- **Paginasi di semua tabel (D-66):** 10 baris per halaman (`usePaged` + `Pagination`, "Menampilkan x–y dari n"); bank soal tetap memakai paginasi server 20 per halaman.
- Kolom pertama berisi nama/judul utama (`type-label`, tautan ke detail) dan baris kedua `type-caption` untuk keterangan; kolom lain sesedikit mungkin.
- **Pilih massal (D-63, D-64):** bilah atas daftar (`PanelToolbar`) selalu ada dan memuat tombol outline **Pilih** di kanan (`SelectionControls`; nonaktif bila tidak ada item yang dapat dipilih). Dalam mode pilih, kolom kotak centang muncul (`SelectAllCell`/`SelectCell`, kotak header mendukung status sebagian) dan tombol berganti di tempat menjadi "n dipilih", tombol merah **Hapus** (nonaktif selama belum ada pilihan), dan **Batal**; tombol lain di bilah yang sama disembunyikan selama mode pilih. Baris terpilih berlatar `primary-50`; item yang tidak boleh dihapus (sedang diproses, ujian sudah dikerjakan) tidak dapat dipilih.
- **Aksi baris:** `RowActions` = tombol ghost **Ubah** (bila ada) + menu ⋯ berisi aksi lain; aksi hapus di bagian bawah menu, merah.

### 6.4 Form

- Label `type-label text-fg` di atas input (tinggi 44 px); wajib bertanda `*` merah; hint `type-caption` dan error (ikon + teks merah) di bawah field.
- Form panjang dibagi `FormSection` (judul `type-item-title` + deskripsi singkat, garis pemisah antarbagian), misalnya ganti kata sandi: **Kata sandi saat ini** → **Kata sandi baru**; soal: Pengaturan → Soal → Jawaban → Pembahasan → Asal soal; ujian: Soal → Informasi ujian → Kelas peserta → Jadwal → Setelah ujian.
- Isian kata sandi memiliki tombol tampilkan/sembunyikan.
- Modal dipakai untuk create/edit sederhana agar pengguna tetap dalam konteks daftar; header dan footer modal tetap terlihat, isinya menggulir.

## 7. Design Foundations

### 7.1 Font

Font utama: **Inter**, diimpor melalui Google Fonts dengan bobot 300, 400, 500, 600, dan 700.

Fallback: `sans-serif`.

### 7.2 Warna dan token semantik

Palet dasar (`neutral`, `primary`, `success`, `warning`, `danger`, `info`, skala 50–900) ada di `@theme` `client/src/styles/globals.css`. Komponen memakai **token semantik**, bukan angka palet abu-abu (D-63):

| Token (kelas Tailwind) | Nilai | Penggunaan |
|---|---|---|
| `text-fg` | neutral-900 | Judul, isi utama, angka |
| `text-fg-secondary` | neutral-700 | Isi pendamping, label opsi |
| `text-fg-muted` | neutral-500 | Deskripsi, metadata, header kolom |
| `text-fg-subtle` | neutral-400 | Placeholder, "–", ikon nonkritis |
| `bg-canvas` | neutral-50 | Latar aplikasi |
| `bg-surface` | putih | Panel, tabel, modal, sidebar |
| `bg-surface-muted` | neutral-50 | Header tabel, blok sekunder |
| `bg-surface-hover` | neutral-100 | Hover baris/menu, badge netral |
| `border-line` / `line-subtle` / `line-strong` | neutral-200 / 100 / 300 | Garis panel / pemisah baris / input |

Variabel shadcn (`--primary`, `--border`, `--ring`, dst.) dipetakan ke token di atas sehingga primitif `components/ui` ikut konsisten.

Warna status: **primary** (aksi, navigasi aktif, terpilih), **success** (siap, diterima, aktif), **warning** (perlu perhatian, menunggu tindakan), **danger** (gagal, hapus, tidak dapat dibatalkan), **info** (keterangan netral), **violet** (keluaran AI dan tipe esai). Status tidak pernah hanya disampaikan dengan warna; selalu ada label atau ikon. Kontras teks minimal WCAG AA 4.5:1.

### 7.3 Warna tipe soal

Implementasi memiliki sedikit variasi antarhalaman. Maksud semantiknya adalah tiap tipe mudah dibedakan dengan label, bukan warna saja.

Pemetaan dokumentasi design system:

- Pilihan Ganda — biru (`Badge` tone `primary`).
- Esai — ungu (tone `violet`).
- Isian Singkat — hijau (tone `success`).
- Benar/Salah — amber (tone `warning`).

Pemetaan ini resmi sejak M6 (`QUESTION_TYPE_TONES` di `features/questions/questions.ts`); label tipe mengikuti FEATURE_SCOPE ("Isian Singkat", bukan "Jawaban Singkat").

### 7.4 Tipografi semantik

Kelas `type-*` (`@utility` di `globals.css`) mengatur ukuran, ketebalan, dan tinggi baris; warna ditentukan terpisah dengan token §7.2. Nama kelas berdasarkan **peran**, bukan ukuran (D-63, menggantikan `type-headline-*`/`type-title-*`/`type-body-md` dst.).

| Kelas | Ukuran / weight | Peran |
|---|---|---|
| `type-display` | 40 / 700 | Judul login |
| `type-page-title` | 24 / 700 | Judul halaman (satu per halaman) |
| `type-section-title` | 17 / 600 | Judul panel/bagian dan judul modal |
| `type-item-title` | 15 / 600 | Judul kartu, judul bagian form, nomor soal |
| `type-stat` | 28 / 700 | Angka statistik, nilai akhir |
| `type-body-lg` | 16 / 400 | Teks soal |
| `type-body` | 14 / 400 | Isi umum, sel tabel |
| `type-label` | 14 / 500 | Label field, nama item, teks tombol |
| `type-label-sm` | 12 / 500 | Badge, header kolom |
| `type-caption` | 13 / 400 | Deskripsi, hint, metadata |
| `type-overline` | 11 / 600 uppercase | Judul grup menu |
| `type-code` | 12 / mono | Kode, nama kolom impor |

Angka penting memakai `tabular-nums`.

### 7.5 Spacing dan radius

Spacing mengikuti basis 4 px:

- 4–8 px untuk hubungan sangat dekat.
- 8–12 px untuk elemen inline dan nav.
- 16 px untuk gap grid.
- 20 px untuk padding card.
- 24 px untuk padding halaman.
- 32 px untuk ruang dokumentasi atau section besar.

Radius:

- 4 px — tag kecil.
- 8 px — input, button, toolbar.
- 12 px — card, dropdown, panel.
- 16 px — dialog utama bila butuh penekanan.
- Full — badge, avatar, dot.

### 7.6 Gerak (motion)

Token di `globals.css`: `--ease-out-soft`, durasi `fast` 120 ms, `base` 200 ms, `slow` 280 ms. Animasi yang dipakai: `animate-page-in` (halaman masuk: naik 4 px + fade), `animate-rise-in` (toast), `animate-drawer-in` (drawer sidebar), `animate-fade-in` (latar drawer); modal dan menu memakai transisi skala + opasitas 150 ms; tombol, baris, dan tautan memakai transisi warna. Semua animasi dimatikan bila pengguna memilih `prefers-reduced-motion`. Tidak ada animasi dekoratif yang berulang selain indikator proses (spinner, titik berdenyut "Berlangsung").

### 7.7 Shadow

Shadow dipakai secara hemat:

- Card biasa lebih mengandalkan border daripada shadow.
- Shadow dipakai untuk elevasi sementara: dropdown, modal, toast, drawer.
- Hover card interaktif boleh memakai `shadow-sm`.

### 7.8 Ikon

Gunakan **Lucide React**, bukan emoji.

Ukuran umum:

- 13–14 px di dalam teks atau aksi kecil.
- 15–16 px di dalam button.
- 17–20 px di sidebar/header.
- 20–22 px pada kartu statistik atau empty state.

Icon-only button wajib memiliki `aria-label` atau label aksesibel.

## 8. Komponen Reusable

Primitif shadcn/base-ui ada di `client/src/components/ui` (`Button`, `Input`, `Label`, `Checkbox`). Komponen ExamManager di `client/src/shared`:

| Komponen | Fungsi |
|---|---|
| `Layout.tsx`: `Page`, `Section`, `FormSection`, `DetailList` | Kerangka halaman, panel berjudul, bagian form, daftar label–nilai (2–4 kolom) |
| `PageHeader.tsx` (+ `Breadcrumbs`) | Header halaman §6.2 |
| `Table.tsx`: `Panel`, `PanelToolbar`, `Table`, `Th`, `Td`, `Tr` (`selected`) | Tabel §6.3 |
| `selection.tsx`: `useSelection`, `SelectCheckbox`, `SelectAllCell`, `SelectCell`, `SelectionControls`, `BulkDeleteDialog`, `deleteEach` | Mode pilih dan hapus massal (§6.3, §9.5) |
| `AttentionList` | Daftar **Perlu tindakan** di Beranda dan Ringkasan (ikon bernada, judul, keterangan, tautan; skeleton dan state kosong) |
| `RowActions.tsx`: `RowActions`, `ActionMenu` | Aksi baris dan menu **Lainnya** |
| `ConfirmDialog.tsx` (+ `DangerNotice`, `PhraseInput`) | Konfirmasi dua tingkat (§9.5) |
| `FormField`, `SelectField`, `ComboboxField`, `TextArea` (`features/questions/QuestionFields.tsx`) | Isian form §6.4 |
| `Modal` (`ModalBody`, `ModalFooter`) | Dialog |
| `Badge`, `Alert`, `StatCard`, `DataState` (`LoadingRows`, `EmptyState`, `ErrorState`), `Toast`, `Pagination`, `MathText`, `PdfPreview`, `ScrollTopButton` | Umpan balik dan tampilan |
| `ImportModal` | Impor CSV/JSON: kolom wajib/opsional sebagai chip kode, pratinjau, progres, ringkasan |

Jangan membuat ulang komponen yang sudah ada; tambahkan varian hanya bila dipakai.

## 9. Pola Interaksi dan Feedback

### 9.1 Aksi

- Satu aksi utama yang jelas per section.
- Primary button untuk aksi terpenting.
- Outline/secondary untuk aksi pendamping.
- Ghost/link untuk aksi berprioritas rendah.
- Danger hanya untuk tindakan destruktif.
- Tindakan destruktif atau finalisasi penting memakai confirmation modal (§9.5).
- Label tombol berupa kata kerja + objek ("Hapus materi", "Simpan daftar soal"), bukan "OK"/"Ya".

### 9.2 Status

Status tampil sebagai badge/pill dengan label eksplisit. Contoh:

- Aktif
- Draft
- Selesai
- Menunggu Penilaian
- Dinilai Otomatis
- Selesai Dinilai
- Lulus
- Belum Lulus

Status proses aktif dapat memakai dot/animasi ringan, tetapi hindari animasi dekoratif berlebihan.

### 9.3 State layar

Halaman data harus mempertimbangkan:

- Default/loaded.
- Loading dengan skeleton.
- Empty state dengan ikon, judul, penjelasan, dan opsional aksi.
- Error dengan pesan dan retry.
- Disabled.
- Success feedback melalui toast/alert.

Empty state berisi ikon, judul, satu kalimat petunjuk, dan (bila ada) tombol aksi utama; tombol aksi utama di header boleh disembunyikan selama empty state agar tidak dobel.

### 9.4 Overlay

- Modal untuk create/edit/confirm yang tidak membutuhkan halaman penuh. Tinggi modal dibatasi tinggi layar (dikurangi margin); header dan footer tetap terlihat, isi (`ModalBody`) yang menggulir.
- Drawer untuk detail atau form samping.
- Dropdown/menu untuk aksi ringkas.
- Overlay ditutup melalui tombol close dan, jika aman, click backdrop/Escape.

### 9.5 Penghapusan dan pilih massal (D-63)

**Dua tingkat konfirmasi** (`ConfirmDialog`):

1. **Biasa**: judul berbentuk pertanyaan ("Hapus soal?"), nama item, daftar dampak, tombol merah berlabel aksi.
2. **Data penting**: daftar dampak ditampilkan dalam kotak merah "Tindakan ini tidak dapat dibatalkan" (`DangerNotice`) dan pengguna wajib mengetik **HAPUS** sebelum tombol aktif. Dipakai untuk menghapus mata kuliah, kelas, pengguna, materi, penugasan yang masih memiliki kelas, topik yang masih dipakai materi, dan setiap penghapusan massal ≥ 5 item.

**Hapus massal tersedia di semua daftar CRUD**: Dosen, Mahasiswa, Departemen, Program Studi, Mata Kuliah, Pengampu Mata Kuliah, Kelas, peserta kelas (Keluarkan dari kelas), Materi, Topik, Bank Soal, riwayat Generasi Soal, Paket Soal, dan Ujian. `BulkDeleteDialog` menampilkan maksimal 5 nama + "dan n lainnya", progres "Menghapus x dari n…", lalu daftar item yang gagal beserta alasannya bila ada. Materi, topik, dan soal memakai endpoint massal yang sudah ada; entitas lain menghapus satu per satu lewat endpoint `DELETE` tunggal (`deleteEach`) sehingga aturan backend (409, akses) tetap berlaku per item.

### 9.6 Bahasa antarmuka

Bahasa Indonesia baku yang umum dipakai; kalimat pendek; penjelasan hanya bila mencegah kesalahan. Bahasa formal dan umum. Istilah Inggris yang lebih lazim di kampus dipakai apa adanya, bentuk berimbuhan memakai tanda hubung (D-66): Dashboard, Login/Logout, Password, Upload (di-upload), Download (di-download), Import (di-import), Edit, Review (di-review), Preview. Selain itu bahasa Indonesia: potongan teks (bukan chunk), Pengampu Mata Kuliah (bukan penugasan dosen), "Contoh: …" untuk placeholder, "admin" dengan huruf kecil di tengah kalimat. Status pemrosesan materi: Menunggu, Membaca isi, Membagi topik, Memotong teks, Siap, Gagal.

## 10. Alur inti per peran (MVP)

> Bagian ini mencatat isi dan alur tiap halaman per milestone. Sejak D-63, tata letaknya mengikuti §6–§9: mode pilih memakai tombol **Pilih** di bilah atas daftar dan `SelectionControls` (D-64); ikon Ubah/Hapus per baris diganti `RowActions`; tombol Hapus di header detail pindah ke menu **Lainnya**; tautan "Kembali" diganti breadcrumb; istilah mengikuti glosarium §9.6 (mis. "chunk" → "potongan teks", "Belum direview" → "Belum ditinjau", "Dashboard" → "Beranda").

**Beranda dan Ringkasan (D-64).** Admin `/admin`: kartu Dosen, Mahasiswa, Mata kuliah, Kelas aktif (dari n kelas), semuanya bertaut; **Perlu perhatian** (mata kuliah tanpa dosen, kelas aktif tanpa peserta, mahasiswa tanpa kelas aktif, pengguna belum mengganti kata sandi, akun nonaktif); kolom samping **Periode akademik** (periode sekarang, mulai, periode berikutnya; tautan Kalender) dan **Struktur akademik** (jumlah departemen dan program studi). Dosen `/`: kartu Mata kuliah, Kelas aktif (+ mahasiswa), Soal di bank soal (soal AI · paket soal), Ujian berlangsung (terjadwal · draf); **Perlu tindakan** (ujian dengan esai yang perlu dinilai, hasil generasi dengan soal belum ditinjau, materi gagal diproses, materi diproses, generasi berjalan; masing-masing bertaut) dan **Mata kuliah Anda** (dengan jumlah kelas aktif); panel Ujian mendatang. Ringkasan mata kuliah: meta kode, SKS, pengampu; enam kartu (Kelas aktif, Materi siap, Topik, Soal di bank soal, Paket soal, Ujian) bertaut ke menu masing-masing; **Perlu tindakan** untuk mata kuliah itu; **Komposisi bank soal** (bilah per tipe dan per tingkat kesulitan dengan persen); tabel **Kelas Anda**. Mahasiswa `/student`: kartu Ujian dapat dikerjakan, Ujian mendatang, Rata-rata nilai (dari n ujian bernilai), Kelas aktif; tabel ujian berlangsung dan mendatang; **Nilai terbaru** (5 ujian terakhir yang bernilai, bertaut ke hasil).

### 10.1 Dosen: materi hingga bank soal

1. Membuka mata kuliah → **Materi**: unggah file (PDF, DOCX, PPTX, TXT; batas ukuran) dan memilih segmentasi **Otomatis** atau **Manual** (D-30). Manual: dosen mengisi daftar nama topik (tombol tambah/hapus baris), dengan pesan galat bila nama kosong atau kembar. Lalu melihat status pemrosesan bertahap (menunggu → ekstraksi → segmentasi → chunking → siap / gagal + tombol Proses ulang). Materi `siap` yang memiliki peringatan (mis. deskripsi gambar gagal, D-34) diberi badge peringatan dan pesan dengan saran Proses ulang.
2. **Topik**: memeriksa topik hasil segmentasi otomatis dan mengoreksinya (ubah nama, tambah, hapus, gabung, pindah segmen). Untuk mengubah batas topik, tombol **Atur ulang topik** di detail materi membuka form daftar nama topik yang sudah terisi; setelah modal konfirmasi (dampak: segmentasi dan chunking ulang, topik kosong tidak terhapus), materi diproses ulang. Selama ada generasi berjalan dari topik materi itu, aksi ini (dan hapus materi) ditolak dengan pesan alasannya (D-43). Modal konfirmasi menyebut jumlah soal di bank soal yang tetap ada dan akan diberi tanda.
3. **Generasi Soal**: memilih satu materi, lalu topik dalam materi itu dengan kotak centang (opsional, kosong = semua topik), satu tipe, satu tingkat kesulitan, jumlah (1–10), level Bloom opsional (tanpa instruksi bebas, D-44, D-57); riwayat dan layar review menampilkan materi dan topik; rumus `^`/`_` tampil sebagai pangkat/indeks (`shared/MathText.tsx`) di semua tampilan soal; mengirim permintaan; melihat status.
4. **Review**: tiap kandidat dapat diedit, ditolak, atau diterima; "Terima semua" dan "Tolak semua" tersedia. AI ditampilkan sebagai bantuan; dosen pengambil keputusan akhir.
5. **Bank Soal**: melihat/menyaring (topik, tipe, kesulitan, sumber, kata kunci), menambah soal manual, mengubah, menghapus. Soal yang materi/topiknya sudah dihapus tetap menampilkan namanya dengan badge "materi dihapus"/"topik dihapus", dan topik tanpa segmen diberi badge "tidak ada di materi" (D-31); materi dan topik soal dapat diganti di form edit soal.

Lanjutan Tahap Ujian (D-46); butir 6–8 **[ada, M8]**, butir 9 **[ada, M9]**, butir 10 **[ada, M10]**:

6. **Paket Soal**: daftar paket (judul + deskripsi, jumlah soal, total bobot, berapa kali dipakai ujian, diperbarui, hapus dengan konfirmasi); modal **Buat paket soal** / **Ubah** (judul, deskripsi). Detail paket: panel **Daftar soal** bernomor dengan badge tipe, kesulitan, "baru", topik, isian bobot per soal, persen, total bobot, tombol naik/turun/keluarkan; tombol **Tambah dari bank soal** (modal dengan pencarian, filter topik/tipe/kesulitan, paginasi, kotak centang, soal yang sudah ada di paket nonaktif, bobot awal), **Susun otomatis** (modal baris distribusi: topik/tipe/kesulitan/jumlah/bobot per soal, "Tersedia: n" yang memerah bila kurang, Tambah baris, total soal dan bobot; **Susun** menampilkan usulan dengan badge "ada di paket lain", **Acak ulang**, **Ubah distribusi**, **Pakai usulan**), pilihan **Urutkan…** (Acak, Per tipe soal, Per topik, Per tingkat kesulitan). Perubahan ditandai bilah "belum disimpan" dengan **Simpan**/**Batalkan**; berpindah halaman meminta konfirmasi. Tombol **Pakai untuk ujian** (nonaktif bila paket kosong atau belum disimpan) membuka form ujian.
7. **Ujian**: daftar ujian (judul, badge status dari jadwal [Draf abu-abu, Terjadwal biru, Berlangsung hijau dengan titik berdenyut, Selesai ungu; Berlangsung hanya untuk ujian terbit; D-49], jenis, periode, jadwal, paket soal asal, jumlah soal, total bobot, kelas, hapus dengan konfirmasi); modal **Buat ujian** (pilih paket soal bila tidak dari halaman paket) / **Ubah informasi** (jenis UTS/UAS/Kuis/Lainnya, judul, sifat, tanggal + jam mulai–selesai WIB, durasi, catatan, **Kelas peserta** wajib: kotak centang kelas Aktif dosen pada mata kuliah itu (ditambah kelas yang sudah tertaut saat diubah, dikelompokkan per periode) dengan jadwal, jumlah mahasiswa, badge status; empty state "Tidak ada kelas aktif"; tanpa isian Periode karena periode mengikuti kelas; kelas periode lain dinonaktifkan selama ada pilihan; D-48). Detail ujian satu halaman: panel info (nama kelas peserta); Status di panel info; panel **Peserta** (tabel NRP, Nama, Kelas; empty state "Belum ada kelas peserta" / "Kelas peserta belum memiliki mahasiswa"); panel **Soal ujian** (salinan read-only dengan bobot dan persen, badge "soal asal dihapus", tautan paket asal) dan tombol **Ambil ulang dari paket soal** (konfirmasi).
8. **Unduh naskah** (detail ujian): modal pilih versi (Naskah soal / Kunci jawaban) dengan pratinjau PDF, tombol **Unduh PDF** dan **Unduh DOCX**. Admin mengisi Program studi dan Departemen di form mata kuliah (dan kolom opsional `prodi`, `departemen` di impor). Form soal isian singkat di Bank Soal dan form **Ubah** kandidat generasi memiliki isian **Jawaban alternatif** (satu per baris; petunjuk menyebut toleransi salah ketik); form soal esai memiliki isian **Kata kunci** (satu kata kunci per baris, sinonim dipisahkan koma, mis. "primary key, kunci primer, PK"). Detail soal dan layar review generasi menampilkan keduanya (kata kunci sebagai daftar "kata kunci (sinonim, …)"; esai tanpa kata kunci: "Tidak diisi (AI menilai tanpa kata kunci)").
9. **Terbit dan Peserta dan nilai** (M9, D-51): header detail ujian berisi **Terbitkan** / **Batalkan terbit** (konfirmasi); status terbit menyatu dengan badge status ujian (Draf sampai diterbitkan; D-49); setelah ada pengerjaan tombol Ubah informasi, Ambil ulang, Batalkan terbit, dan Hapus nonaktif dengan keterangan, plus Alert info "Ujian sudah dikerjakan n mahasiswa". Panel **Peserta dan nilai**: ringkasan (jumlah, dikumpulkan, mengerjakan, rata-rata/terendah/tertinggi dari pengerjaan yang sudah dinilai penuh), tombol muat ulang, pembaruan otomatis tiap 15 detik selama ujian berlangsung; tabel NRP, Nama, Kelas, Pengerjaan (badge Belum mulai/Mengerjakan/Dikumpulkan), Keluar layar (ikon peringatan bila > 0), Nilai 0–100 (abu-abu + badge "n perlu ditinjau" bila belum lengkap), tautan **Tinjau**. (Tombol **Terbitkan nilai** M9 dihapus di M10, D-55.) Halaman **Tinjau** `/courses/:courseId/exams/:examId/attempts/:attemptId`: nama, NRP, waktu mulai/kumpul, nilai, skor, jumlah keluar layar, kotak centang "Hanya perlu ditinjau"; kartu per soal (`AnswerCard`: badge tipe dan status, skor, teks soal, opsi dengan tanda Dipilih dan Kunci, jawaban, kunci/jawaban model, alternatif, rubrik, pembahasan, umpan balik) ; form Nilai + Umpan balik + **Simpan nilai** langsung terbuka hanya pada esai yang belum dinilai; kartu yang sudah bernilai (semua tipe) menampilkan nilai di kanan atas dan umpan balik di bawah pembahasan, dengan tombol **Ubah** di samping nilai yang membuka form (Nilai saja untuk non-esai, + Umpan balik untuk esai) beserta **Batal** (D-52). Kotak centang **Tampilkan kunci jawaban dan pembahasan** (`AnswerKeyOption`, D-52) ada di form Buat/Ubah ujian dan di pop-up konfirmasi Terbitkan; info detail ujian hanya menampilkan "Kunci dan pembahasan: Ditampilkan setelah jadwal berakhir / Tidak ditampilkan". M10 menambah usulan dan alasan AI (butir 10).
10. **Penilaian esai AI dan terbit otomatis** (M10, D-55): panel **Peserta dan nilai** tidak lagi punya tombol Terbitkan nilai; di bawah toolbar ada keterangan "n jawaban esai perlu ditinjau. Esai dinilai AI terlebih dahulu sebagai usulan; nilai mahasiswa terbit otomatis setelah semua jawabannya ditinjau" (atau "Nilai mahasiswa terbit otomatis setelah jawaban dikumpulkan" untuk ujian tanpa esai) dan tombol outline **Unduh rekap (CSV)** (ikon `Download`) di samping muat ulang. Halaman **Tinjau**: status jawaban bertambah badge danger "AI gagal"; filter "Hanya perlu ditinjau" mencakup jawaban gagal; di atas kartu ada tombol outline **Nilai ulang dengan AI (n)** (ikon `RotateCcw`, bila ada yang gagal) dan tombol primer **Terima semua usulan AI (n)** (ikon `Sparkles`, bila ada esai dengan usulan). Kartu esai menampilkan, di atas form nilai: "Sedang dinilai AI…" (spinner; halaman memuat ulang tiap 4 detik), Alert error "Penilaian AI gagal: …", atau kotak violet "Usulan AI: x / bobot · skor AI n/5 · kata kunci k/5 (kata kunci yang ditemukan)" dengan alasan AI di bawahnya; form Nilai terisi usulan. Kartu juga menampilkan blok **Kata kunci**. Jawaban isian singkat yang dinilai dengan toleransi salah ketik menampilkan teks peringatan "Mendekati kunci (n salah ketik), nilai dikurangi n×25%". Mahasiswa melihat "Nilai tampil otomatis setelah semua jawaban esai Anda selesai ditinjau dosen" selama menunggu.

Statistik nilai tetap ditunda.

### 10.2 Mahasiswa

Login (dan ganti password awal), mengelola profil. **[ada, M9, D-50, D-51]** Menu **Kelas Saya** (tabel kelas: nama, mata kuliah, dosen, periode, jadwal, status; detail kelas berisi info kelas dan tabel ujian kelas itu) dan **Ujian** (semua ujian terbit; urut Berlangsung → Akan datang → Selesai). Tabel ujian: judul + jenis + mata kuliah, jadwal, durasi, badge fase (Akan datang, Berlangsung dengan titik berdenyut, Selesai) dan badge pengerjaan (Belum dikerjakan, Sedang dikerjakan, Menunggu nilai, Tidak dikerjakan, Belum dibuka, atau "Nilai 85"). Dashboard menampilkan tabel ujian berlangsung dan akan datang. Detail ujian: panel aksi (**Mulai ujian** dengan modal konfirmasi berisi aturan waktu, layar penuh, pencatatan, satu kali; **Lanjutkan ujian**; nilai akhir + status kunci jawaban dan pembahasan + **Lihat hasil**; atau keterangan) dan info (jadwal, durasi, sifat, dosen, kelas, jumlah soal, total bobot, catatan). **Ruang ujian** tanpa sidebar: header lengket (judul, mata kuliah, nama, status Tersimpan/Menyimpan/Gagal, sisa waktu yang memerah < 5 menit, **Kumpulkan** dengan konfirmasi jumlah belum dijawab); kartu soal (nomor, tipe, bobot, teks, pilihan berlabel A–J sebagai radio, Benar/Salah, atau textarea) dengan Sebelumnya/Berikutnya; panel nomor soal (terjawab biru, aktif bercincin) dan peringatan jumlah keluar layar. Lapisan penuh gelap menutup soal sebelum masuk layar penuh dan setiap kali keluar layar penuh/pindah jendela ("Kembali ke layar ujian", sisa waktu, tombol layar penuh); layar penuh langsung aktif saat menekan Mulai/Lanjutkan ujian; ujian Terbuka tidak memakai layar penuh dan lapisan penutup, hanya keterangan di panel nomor soal bahwa materi boleh dibuka; pencatatan keluar layar tidak diberitahukan ke mahasiswa ujian Terbuka (D-52); teks tidak dapat dipilih; halaman kosong saat dicetak. **Hasil** (satu halaman, D-52; tombol "Lihat hasil" di detail ujian; judul selalu "Hasil ‹ujian›"): kartu ringkasan berisi nilai akhir + skor total, **status ujian** (badge Akan datang/Berlangsung/Selesai + jadwal), **status pengerjaan** (Dikumpulkan + waktu), dan **kunci jawaban dan pembahasan** (badge Tidak dibagikan / Belum keluar / Sudah keluar + keterangan waktu keluar), lalu kartu per soal (nomor, tipe, teks soal, jawaban mahasiswa) tanpa skor per soal, tanda benar/salah, atau umpan balik. Bila dosen mengaktifkan kunci dan jadwal sudah berakhir, kartu diganti `AnswerCard` (skor per soal, opsi benar, kunci/jawaban model, alternatif, pembahasan, umpan balik esai).

### 10.3 Admin

CRUD dosen dan mahasiswa (tambah, ubah, aktif/nonaktif, reset password, hapus; bila hapus dosen ditolak 409 karena masih punya konten, sarankan menonaktifkan); CRUD mata kuliah; menugaskan dosen ke mata kuliah; CRUD kelas; mengelola peserta kelas.

**Implementasi (M2):** semua halaman daftar memakai pola tabel §6.3 dengan pencarian, filter (status; periode untuk kelas), dan pagination 10 baris; tambah/ubah lewat modal; nonaktifkan, reset password, hapus, lepas penugasan, dan keluarkan peserta lewat `ConfirmDialog`; hasil aksi lewat toast. Dosen/Mahasiswa: kolom nama, NIP/NRP, email, status (badge "Belum ganti password" bila `must_change_password`); email tidak dapat diubah. Mata kuliah: hanya data mata kuliah, tanpa kolom atau modal dosen pengampu (D-53) dan tanpa isian program studi/departemen (D-54). **Program Studi** (`/admin/study-programs`, menu setelah Mahasiswa, D-54): panel Departemen (Kode, Nama, jumlah prodi, Ubah/Hapus, tombol Tambah departemen) dan panel Program studi (Jenjang, Program studi, Departemen, jumlah Mahasiswa, Ubah/Hapus; filter departemen; tombol **Impor** [modal impor kolom departemen, jenjang, nama; D-65] dan Tambah program studi); form prodi memilih departemen, jenjang (D3/S.Tr./LJ), dan nama, lalu menampilkan label akhirnya; hapus yang masih dipakai ditolak dengan pesan. Dosen: kolom dan filter Departemen, form pilih departemen (wajib). Mahasiswa: kolom dan filter Program studi, form pilih program studi (wajib). Kelas: tanpa isian program studi; prodi peserta (gabungan bila kelas lintas prodi) ditampilkan di bawah kode mata kuliah, filter Program studi mencari kelas yang punya peserta dari prodi itu, detail kelas memiliki kartu Program studi dan kolom prodi di tabel peserta; tab "Pilih mahasiswa" menampilkan label prodi tiap mahasiswa. **Pengampu Mata Kuliah** (`/admin/assignments`, menu setelah Mata Kuliah, D-53): tabel semua pasangan dosen–mata kuliah (Dosen + NIP, Mata kuliah + kode, jumlah kelas, aksi Lepas) dengan pencarian dosen/NIP/mata kuliah dan filter mata kuliah; tombol "Tugaskan dosen" membuka modal pilih mata kuliah lalu dosen aktif yang belum ditugaskan; Lepas lewat `ConfirmDialog` yang menyebut jumlah kelas yang ikut terhapus. Kelas: dibuat dengan memilih mata kuliah (pilihan dengan pencarian nama/kode) → dosen (pilihan dengan pencarian nama/NIP; hanya dosen aktif yang ditugaskan ke mata kuliah terpilih, D-53) → tahun akademik → semester (+ jadwal opsional). Huruf kelas tidak dipilih: ditentukan otomatis dan ditampilkan sebelum disimpan ("Kelas ini akan menjadi Kelas B"). Mata kuliah, dosen, dan huruf tidak dapat diubah setelah dibuat. Detail kelas: ringkasan (dosen, periode, jadwal, jumlah peserta) dan tabel peserta; tambah peserta lewat tab "Pilih mahasiswa" atau "Tempel daftar NRP", NRP yang tidak ditemukan/sudah terdaftar dilaporkan. Halaman Dosen, Mahasiswa, Mata Kuliah, dan Kelas (D-53: kolom kode_mk, nip, tahun, semester, hari, jam_mulai, jam_selesai, ruang) memiliki tombol "Impor dari file" yang membuka modal impor (tombol "Unduh template CSV" di kiri footer, Batal/Impor di kanan; tabel pratinjau dengan status per baris, 5 baris per halaman [D-67] dengan pagination dan filter "Semua"/"Bermasalah"; progres impor; lalu ringkasan data dibuat dan daftar baris dilewati, juga 5 per halaman). Dosen: Dashboard (jumlah mata kuliah, kelas aktif, mahasiswa), Mata Kuliah Saya (kartu), Kelas Saya dan detail kelas **hanya baca**.

**Implementasi (D-42, sebelum M6):** topbar semua role menampilkan chip **Periode sekarang** (ikon kalender + "2026/2027 Ganjil"; `title` berisi periode berikutnya dan tanggal mulainya; disembunyikan di layar sempit). Halaman admin **Kalender Akademik** (`/admin/academic-calendar`, menu sidebar setelah Kelas, juga pintasan di Dashboard): panel dengan pilihan tahun ajaran (sebelumnya, sekarang, berikutnya); tabel empat semester (Semester dengan titik hijau untuk yang berjalan, Mulai, Selesai terhitung, Status: badge Sedang berjalan (hijau) atau Selesai (abu); semester yang akan datang tanpa badge); baris keterangan di bawah tabel. Tanggal diubah **satu per satu** (semester berstatus Selesai tidak dapat diubah, tanpa ikon pensil, ruang kolom tombolnya tetap; teks dan titiknya abu-abu muda agar beda dari semester yang akan datang): ikon pensil di samping tanggal mulai (lebar tanggal dan kolom tombol tetap, sehingga ikon sejajar di setiap baris) mengubah sel itu menjadi input tanggal selebar teksnya dengan tombol simpan (centang) dan batal (silang), Enter/Escape; tinggi baris dan lebar kolom tidak berubah saat mengedit. Selama mengedit, baris keterangan di bawah tabel berganti menjadi tautan "Kembalikan {semester} ke {tanggal bawaan}", galat urutan, peringatan bila semester sekarang berganti, atau petunjuk Enter/Escape; kolom Selesai baris sebelumnya ikut berubah; pensil baris lain dinonaktifkan dan pilihan tahun dikunci. Tanpa modal. Label semester pendek: Antara Ganjil, Antara Genap. Badge status kelas: Aktif (hijau), Mendatang (biru), Selesai (abu); form kelas tanpa pilihan status, kelas baru terisi periode sekarang. Kartu Mata Kuliah Saya seluruhnya dapat diklik (hover: garis tepi biru + bayangan) dan memiliki footer bergaris atas: kiri **Buka mata kuliah →**, kanan pil "● N kelas aktif" (hijau) atau "Tidak ada kelas aktif" (abu); tujuannya `/courses/:courseId` (halaman **Ringkasan**, menu pertama di sidebar mata kuliah): nama, deskripsi, kode, SKS, kategori, jenis; kartu Kelas aktif, Mahasiswa di kelas aktif, Pengampu; tabel Kelas Saya untuk mata kuliah itu (kelas bertaut ke detail kelas, periode, jadwal/ruang, peserta, status; urut Aktif, Mendatang, Selesai) dengan loading, kosong, dan galat.

**Implementasi (M4):** halaman mata kuliah dosen `/courses/:courseId` (dari tautan "Kelola materi" di kartu Mata Kuliah Saya; sejak D-42 halaman indeksnya Ringkasan) mengganti sidebar menjadi konteks mata kuliah: "Mata Kuliah Saya" (kembali) dan grup Mata Kuliah berisi **Materi**; menu Topik, Generasi Soal, dan Bank Soal ditambahkan pada milestone masing-masing. `/courses/:courseId/materials`: tabel judul, format/ukuran, badge status (Menunggu, Ekstraksi, Siap, Gagal; ikon berputar saat diproses), waktu unggah, hapus (dinonaktifkan saat diproses) dengan `ConfirmDialog`; empty state dengan tombol unggah. Modal unggah: file (validasi format, `.ppt`/`.doc` dengan petunjuk Save As, kosong, batas 20 MB), judul terisi dari nama file, deskripsi, bilah progres unggah; setelah unggah langsung ke detail. `/courses/:courseId/materials/:materialId`: status dengan pesan (gagal + alasan, sedang diproses, berhasil), info file, tombol Unduh (file asli), Ubah (modal judul/deskripsi), Proses ulang, Hapus, dan panel **Pratinjau materi** (D-36): halaman dirender selebar panel (maks. `max-w-3xl`) dengan tombol chevron kiri/kanan, teks "Halaman X dari Y", dan tombol panah keyboard; sebelum `ready` panel menampilkan keterangan bahwa pratinjau muncul setelah diproses, dan bila konversi gagal "Pratinjau tidak tersedia". Daftar dan detail diperbarui otomatis tiap 3 detik selama ada materi yang diproses.

**Implementasi (M5, D-37, D-38, D-39, D-40, D-41):** sidebar konteks mata kuliah bertambah menu **Topik**. UI memakai istilah **Topik**; kata "segmen" hanya pada badge gabungan. Modal unggah (lebar `lg`) memuat bagian "Pembagian topik" berupa dua kartu radio Otomatis/Manual; Manual menampilkan daftar bernomor isian nama topik (tambah baris, hapus baris, galat per baris untuk nama kosong, kembar, atau > 255 karakter). Status bertahap: Menunggu, Ekstraksi, Pembagian topik, Chunking, Siap, Gagal. Daftar materi menampilkan ikon peringatan di samping badge Siap bila `warning` terisi, dan tombol **Pilih** (mode Pilih: kolom kotak centang, materi yang sedang diproses tidak dapat dipilih, bilah Pilih semua, jumlah dipilih, **Hapus terpilih (n)**, Batal; kolom Aksi disembunyikan). Pesan sukses "Materi berhasil diproses menjadi topik." di detail materi hanya tampil sekali setelah pemrosesan yang diamati di halaman itu selesai. Detail materi: info "Pembagian topik" (mode yang dipakai), pesan peringatan (`Alert` varian `warning`), tombol **Atur ulang topik** (modal berisi form yang sama, terisi nama topik materi saat ini; tombol Lanjutkan membuka langkah konfirmasi dampak, lalu Proses ulang), dan panel **Topik**: tiap baris bernomor sesuai urutan isi materi menampilkan nama topik, rentang halaman, jumlah chunk, tautan "Juga di N materi lain" ke halaman Topik bila topik dipakai materi lain, badge "Gabungan N segmen" bila topiknya hasil gabungan, aksi topik (ikon Ubah, Gabungkan, Pisahkan), dan dapat dibuka untuk melihat teks chunk. Halaman `/courses/:courseId/topics` (tanpa tombol Tambah topik; topik hanya dari materi): bilah atas berisi jumlah topik, tombol **Hapus topik tanpa materi (n)** dan **Pilih**; mode Pilih menampilkan kotak centang di setiap kartu dan mengganti bilah dengan Pilih semua, jumlah dipilih, **Hapus terpilih (n)**, dan Batal (aksi per kartu disembunyikan). Kartu topik (nama, badge "Gabungan N segmen" bila hasil gabungan, deskripsi, jumlah materi/chunk, badge "Tidak ada di materi mana pun") dapat dibuka untuk melihat materi yang memuatnya (judul bertaut ke detail materi, rentang halaman, jumlah chunk, tombol Lihat isi untuk teks chunk). Aksi per kartu sama dengan detail materi ditambah Hapus. Modal Gabungkan: pilih topik tujuan lewat kotak pilihan yang dapat dicari (`ComboboxField`) lalu nama hasil (nama topik tujuan, nama topik ini, atau nama baru); topik asal tetap tercatat. Modal Pisahkan (hanya aktif untuk topik gabungan): pilihan radio topik yang pernah digabung (nama + judul materinya) dan nama setelah dipisahkan (terisi nama asal, dapat diubah bila sudah dipakai). Semua penghapusan memakai `ConfirmDialog` yang menyebut jumlah materi terdampak dan bahwa chunk-nya ikut terhapus. Jumlah soal per topik dan tanda soal (D-31) ditambahkan di M6.

**Implementasi (M6):** sidebar konteks mata kuliah bertambah menu **Bank Soal** (`/courses/:courseId/bank`). Bilah atas panel: pencarian teks soal (jeda 300 ms) dan filter Topik, Materi, Tipe, Kesulitan, Sumber, serta tombol Hapus filter; filter dan halaman disimpan di query URL agar tetap saat kembali dari detail. Daftar berisi baris soal: badge tipe (warna §7.3), kesulitan, badge AI untuk soal hasil generasi, teks soal (dua baris), Topik dan Materi dengan badge "topik dihapus"/"materi dihapus"/"tidak ada di materi" (D-31), ikon Ubah dan Hapus; paginasi 20 per halaman. Tombol **Pilih** (seperti Materi) memunculkan kotak centang per soal dan bilah "Pilih semua di halaman ini", jumlah dipilih, **Hapus terpilih (N)**, dan Batal; pilihan tetap saat pindah halaman dan dikosongkan saat filter berubah; hapus massal memakai modal konfirmasi. Empty state membedakan bank kosong (tombol Tambah soal) dan hasil filter kosong (Hapus filter). Modal **Tambah/Ubah soal** (`lg`): Tipe, Tingkat kesulitan, Level Bloom (opsional); Teks soal ("Pernyataan" untuk Benar/Salah); per tipe: daftar pilihan A–J dengan radio jawaban benar, tambah/hapus pilihan (2–10), radio Benar/Salah, kunci isian singkat (≤ 255 karakter), atau jawaban model + rubrik untuk esai; Pembahasan; Topik dan Materi acuan (opsional; bila sumber lama sudah dihapus, tampil keterangan "Sebelumnya: …"). Detail soal `/courses/:courseId/bank/:questionId`: teks soal, pilihan dengan kunci bertanda (ikon + teks "Kunci"), kunci/jawaban model/rubrik, pembahasan, dan panel info (topik, materi, Bloom, sumber, waktu) dengan tombol Ubah dan Hapus. Kartu topik menampilkan jumlah soal; modal hapus topik/materi dan Atur ulang topik menyebut soal yang tetap ada dengan tanda.

**Implementasi (M7):** sidebar konteks mata kuliah bertambah menu **Generasi Soal** (ikon `Sparkles`, `/courses/:courseId/generations`) di atas Bank Soal. Halaman berisi tombol **Buat soal dengan AI** dan tabel riwayat (GEN-6): waktu (tautan ke hasil), topik, tipe · kesulitan, jumlah diminta, badge status (Menunggu, Diproses dengan ikon berputar, Selesai, Gagal), review "N/M diterima" + badge "K menunggu", durasi, tombol ikon hapus (nonaktif selama generasi berjalan; modal konfirmasi menyebut bahwa soal yang sudah diterima tetap di bank soal, D-45); diperbarui tiap 3 detik selama ada generasi berjalan; empty state menjelaskan alurnya. Modal **Buat soal dengan AI** (`lg`): pilihan satu Topik (hanya topik yang punya chunk, dengan jumlah chunk; info bila belum ada), Tipe soal, Tingkat kesulitan, Jumlah soal (1–10, "dibuat per 5 soal"; D-45), Level Bloom opsional ("Mengikuti tingkat kesulitan"); setelah kirim langsung ke layar review. Layar review `/courses/:courseId/generations/:generationId`: judul "Hasil generasi" + badge status, nama topik, tombol **Hapus riwayat** (modal konfirmasi, lalu kembali ke daftar riwayat; D-45), **Tolak semua (N)** dan **Terima semua (N)**, masing-masing dengan modal konfirmasi (Terima semua menyebut jumlah kandidat berperingatan; GEN-7, D-44); panel parameter (tipe, kesulitan, Bloom, jumlah dibuat dari diminta, topik, waktu); Alert info selama berjalan, Alert peringatan/galat untuk catatan generasi; satu kartu per kandidat: "Soal N", badge Belum direview/Diterima/Ditolak, badge Diedit, topik, teks soal, jawaban (pilihan dengan "Kunci", kunci B/S atau isian, jawaban model + rubrik), pembahasan, Alert "Periksa sebelum menerima" berisi peringatan, dan bagian lipat **Sumber di materi** (judul materi + halaman, kutipan pendukung kunci, isi chunk sumber, atau keterangan bila chunk sudah dihapus); aksi Ubah (modal isian soal yang sama dengan Bank Soal, tipe tetap), Tolak, Terima; kandidat diterima menampilkan tautan "Lihat di bank soal"; kandidat ditolak diredupkan; tombol bulat **Kembali ke atas** (ikon `ArrowUp`, kanan bawah, `shared/ScrollTopButton.tsx`) muncul setelah halaman digulir lebih dari 400 px.

### 10.4 Pengguna baru

Pengguna dengan `must_change_password` hanya melihat halaman ganti password sampai berhasil.

## 11. Responsiveness dan Accessibility

Target perilaku:

- Layout utama menggunakan flex/grid, bukan absolute positioning kecuali overlay/indikator.
- Tabel besar dapat scroll horizontal.
- Grid statistik turun dari beberapa kolom menjadi 1–2 kolom.
- Header dan filter dapat wrap.
- `RoleShell` menyediakan drawer sidebar pada ukuran kecil untuk ketiga role, termasuk konteks mata kuliah.
- Aksi header dan toolbar membungkus ke baris berikutnya; aksi sekunder berada di menu agar tidak berdesakan.

Prinsip aksesibilitas:

- Gunakan elemen HTML semantik.
- Semua icon-only button memiliki accessible name.
- Input memiliki label yang terhubung.
- Focus-visible harus jelas.
- Status tidak hanya memakai warna.
- Dialog memiliki role/label yang sesuai.
- Progress memiliki atribut ARIA.
- Tabel mempertahankan header yang dapat dipahami.
- Placeholder tidak menggantikan label.


## 12. Halaman design system (prototype)

Prototype memiliki `/design-system` (foundations, components, patterns) dan `/screens` (peta layar). **Tidak diportasi ke produk.** Rujukan visual tetap §6–§9 dokumen ini dan prototype Figma. Jika tim membutuhkan galeri komponen internal, buat sebagai rute dev-only dan putuskan secara terpisah.

## 13. Utang desain

Butir lama (satu shell, satu sistem komponen, token terpusat, nama produk, responsif, warna tipe soal, data periode nyata) sudah diselesaikan sampai D-63. Yang tersisa: belum ada pemeriksaan visual otomatis, dan tabel lebar masih mengandalkan gulir horizontal di layar ponsel.

## 14. Aturan pengembangan UI

1. **Hubungkan ke API sesuai milestone** (§4). Mock hanya sementara dan harus dihapus saat endpoint tersedia. Jangan menambah endpoint tanpa merujuk FEATURE_SCOPE.
2. Bahasa antarmuka **Indonesia**.
3. Gunakan Inter, `lucide-react`, token semantik §7.2, dan kelas `type-*` §7.4; jangan memakai `neutral-*` langsung untuk teks, latar, atau garis.
4. Prioritaskan komponen yang sudah ada; jangan membuat ulang. Jangan memakai emoji sebagai ikon.
5. Pertahankan route dan mental model tiga peran; halaman di luar scope tidak masuk navigasi (§5.6).
6. Penilaian/keluaran AI tampil sebagai bantuan; dosen pengambil keputusan akhir.
7. Setiap halaman data menangani **loading, empty, error, success**.
8. Aksi destruktif memakai konfirmasi dua tingkat §9.5; daftar CRUD baru wajib mendukung hapus massal; error API 409/422 ditampilkan sebagai pesan yang bisa dipahami.
9. Role guard di frontend hanya kenyamanan; keamanan di backend.
10. Teks dari materi/LLM ditampilkan sebagai teks, tanpa `dangerouslySetInnerHTML`.
11. Jaga kontras, focus state, label form, nama aksesibel.
12. Hindari perubahan besar di luar tugas; migrasikan bertahap per fitur.

## 15. File map

**Prototype (referensi, di luar repo):**

```text
src/app/components/{Layout,Dashboard,DesignSystem*,ScreenMap}.tsx
src/app/components/{auth,dosen,mahasiswa,admin,course,shared,ui}/
src/app/{routes.tsx,mockData.ts,data/*}
src/styles/{index,fonts,tailwind,globals,theme}.css
```

**Target (`client/`), lihat SYSTEM_ARCHITECTURE §2.1:**

```text
client/src/
├─ main.tsx, routes.tsx
├─ lib/{api.ts, auth.tsx, utils.ts}
├─ components/ui/          # primitif (ada) + hasil porting
├─ shared/                 # RoleShell, PageHeader, Modal, StatusBadge, ...
├─ styles/globals.css
└─ features/{auth,admin,lecturer,course,student}/
```

Pemetaan porting: `shared/ui.tsx` + `kit.tsx` → `components/ui` + `shared`; `components/admin/*` → `features/admin`; `components/dosen/*` + `components/course/*` (hanya Overview, Materials, Topics, Questions, Bank) → `features/lecturer`, `features/course`; `components/mahasiswa/*` (Dashboard, Profil) → `features/student`.

## 16. Prompt konteks singkat

> ExamManager: aplikasi web pembuatan soal ujian berbantuan LLM/RAG untuk Admin, Dosen, Mahasiswa. Frontend target: Vite + React 19 + TypeScript + React Router + Tailwind 4 + komponen shadcn/base-ui + axios, terhubung ke API FastAPI `/api/v1` (JWT). Scope MVP: auth, admin (user, mata kuliah, kelas), dosen (materi, topik, generasi soal + review, bank soal); penilaian, statistik, paket ujian, dan ujian mahasiswa ditunda. Visual: Inter, token semantik (`fg`, `canvas`, `surface`, `line`, status primary/success/warning/danger/info), kelas `type-*` berbasis peran, `Page`/`PageHeader` dengan breadcrumb, `Section`, `RowActions`, hapus massal + konfirmasi dua tingkat. UI berbahasa Indonesia; setiap halaman data punya state loading/empty/error/success; AI hanya bantuan, dosen memutuskan.
