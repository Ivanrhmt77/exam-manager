import { adminApi, type ManagedRole } from "@/features/admin/api"
import ImportModal, { type ImportColumn } from "@/features/admin/ImportModal"
import { parseImportFile } from "@/features/admin/importFile"
import {
  COURSE_FIELDS,
  COURSE_REASON_LABELS,
  COURSE_TEMPLATE,
  NUMBER_LABEL,
  USER_TEMPLATES,
  previewCourseRows,
  previewUserRows,
  userFields,
  userReasonLabels,
  type CourseImportRow,
  type UserImportRow,
} from "@/features/admin/importers"
import { DELIVERY_LABELS, type DeliveryType } from "@/shared/academic"

type ModalBaseProps = {
  open: boolean
  onClose: () => void
  onImported: (created: number) => void
}

const NOUNS: Record<ManagedRole, string> = { lecturer: "dosen", student: "mahasiswa" }

export function UserImportModal({ role, ...props }: ModalBaseProps & { role: ManagedRole }) {
  const number = NUMBER_LABEL[role]
  const columns: ImportColumn<UserImportRow>[] = [
    { header: "Nama", value: (row) => row.name, className: "max-w-44 truncate px-3" },
    { header: "Email", value: (row) => row.email },
    { header: number, value: (row) => row.number, className: "px-3 tabular-nums" },
  ]
  return (
    <ImportModal<UserImportRow>
      {...props}
      title={`Impor ${NOUNS[role]}`}
      description={`Unggah file CSV atau JSON berisi kolom nama, email, dan ${number.toLowerCase()}. Password awal setiap akun sama dengan ${number}.`}
      noun={NOUNS[role]}
      templateName={`template-impor-${NOUNS[role]}.csv`}
      templateCsv={USER_TEMPLATES[role]}
      columns={columns}
      reasonLabels={userReasonLabels(role)}
      load={async (fileName, text) => {
        const parsed = parseImportFile(userFields(role), fileName, text)
        if (parsed.error) return parsed
        return { rows: previewUserRows(role, parsed.rows, await adminApi.allUsers()), error: null }
      }}
      submit={(rows) => adminApi.importUsers(role, rows)}
    />
  )
}

const COURSE_COLUMNS: ImportColumn<CourseImportRow>[] = [
  { header: "Kode", value: (row) => row.code, className: "px-3 whitespace-nowrap" },
  { header: "Nama", value: (row) => row.name, className: "max-w-48 truncate px-3" },
  { header: "SKS", value: (row) => row.credits, className: "px-3 tabular-nums" },
  { header: "Kategori", value: (row) => row.category, className: "px-3" },
  {
    header: "Jenis",
    value: (row) => DELIVERY_LABELS[row.delivery_type as DeliveryType] ?? row.delivery_type,
    className: "px-3",
  },
]

export function CourseImportModal(props: ModalBaseProps) {
  return (
    <ImportModal<CourseImportRow>
      {...props}
      title="Impor mata kuliah"
      description="Unggah file CSV atau JSON berisi kolom kode, nama, sks, kategori, dan jenis (deskripsi, prodi, dan departemen opsional). Dosen pengampu ditambahkan setelahnya."
      noun="mata kuliah"
      templateName="template-impor-mata-kuliah.csv"
      templateCsv={COURSE_TEMPLATE}
      columns={COURSE_COLUMNS}
      reasonLabels={COURSE_REASON_LABELS}
      load={async (fileName, text) => {
        const parsed = parseImportFile(COURSE_FIELDS, fileName, text)
        if (parsed.error) return parsed
        const existing = await adminApi.courses()
        return { rows: previewCourseRows(parsed.rows, existing.map((course) => course.code)), error: null }
      }}
      submit={adminApi.importCourses}
    />
  )
}
