import { useMemo, useState } from "react"
import { Link } from "react-router"
import { CalendarX } from "lucide-react"
import { useAsync } from "@/lib/useAsync"
import { ClassStatusBadge } from "@/shared/ClassViews"
import { EmptyState, ErrorState, LoadingRows } from "@/shared/DataState"
import { Page } from "@/shared/Layout"
import PageHeader from "@/shared/PageHeader"
import SelectField from "@/shared/SelectField"
import { Panel, PanelToolbar, Table, Td, Th, Tr } from "@/shared/Table"
import { CLASS_STATUS_LABELS, formatPeriod, formatSchedule, periodOptions, toOptions } from "@/shared/academic"
import { lecturerApi } from "@/features/lecturer/api"
import Pagination, { usePaged } from "@/shared/Pagination"

export default function MyClassesPage() {
  const { data, error, loading, reload } = useAsync(lecturerApi.classes, [])
  const [period, setPeriod] = useState("")
  const [status, setStatus] = useState("active")

  const periods = useMemo(() => periodOptions(data ?? []), [data])
  const filtered = (data ?? []).filter(
    (item) => (!period || `${item.academic_year}:${item.term}` === period) && (!status || item.status === status),
  )
  const pager = usePaged(filtered)

  return (
    <Page>
      <PageHeader title="Kelas Saya" />
      <Panel>
        <PanelToolbar>
          <div className="w-48">
            <SelectField
              id="my-period-filter"
              aria-label="Filter periode"
              placeholder="Semua periode"
              options={periods}
              value={period}
              onChange={(event) => setPeriod(event.target.value)}
            />
          </div>
          <div className="w-40">
            <SelectField
              id="my-status-filter"
              aria-label="Filter status"
              placeholder="Semua status"
              options={toOptions(CLASS_STATUS_LABELS)}
              value={status}
              onChange={(event) => setStatus(event.target.value)}
            />
          </div>
        </PanelToolbar>
        {loading && !data ? (
          <LoadingRows />
        ) : error ? (
          <ErrorState error={error} onRetry={reload} />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={CalendarX}
            title={data?.length ? "Tidak ada kelas pada filter ini" : "Belum ada kelas"}
            description={data?.length ? "Ubah filter periode atau status." : "Kelas dibuat oleh admin."}
          />
        ) : (
          <>
            <Table>
              <thead>
                <tr>
                  <Th>Kelas</Th>
                  <Th>Periode</Th>
                  <Th>Jadwal</Th>
                  <Th>Peserta</Th>
                  <Th>Status</Th>
                </tr>
              </thead>
              <tbody>
                {pager.items.map((item) => (
                  <Tr key={item.id}>
                    <Td>
                      <Link to={`/classes/${item.id}`} className="font-medium text-primary-700 hover:underline">
                        {item.name}
                      </Link>
                      <p className="type-caption text-fg-muted">{item.course.code}</p>
                    </Td>
                    <Td>{formatPeriod(item.academic_year, item.term)}</Td>
                    <Td>
                      {formatSchedule(item)}
                      {item.room && <p className="type-caption text-fg-muted">{item.room}</p>}
                    </Td>
                    <Td className="tabular-nums">{item.student_count}</Td>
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
