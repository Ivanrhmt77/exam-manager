import type { ReactNode } from "react"
import { CalendarDays, GraduationCap, MapPin, UserRound, Users } from "lucide-react"
import Badge from "@/shared/Badge"
import { Table, Td, Th, Tr } from "@/shared/Table"
import {
  CLASS_STATUS_LABELS,
  formatPeriod,
  formatSchedule,
  type ClassItem,
  type ClassStudent,
  programLabels,
} from "@/shared/academic"

export function ClassStatusBadge({ status }: { status: ClassItem["status"] }) {
  const tone = status === "active" ? "success" : status === "upcoming" ? "primary" : "neutral"
  return <Badge tone={tone}>{CLASS_STATUS_LABELS[status]}</Badge>
}

function InfoItem({ icon: Icon, label, children }: { icon: typeof Users; label: string; children: ReactNode }) {
  return (
    <div className="flex items-start gap-3">
      <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-neutral-100">
        <Icon className="size-4 text-neutral-500" aria-hidden="true" />
      </span>
      <div className="min-w-0">
        <p className="type-label-md text-neutral-500">{label}</p>
        <p className="type-body-md text-neutral-900">{children}</p>
      </div>
    </div>
  )
}

export function ClassInfo({ item }: { item: ClassItem }) {
  return (
    <div className="grid gap-5 rounded-xl border border-neutral-200 bg-white p-5 sm:grid-cols-2 xl:grid-cols-5">
      <InfoItem icon={GraduationCap} label="Program studi">
        {programLabels(item) || "-"}
      </InfoItem>
      <InfoItem icon={UserRound} label="Dosen pengampu">
        {item.lecturer.name}
      </InfoItem>
      <InfoItem icon={CalendarDays} label="Periode">
        {formatPeriod(item.academic_year, item.term)}
      </InfoItem>
      <InfoItem icon={MapPin} label="Jadwal">
        {formatSchedule(item)}
        {item.room ? ` · ${item.room}` : ""}
      </InfoItem>
      <InfoItem icon={Users} label="Peserta">
        <span className="tabular-nums">{item.student_count}</span> mahasiswa
      </InfoItem>
    </div>
  )
}

type StudentsTableProps = {
  students: ClassStudent[]
  renderAction?: (student: ClassStudent) => ReactNode
}

export function ClassStudentsTable({ students, renderAction }: StudentsTableProps) {
  return (
    <Table>
      <thead>
        <tr>
          <Th className="w-12">No</Th>
          <Th>NRP</Th>
          <Th>Nama</Th>
          <Th>Program studi</Th>
          <Th>Email</Th>
          <Th>Status akun</Th>
          {renderAction && <Th className="text-right">Aksi</Th>}
        </tr>
      </thead>
      <tbody>
        {students.map((entry, index) => (
          <Tr key={entry.id}>
            <Td className="text-neutral-400 tabular-nums">{index + 1}</Td>
            <Td className="tabular-nums">{entry.user.nrp ?? "-"}</Td>
            <Td className="font-medium text-neutral-900">{entry.user.name}</Td>
            <Td>{entry.user.study_program?.label ?? "-"}</Td>
            <Td>{entry.user.email}</Td>
            <Td>
              <Badge tone={entry.user.is_active ? "success" : "neutral"}>{entry.user.is_active ? "Aktif" : "Nonaktif"}</Badge>
            </Td>
            {renderAction && <Td className="text-right">{renderAction(entry)}</Td>}
          </Tr>
        ))}
      </tbody>
    </Table>
  )
}
