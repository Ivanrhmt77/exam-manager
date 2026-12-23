import { adminApi, type ManagedRole } from "@/features/admin/api"
import ImportModal, { type ImportColumn } from "@/features/admin/ImportModal"
import { parseImportFile } from "@/features/admin/importFile"
import {
  CLASS_FIELDS,
  CLASS_REASON_LABELS,
  CLASS_TEMPLATE,
  COURSE_FIELDS,
  COURSE_REASON_LABELS,
  COURSE_TEMPLATE,
  STUDY_PROGRAM_FIELDS,
  STUDY_PROGRAM_REASON_LABELS,
  STUDY_PROGRAM_TEMPLATE,
  NUMBER_LABEL,
  UNIT_LABEL,
  USER_TEMPLATES,
  isNewAssignment,
  previewClassRows,
  previewCourseRows,
  previewStudyProgramRows,
  previewUserRows,
  userFields,
  userReasonLabels,
  type ClassImportRow,
  type Previewed,
  type CourseImportRow,
  type StudyProgramImportRow,
  type UserImportRow,
} from "@/features/admin/importers"
import { useState } from "react"
import Badge from "@/shared/Badge"
import {
  DELIVERY_LABELS,
  LEVEL_LABELS,
  TERM_LABELS,
  formatAcademicYear,
  type Course,
  type DeliveryType,
  type StudyProgramLevel,
  type Term,
} from "@/shared/academic"

type ModalBaseProps = {
  open: boolean
  onClose: () => void
  onImported: (created: number) => void
}

const NOUNS: Record<ManagedRole, string> = { lecturer: "dosen", student: "mahasiswa" }

export function UserImportModal({ role, ...props }: ModalBaseProps & { role: ManagedRole }) {
  const number = NUMBER_LABEL[role]
  const columns: ImportColumn<UserImportRow>[] = [
    { header: "Nama", value: (row) => row.name, className: "px-3" },
    { header: "Email", value: (row) => row.email },
    { header: number, value: (row) => row.number, className: "px-3 tabular-nums" },
    { header: UNIT_LABEL[role], value: (row) => row.unit, className: "px-3" },
  ]
  const unitColumn = role === "lecturer" ? "departemen" : "prodi"
  return (
    <ImportModal<UserImportRow>
      {...props}
      title={`Import ${NOUNS[role]}`}
      required={["nama", "email", number.toLowerCase(), unitColumn]}
      notes={[
        role === "lecturer" ? "Departemen diisi kode atau nama." : "Prodi diisi seperti S.Tr. Teknik Informatika.",
        `Password awal setiap akun sama dengan ${number}.`,
      ]}
      noun={NOUNS[role]}
      templateName={`template-import-${NOUNS[role]}.csv`}
      templateCsv={USER_TEMPLATES[role]}
      columns={columns}
      reasonLabels={userReasonLabels(role)}
      load={async (fileName, text) => {
        const parsed = parseImportFile(userFields(role), fileName, text)
        if (parsed.error) return parsed
        const [users, units] = await Promise.all([
          adminApi.allUsers(),
          role === "lecturer"
            ? adminApi.departments().then((items) => items.flatMap((item) => [item.code, item.name]))
            : adminApi.studyPrograms().then((items) => items.map((item) => item.label)),
        ])
        return { rows: previewUserRows(role, parsed.rows, users, units), error: null }
      }}
      submit={(rows) => adminApi.importUsers(role, rows)}
    />
  )
}

const COURSE_COLUMNS: ImportColumn<CourseImportRow>[] = [
  { header: "Kode", value: (row) => row.code, className: "px-3 whitespace-nowrap" },
  { header: "Nama", value: (row) => row.name, className: "px-3" },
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
      title="Import mata kuliah"
      required={["kode", "nama", "sks", "kategori", "jenis"]}
      optional={["deskripsi"]}
      noun="mata kuliah"
      templateName="template-import-mata-kuliah.csv"
      templateCsv={COURSE_TEMPLATE}
      columns={COURSE_COLUMNS}
      reasonLabels={COURSE_REASON_LABELS}
      load={async (fileName, text) => {
        const parsed = parseImportFile(COURSE_FIELDS, fileName, text)
        if (parsed.error) return parsed
        const existing = await adminApi.courses()
        return {
          rows: previewCourseRows(
            parsed.rows,
            existing.map((course) => course.code),
          ),
          error: null,
        }
      }}
      submit={adminApi.importCourses}
    />
  )
}

const STUDY_PROGRAM_COLUMNS: ImportColumn<StudyProgramImportRow>[] = [
  { header: "Departemen", value: (row) => row.department, className: "px-3" },
  {
    header: "Jenjang",
    value: (row) => LEVEL_LABELS[row.level as StudyProgramLevel] ?? row.level,
    className: "px-3 whitespace-nowrap",
  },
  { header: "Nama", value: (row) => row.name, className: "px-3" },
]

export function StudyProgramImportModal(props: ModalBaseProps) {
  return (
    <ImportModal<StudyProgramImportRow>
      {...props}
      title="Import program studi"
      required={["departemen", "jenjang", "nama"]}
      notes={["Departemen diisi kode atau nama.", "Jenjang diisi D3, S.Tr., atau LJ."]}
      noun="program studi"
      templateName="template-import-program-studi.csv"
      templateCsv={STUDY_PROGRAM_TEMPLATE}
      columns={STUDY_PROGRAM_COLUMNS}
      reasonLabels={STUDY_PROGRAM_REASON_LABELS}
      load={async (fileName, text) => {
        const parsed = parseImportFile(STUDY_PROGRAM_FIELDS, fileName, text)
        if (parsed.error) return parsed
        const [departments, programs] = await Promise.all([adminApi.departments(), adminApi.studyPrograms()])
        return {
          rows: previewStudyProgramRows(
            parsed.rows,
            departments,
            programs.map((item) => item.label),
          ),
          error: null,
        }
      }}
      submit={adminApi.importStudyPrograms}
    />
  )
}

function classColumns(courses: Course[]): ImportColumn<ClassImportRow>[] {
  return [
    { header: "Kode MK", value: (row) => row.course_code, className: "px-3 whitespace-nowrap" },
    {
      header: "NIP",
      value: (row) => row.nip,
      render: (row) =>
        !(row as Previewed<ClassImportRow>).reason && isNewAssignment(row, courses) ? (
          <span className="flex items-center gap-2">
            {row.nip}
            <Badge tone="primary">Pengampu baru</Badge>
          </span>
        ) : undefined,
      className: "px-3 tabular-nums whitespace-nowrap",
    },
    {
      header: "Periode",
      value: (row) =>
        row.academic_year && TERM_LABELS[row.term as Term]
          ? `${formatAcademicYear(Number(row.academic_year))} ${TERM_LABELS[row.term as Term]}`
          : row.academic_year || row.term || "Periode sekarang",
      className: "px-3 whitespace-nowrap",
    },
    {
      header: "Jadwal",
      value: (row) =>
        [row.schedule_day, [row.schedule_start_time, row.schedule_end_time].filter(Boolean).join("–"), row.room]
          .filter(Boolean)
          .join(", ") || "–",
      className: "px-3",
    },
  ]
}

export function ClassImportModal(props: ModalBaseProps) {
  const [courses, setCourses] = useState<Course[]>([])
  return (
    <ImportModal<ClassImportRow>
      {...props}
      title="Import kelas"
      required={["kode_mk", "nip"]}
      optional={["tahun", "semester", "hari", "jam_mulai", "jam_selesai", "ruang"]}
      notes={[
        "Tahun dan semester kosong berarti periode sekarang.",
        "Dosen yang belum menjadi pengampu mata kuliahnya akan ditambahkan sebagai pengampu otomatis.",
      ]}
      noun="kelas"
      templateName="template-import-kelas.csv"
      templateCsv={CLASS_TEMPLATE}
      columns={classColumns(courses)}
      reasonLabels={CLASS_REASON_LABELS}
      load={async (fileName, text) => {
        const parsed = parseImportFile(CLASS_FIELDS, fileName, text)
        if (parsed.error) return parsed
        const [loaded, lecturers] = await Promise.all([adminApi.courses(), adminApi.users("lecturer")])
        setCourses(loaded)
        return { rows: previewClassRows(parsed.rows, loaded, lecturers), error: null }
      }}
      submit={adminApi.importClasses}
    />
  )
}
