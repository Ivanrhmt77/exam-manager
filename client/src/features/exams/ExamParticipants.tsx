import { Users } from "lucide-react"
import { useAsync } from "@/lib/useAsync"
import { EmptyState, ErrorState, LoadingRows } from "@/shared/DataState"
import { Panel, PanelToolbar, Table, Td, Th, Tr } from "@/shared/Table"
import { examsApi } from "@/features/exams/api"
import type { Exam } from "@/features/exams/exams"

export default function ExamParticipants({ exam }: { exam: Exam }) {
  const classKey = exam.classes.map((cls) => cls.id).join(",")
  const { data, error, loading, reload } = useAsync(() => examsApi.participants(exam.id), [exam.id, classKey])

  return (
    <Panel>
      <PanelToolbar>
        <div>
          <p className="type-title-md text-neutral-900">Peserta</p>
          <p className="type-body-sm text-neutral-500">
            {data ? `${data.length} mahasiswa dari ${exam.classes.length} kelas` : "Mahasiswa di kelas peserta"}
          </p>
        </div>
      </PanelToolbar>
      {loading && !data ? (
        <LoadingRows rows={3} />
      ) : error ? (
        <ErrorState error={error} onRetry={reload} />
      ) : !data?.length ? (
        <EmptyState
          icon={Users}
          title={exam.classes.length ? "Kelas peserta belum memiliki mahasiswa" : "Belum ada kelas peserta"}
          description={
            exam.classes.length
              ? "Mahasiswa ditambahkan ke kelas oleh admin."
              : "Pilih kelas peserta melalui Ubah informasi."
          }
        />
      ) : (
        <Table>
          <thead>
            <tr>
              <Th>NRP</Th>
              <Th>Nama</Th>
              <Th>Kelas</Th>
            </tr>
          </thead>
          <tbody>
            {data.map((student) => (
              <Tr key={`${student.class_id}:${student.id}`}>
                <Td className="tabular-nums">{student.nrp ?? "-"}</Td>
                <Td className="font-medium text-neutral-900">{student.name}</Td>
                <Td>{student.class_name}</Td>
              </Tr>
            ))}
          </tbody>
        </Table>
      )}
    </Panel>
  )
}
