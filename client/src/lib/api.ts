import axios, { AxiosError } from "axios"

const TOKEN_KEY = "exam_manager_token"

const API_BASE_URL = `${import.meta.env.VITE_API_BASE_URL ?? "http://localhost:8000"}/api/v1`

export function getToken() {
  return localStorage.getItem(TOKEN_KEY)
}

export function setToken(token: string) {
  localStorage.setItem(TOKEN_KEY, token)
}

export function clearToken() {
  localStorage.removeItem(TOKEN_KEY)
}

export type AuthErrorKind = "unauthorized" | "password_change_required"

let authErrorHandler: ((kind: AuthErrorKind) => void) | null = null

export function setAuthErrorHandler(handler: ((kind: AuthErrorKind) => void) | null) {
  authErrorHandler = handler
}

export function classifyAuthError(
  status: number | undefined,
  detail: unknown,
  url: string | undefined,
  hadToken: boolean,
): AuthErrorKind | null {
  if (status === 401 && hadToken && !url?.endsWith("/auth/login")) return "unauthorized"
  if (status === 403 && detail === "PASSWORD_CHANGE_REQUIRED") return "password_change_required"
  return null
}

export const api = axios.create({ baseURL: API_BASE_URL })

api.interceptors.request.use((config) => {
  const token = getToken()
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

api.interceptors.response.use(
  (response) => response,
  (error: AxiosError<{ detail?: unknown }>) => {
    const hadToken = Boolean(error.config?.headers?.Authorization)
    const kind = classifyAuthError(
      error.response?.status,
      error.response?.data?.detail,
      error.config?.url,
      hadToken,
    )
    if (kind && authErrorHandler) authErrorHandler(kind)
    return Promise.reject(error)
  },
)

const DETAIL_MESSAGES: Record<string, string> = {
  "Incorrect email or password": "Email atau password salah.",
  "Current password is incorrect": "Password saat ini salah.",
  "New password must differ from the current password":
    "Password baru harus berbeda dari password saat ini.",
  "Not authenticated": "Sesi Anda berakhir. Silakan masuk kembali.",
  "Invalid token": "Sesi Anda berakhir. Silakan masuk kembali.",
  PASSWORD_CHANGE_REQUIRED: "Anda harus mengganti password terlebih dahulu.",
  "You don't have permission to access this resource":
    "Anda tidak memiliki akses ke halaman ini.",
  "Email already registered": "Email sudah terdaftar.",
  "NIP already registered": "NIP sudah terdaftar.",
  "NRP already registered": "NRP sudah terdaftar.",
  "Email, NIP, or NRP already registered": "Email, NIP, atau NRP sudah terdaftar.",
  "nip is required for lecturer role": "NIP wajib diisi untuk dosen.",
  "nrp is required for student role": "NRP wajib diisi untuk mahasiswa.",
  "User not found": "Pengguna tidak ditemukan.",
  "User still owns data and cannot be deleted":
    "Pengguna masih memiliki data sehingga tidak dapat dihapus. Nonaktifkan akun ini sebagai gantinya.",
  "Admin accounts cannot be managed via this endpoint": "Akun admin tidak dapat dikelola di sini.",
  "Course not found": "Mata kuliah tidak ditemukan.",
  "Course still has materials or questions":
    "Mata kuliah masih memiliki materi atau soal sehingga tidak dapat dihapus.",
  "user_id must belong to an existing lecturer": "Dosen tidak ditemukan.",
  "Lecturer is already assigned to this course": "Dosen sudah ditugaskan pada mata kuliah ini.",
  "Assignment not found": "Penugasan dosen tidak ditemukan.",
  "Lecturer is not assigned to this course": "Dosen belum ditugaskan ke mata kuliah ini. Tugaskan di halaman Penugasan Dosen.",
  "Department not found": "Departemen tidak ditemukan.",
  "Study program not found": "Program studi tidak ditemukan.",
  "Department code or name already registered": "Kode atau nama departemen sudah terdaftar.",
  "Study program already registered": "Program studi dengan jenjang dan nama ini sudah terdaftar.",
  "Department still has study programs or lecturers":
    "Departemen masih memiliki program studi atau dosen. Pindahkan atau hapus terlebih dahulu.",
  "Study program still has students":
    "Program studi masih dipakai mahasiswa. Pindahkan mahasiswanya terlebih dahulu.",
  "study_program_id must reference an existing study program": "Program studi tidak ditemukan.",
  "department_id must reference an existing department": "Departemen tidak ditemukan.",
  "course_id must reference an existing course": "Mata kuliah tidak ditemukan.",
  "lecturer_id must belong to an existing lecturer": "Dosen tidak ditemukan.",
  "class_index already used for this assignment and period":
    "Kelas sedang dibuat bersamaan untuk dosen, mata kuliah, dan periode ini. Coba lagi.",
  "Course code already registered": "Kode mata kuliah sudah terdaftar.",
  "Class not found": "Kelas tidak ditemukan.",
  "Student is already enrolled in this class": "Mahasiswa sudah terdaftar di kelas ini.",
  "Student is not enrolled in this class": "Mahasiswa tidak terdaftar di kelas ini.",
  "Legacy .ppt/.doc format is not supported":
    "Format .ppt/.doc belum didukung. Simpan ulang sebagai .pptx/.docx (File → Save As) lalu unggah kembali.",
  "Unsupported file type": "Format file tidak didukung. Gunakan PDF, DOCX, PPTX, atau TXT.",
  "File is too large": "Ukuran file melebihi batas unggah.",
  "File is empty": "File kosong.",
  "Invalid file name": "Nama file tidak valid.",
  "Material not found": "Materi tidak ditemukan.",
  "Material is still being processed": "Materi sedang diproses. Tunggu hingga selesai.",
  "At least one topic name is required": "Isi minimal satu nama topik.",
  "Topic names must not be blank": "Nama topik tidak boleh kosong.",
  "Topic names must be unique": "Nama topik tidak boleh sama.",
  "Topic name is too long": "Nama topik maksimal 255 karakter.",
  "Topic not found": "Topik tidak ditemukan.",
  "Topic name already exists": "Nama topik sudah dipakai pada mata kuliah ini.",
  "Cannot merge a topic into itself": "Topik tidak dapat digabungkan dengan dirinya sendiri.",
  "topic_id must reference a topic in the same course": "Topik tujuan harus berada pada mata kuliah yang sama.",
  "merged_topic_id must reference a topic merged into this topic": "Topik yang dipilih bukan bagian dari gabungan ini.",
  "A question generation is using topics from this material":
    "Ada generasi soal yang sedang berjalan dari topik materi ini. Tunggu hingga selesai.",
  "Question not found": "Soal tidak ditemukan.",
  "Generation not found": "Generasi soal tidak ditemukan.",
  "Generated question not found": "Soal hasil generasi tidak ditemukan.",
  "Generated question has already been reviewed": "Soal ini sudah direview. Muat ulang halaman.",
  "Selected topic has no material chunks": "Topik terpilih belum memiliki chunk materi.",
  "Generation is still running": "Generasi masih berjalan. Tunggu hingga selesai.",
  "topic_id must reference one of your topics in this course": "Topik tidak ditemukan pada mata kuliah ini.",
  "material_id must reference one of your materials in this course": "Materi tidak ditemukan pada mata kuliah ini.",
  "Exam not found": "Ujian tidak ditemukan.",
  "Exam already has attempts": "Ujian sudah dikerjakan mahasiswa sehingga tidak dapat diubah, diambil ulang, dibatalkan terbitnya, atau dihapus.",
  "Exam must be scheduled before publishing": "Isi jadwal ujian sebelum menerbitkan.",
  "Exam schedule has already ended": "Jadwal ujian sudah lewat. Ubah jadwal sebelum menerbitkan.",
  "Exam is not published": "Ujian belum diterbitkan.",
  "Exam has not ended": "Nilai dapat diterbitkan setelah jadwal ujian berakhir.",
  "Some answers still need review": "Masih ada jawaban yang perlu ditinjau.",
  "Attempt not found": "Pengerjaan tidak ditemukan.",
  "Answer not found": "Jawaban tidak ditemukan.",
  "Attempt has not been submitted": "Pengerjaan belum dikumpulkan.",
  "score must not exceed the question points": "Nilai tidak boleh melebihi bobot soal.",
  "Exam is not open": "Ujian belum dibuka atau sudah ditutup.",
  "Exam already started": "Ujian sudah pernah dimulai.",
  "Attempt is already closed": "Waktu pengerjaan sudah berakhir atau jawaban sudah dikumpulkan.",
  "Answer does not match the question type": "Jawaban tidak sesuai dengan tipe soal.",
  "Results are not published": "Nilai belum diterbitkan.",
  "Question set not found": "Paket soal tidak ditemukan.",
  "Each question can appear only once in a question set": "Satu soal hanya boleh muncul sekali dalam paket soal.",
  "question_set_id must reference one of your question sets in this course":
    "Paket soal tidak ditemukan pada mata kuliah ini.",
  "Question set has no questions": "Paket soal belum berisi soal.",
  "Exam has no source question set": "Paket soal asal ujian ini sudah dihapus.",
  "question_id must reference one of your questions in this course":
    "Soal tidak ditemukan di bank soal mata kuliah ini. Muat ulang halaman.",
  "class_ids must reference your classes of this course in the exam period":
    "Kelas harus kelas Anda untuk mata kuliah ini pada periode ujian.",
  "class_ids must reference active classes":
    "Hanya kelas aktif pada periode berjalan yang dapat dipilih.",
  "Not enough questions in the bank for the distribution":
    "Soal di bank soal tidak cukup untuk distribusi ini. Kurangi jumlah atau ubah filter.",
  "PDF conversion failed": "Gagal membuat PDF. Coba lagi atau unduh DOCX.",
}

function responseDetail(data: unknown) {
  if (data instanceof ArrayBuffer) {
    try {
      return (JSON.parse(new TextDecoder().decode(data)) as { detail?: unknown }).detail
    } catch {
      return undefined
    }
  }
  return (data as { detail?: unknown } | undefined)?.detail
}

export function getApiErrorMessage(error: unknown, fallback = "Terjadi kesalahan. Coba lagi.") {
  if (!axios.isAxiosError(error)) return fallback
  if (!error.response) return "Tidak dapat terhubung ke server. Periksa koneksi Anda."
  const { status, data } = error.response
  const detail = responseDetail(data)
  if (typeof detail === "string") return DETAIL_MESSAGES[detail] ?? detail
  if (status === 422) return "Data yang dikirim tidak valid."
  if (status >= 500) return "Terjadi kesalahan pada server. Coba lagi nanti."
  return fallback
}
