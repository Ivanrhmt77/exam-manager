import type { ReactNode } from "react"
import { CalendarDays, GraduationCap, MapPin, UserRound, Users } from "lucide-react"
import Badge from "@/shared/Badge"
import { SelectAllCell, SelectCell, type useSelection } from "@/shared/selection"
import { Table, Td, Th, Tr } from "@/shared/Table"
import {
  CLASS_STATUS_LABELS,
  formatPeriod,
  formatSchedule,
  type ClassItem,
  type ClassStudent,
  programLabels,
} from "@/shared/academic"
import Pagination, { usePaged } from "@/shared/Pagination"

export function ClassStatusBadge({ status }: { status: ClassItem["status"] }) {
  const tone = status === "active" ? "success" : status === "upcoming" ? "primary" : "neutral"
  return <Badge tone={tone}>{CLASS_STATUS_LABELS[status]}</Badge>
}

function InfoItem({ icon: Icon, label, children }: { icon: typeof Users; label: string; children: ReactNode }) {
  return (
    <div className="flex items-start gap-3">
      <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-surface-hover">
        <Icon className="size-4 text-fg-muted" aria-hidden="true" />
      </span>
      <div className="min-w-0">
        <p className="type-caption text-fg-muted">{label}</p>
        <p className="type-label text-fg">{children}</p>
      </div>
    </div>
  )
}

export function ClassInfo({ item }: { item: ClassItem }) {
  return (
    <div className="grid gap-5 rounded-xl border border-line bg-surface p-5 sm:grid-cols-2 xl:grid-cols-5">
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
  selection?: ReturnType<typeof useSelection<ClassStudent>>
  renderAction?: (student: ClassStudent) => ReactNode
}

export function ClassStudentsTable({ students, selection, renderAction }: StudentsTableProps) {
  const pager = usePaged(students)
  return (
    <>
      <Table>
        <thead>
          <tr>
            {selection && <SelectAllCell selection={selection} label="Pilih semua peserta" />}
            <Th className="w-12">No</Th>
            <Th>NRP</Th>
            <Th>Nama</Th>
            <Th>Program studi</Th>
            <Th>Email</Th>
            <Th>Status akun</Th>
            {renderAction && (
              <Th>
                <span className="sr-only">Aksi</span>
              </Th>
            )}
          </tr>
        </thead>
        <tbody>
          {pager.items.map((entry, index) => (
            <Tr key={entry.id} selected={selection?.isSelected(entry.id)}>
              {selection && <SelectCell selection={selection} item={entry} label={`Pilih ${entry.user.name}`} />}
              <Td className="text-fg-subtle tabular-nums">{pager.props.start + index + 1}</Td>
              <Td className="tabular-nums">{entry.user.nrp ?? "-"}</Td>
              <Td className="font-medium text-fg">{entry.user.name}</Td>
              <Td>{entry.user.study_program?.label ?? "-"}</Td>
              <Td>{entry.user.email}</Td>
              <Td>
                <Badge tone={entry.user.is_active ? "success" : "neutral"}>
                  {entry.user.is_active ? "Aktif" : "Nonaktif"}
                </Badge>
              </Td>
              {renderAction && <Td className="text-right">{renderAction(entry)}</Td>}
            </Tr>
          ))}
        </tbody>
      </Table>
      <Pagination {...pager.props} />
    </>
  )
}
