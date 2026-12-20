import type { User } from "@/lib/auth"
import type { CourseCategory, DeliveryType } from "@/shared/academic"
import type { FieldSpec } from "@/features/admin/importFile"
import type { ManagedRole } from "@/features/admin/api"

export type UserImportRow = { line: number; name: string; email: string; number: string }

export type CourseImportRow = {
  line: number
  code: string
  name: string
  description: string
  credits: string
  category: string
  delivery_type: string
  study_program: string
  department: string
}

export type Previewed<R> = R & { reason: string | null }

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export const NUMBER_LABEL: Record<ManagedRole, string> = { lecturer: "NIP", student: "NRP" }

export function userFields(role: ManagedRole): FieldSpec<keyof Omit<UserImportRow, "line">>[] {
  return [
    { key: "name", aliases: ["nama", "name", "nama lengkap", "nama_lengkap", "full name"], required: true },
    { key: "email", aliases: ["email", "e-mail", "surel"], required: true },
    { key: "number", aliases: role === "lecturer" ? ["nip"] : ["nrp", "nim"], required: true },
  ]
}

export function userReasonLabels(role: ManagedRole): Record<string, string> {
  const number = NUMBER_LABEL[role]
  return {
    missing_name: "Nama kosong",
    invalid_email: "Email kosong atau tidak valid",
    missing_number: `${number} kosong`,
    duplicate_in_file: `Email/${number} ganda di file`,
    email_exists: "Email sudah terdaftar",
    number_exists: `${number} sudah terdaftar`,
  }
}

export const USER_TEMPLATES: Record<ManagedRole, string> = {
  lecturer: "nama,email,nip\nBudi Santoso,budi.santoso@pens.ac.id,198001012010011001\n",
  student: "nama,email,nrp\nAni Lestari,ani.lestari@student.pens.ac.id,3123600001\n",
}

export function previewUserRows(
  role: ManagedRole,
  rows: UserImportRow[],
  existing: Pick<User, "email" | "nip" | "nrp">[],
): Previewed<UserImportRow>[] {
  const emails = new Set(existing.map((user) => user.email.toLowerCase()))
  const numbers = new Set(existing.map((user) => (role === "lecturer" ? user.nip : user.nrp)).filter(Boolean))
  const seenEmails = new Set<string>()
  const seenNumbers = new Set<string>()
  return rows.map((row) => {
    const email = row.email.toLowerCase()
    let reason: string | null = null
    if (!row.name) reason = "missing_name"
    else if (!EMAIL_PATTERN.test(email)) reason = "invalid_email"
    else if (!row.number) reason = "missing_number"
    else if (seenEmails.has(email) || seenNumbers.has(row.number)) reason = "duplicate_in_file"
    else if (emails.has(email)) reason = "email_exists"
    else if (numbers.has(row.number)) reason = "number_exists"
    if (email) seenEmails.add(email)
    if (row.number) seenNumbers.add(row.number)
    return { ...row, email, reason }
  })
}

export const COURSE_FIELDS: FieldSpec<keyof Omit<CourseImportRow, "line">>[] = [
  { key: "code", aliases: ["kode", "code", "kode mk", "kode_mk"], required: true },
  { key: "name", aliases: ["nama", "name", "nama mk", "nama_mk", "mata kuliah", "nama mata kuliah"], required: true },
  { key: "description", aliases: ["deskripsi", "description", "keterangan"], required: false },
  { key: "credits", aliases: ["sks", "credits", "kredit"], required: true },
  { key: "category", aliases: ["kategori", "category"], required: true },
  { key: "delivery_type", aliases: ["jenis", "delivery_type", "delivery type", "jenis perkuliahan", "tipe"], required: true },
  { key: "study_program", aliases: ["prodi", "program studi", "program_studi", "study_program"], required: false },
  { key: "department", aliases: ["departemen", "department", "jurusan"], required: false },
]

export const COURSE_REASON_LABELS: Record<string, string> = {
  missing_code: "Kode kosong",
  missing_name: "Nama kosong",
  invalid_credits: "SKS harus angka 0–99",
  invalid_category: "Kategori tidak dikenal (MW, MPP, MPI, MPK, MBKM)",
  invalid_delivery_type: "Jenis tidak dikenal (Teori, Praktikum, Workshop)",
  duplicate_in_file: "Kode ganda di file",
  code_exists: "Kode sudah terdaftar",
}

export const COURSE_TEMPLATE =
  "kode,nama,sks,kategori,jenis,deskripsi,prodi,departemen\nIF-201,Basis Data,3,MW,Teori,Perancangan dan kueri basis data relasional,D4 Teknik Informatika,Teknik Informatika dan Komputer\n"

const CATEGORIES: CourseCategory[] = ["MW", "MPP", "MPI", "MPK", "MBKM"]

const DELIVERY_ALIASES: Record<string, DeliveryType> = {
  teori: "theoretical",
  theory: "theoretical",
  theoretical: "theoretical",
  praktikum: "practicum",
  practicum: "practicum",
  workshop: "workshop",
  lokakarya: "workshop",
}

function normalizeCourseRow(row: CourseImportRow): CourseImportRow {
  const deliveryKey = row.delivery_type.trim().toLowerCase()
  return {
    ...row,
    category: row.category.trim().toUpperCase(),
    delivery_type: DELIVERY_ALIASES[deliveryKey] ?? deliveryKey,
  }
}

export function previewCourseRows(rows: CourseImportRow[], existingCodes: string[]): Previewed<CourseImportRow>[] {
  const taken = new Set(existingCodes)
  const seen = new Set<string>()
  return rows.map((raw) => {
    const row = normalizeCourseRow(raw)
    let reason: string | null = null
    if (!row.code) reason = "missing_code"
    else if (!row.name) reason = "missing_name"
    else if (!/^\d{1,2}$/.test(row.credits)) reason = "invalid_credits"
    else if (!CATEGORIES.includes(row.category as CourseCategory)) reason = "invalid_category"
    else if (!Object.values(DELIVERY_ALIASES).includes(row.delivery_type as DeliveryType)) reason = "invalid_delivery_type"
    else if (seen.has(row.code)) reason = "duplicate_in_file"
    else if (taken.has(row.code)) reason = "code_exists"
    if (row.code) seen.add(row.code)
    return { ...row, reason }
  })
}
