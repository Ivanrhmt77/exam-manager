import { Link } from "react-router"
import { CalendarX } from "lucide-react"
import { useAsync } from "@/lib/useAsync"
import { ClassStatusBadge } from "@/shared/ClassViews"
import { EmptyState, ErrorState, LoadingRows } from "@/shared/DataState"
import { Page } from "@/shared/Layout"
import PageHeader from "@/shared/PageHeader"
import { Panel, Table, Td, Th, Tr } from "@/shared/Table"
import { formatPeriod, formatSchedule } from "@/shared/academic"
import { studentApi } from "@/features/student/api"
import Pagination, { usePaged } from "@/shared/Pagination"

export default function StudentClassesPage() {
  const { data, error, loading, reload } = useAsync(studentApi.classes, [])
  const pager = usePaged(data ?? [])

  return (
    <Page>
      <PageHeader title="Kelas Saya" />
      <Panel>
        {loading && !data ? (
          <LoadingRows />
        ) : error ? (
          <ErrorState error={error} onRetry={reload} />
        ) : !data?.length ? (
          <EmptyState
            icon={CalendarX}
            title="Belum ada kelas"
            description="Anda belum terdaftar di kelas mana pun. Hubungi admin bila ini keliru."
          />
        ) : (
          <>
            <Table>
              <thead>
                <tr>
                  <Th>Kelas</Th>
                  <Th>Mata kuliah</Th>
                  <Th>Dosen</Th>
                  <Th>Periode</Th>
                  <Th>Jadwal</Th>
                  <Th>Status</Th>
                </tr>
              </thead>
              <tbody>
                {pager.items.map((item) => (
                  <Tr key={item.id}>
                    <Td>
                      <Link
                        to={`/student/classes/${item.id}`}
                        className="type-label text-fg hover:text-primary-700 hover:underline"
                      >
                        {item.name}
                      </Link>
                    </Td>
                    <Td>
                      {item.course.code} · {item.course.name}
                    </Td>
                    <Td>{item.lecturer.name}</Td>
                    <Td>{formatPeriod(item.academic_year, item.term)}</Td>
                    <Td>{formatSchedule(item)}</Td>
                    <Td>
                      <ClassStatusBadge status={item.status} />
                    </Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
            <Pagination {...pager.props} />
          </>
        )}
      </Panel>
    </Page>
  )
}
