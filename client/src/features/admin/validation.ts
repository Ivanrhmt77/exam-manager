export type UserFormValues = { name: string; email: string; identifier: string; unit: string }

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function validateUserForm(values: UserFormValues, identifierLabel: string, unitLabel: string) {
  const errors: Partial<Record<keyof UserFormValues, string>> = {}
  if (!values.name.trim()) errors.name = "Nama wajib diisi."
  const email = values.email.trim()
  if (!email) errors.email = "Email wajib diisi."
  else if (!EMAIL_PATTERN.test(email)) errors.email = "Format email tidak valid."
  if (!values.identifier.trim()) errors.identifier = `${identifierLabel} wajib diisi.`
  if (!values.unit) errors.unit = `${unitLabel} wajib dipilih.`
  return errors
}

export type CourseFormValues = {
  code: string
  name: string
  description: string
  credits: string
  category: string
  delivery_type: string
}

export function validateCourseForm(values: CourseFormValues) {
  const errors: Partial<Record<keyof CourseFormValues, string>> = {}
  if (!values.code.trim()) errors.code = "Kode wajib diisi."
  if (!values.name.trim()) errors.name = "Nama wajib diisi."
  const credits = Number(values.credits)
  if (values.credits.trim() === "" || !Number.isInteger(credits) || credits < 0 || credits > 24)
    errors.credits = "SKS berupa bilangan bulat 0–24."
  if (!values.category) errors.category = "Kategori wajib dipilih."
  if (!values.delivery_type) errors.delivery_type = "Sifat perkuliahan wajib dipilih."
  return errors
}

export type ClassFormValues = {
  course_id: string
  lecturer_id: string
  academic_year: string
  term: string
  schedule_day: string
  schedule_start_time: string
  schedule_end_time: string
  room: string
}

export function validateClassForm(values: ClassFormValues, creating: boolean) {
  const errors: Partial<Record<keyof ClassFormValues, string>> = {}
  if (creating) {
    if (!values.course_id) errors.course_id = "Mata kuliah wajib dipilih."
    if (!values.lecturer_id) errors.lecturer_id = "Dosen pengampu wajib dipilih."
  }
  const year = Number(values.academic_year)
  if (!Number.isInteger(year) || year < 2000 || year > 2100) errors.academic_year = "Tahun akademik tidak valid."
  if (!values.term) errors.term = "Semester wajib dipilih."
  const start = values.schedule_start_time
  const end = values.schedule_end_time
  if (start && end && end <= start) errors.schedule_end_time = "Jam selesai harus setelah jam mulai."
  return errors
}
