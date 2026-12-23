import { useMemo, useState } from "react"
import { Building2, FileUp, GraduationCap, Pencil, Plus, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { useAsync } from "@/lib/useAsync"
import ConfirmDialog from "@/shared/ConfirmDialog"
import { EmptyState, ErrorState, LoadingRows } from "@/shared/DataState"
import { Page } from "@/shared/Layout"
import PageHeader from "@/shared/PageHeader"
import RowActions from "@/shared/RowActions"
import SelectField from "@/shared/SelectField"
import {
  BulkDeleteDialog,
  SelectAllCell,
  SelectCell,
  SelectionControls,
  deleteEach,
  useSelection,
} from "@/shared/selection"
import Pagination, { usePaged } from "@/shared/Pagination"
import { Panel, PanelToolbar, Table, Td, Th, Tr } from "@/shared/Table"
import { useToast } from "@/shared/Toast"
import { LEVEL_LABELS, type Department, type StudyProgram } from "@/shared/academic"
import { adminApi } from "@/features/admin/api"
import { StudyProgramImportModal } from "@/features/admin/EntityImportModals"
import { DepartmentFormModal, StudyProgramFormModal } from "@/features/admin/StudyProgramFormModals"

type Editing<T> = { open: boolean; item: T | null }
type Removing = { kind: "department"; item: Department } | { kind: "program"; item: StudyProgram }
type Bulk = { kind: "department"; items: Department[] } | { kind: "program"; items: StudyProgram[] }

function ActionsHeader() {
  return (
    <Th>
      <span className="sr-only">Aksi</span>
    </Th>
  )
}

export default function StudyProgramsPage() {
  const toast = useToast()
  const departments = useAsync(adminApi.departments, [])
  const programs = useAsync(adminApi.studyPrograms, [])
  const [departmentFilter, setDepartmentFilter] = useState("")
  const [departmentForm, setDepartmentForm] = useState<Editing<Department>>({ open: false, item: null })
  const [programForm, setProgramForm] = useState<Editing<StudyProgram>>({ open: false, item: null })
  const [removing, setRemoving] = useState<Removing | null>(null)
  const [bulk, setBulk] = useState<Bulk | null>(null)
  const [importOpen, setImportOpen] = useState(false)

  const reload = () => {
    departments.reload()
    programs.reload()
  }
  const filteredPrograms = useMemo(
    () => (programs.data ?? []).filter((item) => !departmentFilter || item.department.id === departmentFilter),
    [programs.data, departmentFilter],
  )
  const departmentOptions = (departments.data ?? []).map((item) => ({ value: item.id, label: item.code }))
  const departmentSelection = useSelection(departments.data ?? [])
  const programSelection = useSelection(filteredPrograms)
  const departmentPager = usePaged(departments.data ?? [])
  const programPager = usePaged(filteredPrograms)

  const removeCopy =
    removing &&
    (removing.kind === "department"
      ? {
          title: `Hapus departemen ${removing.item.code}?`,
          description: `${removing.item.name}. Departemen yang masih memiliki program studi atau dosen tidak dapat dihapus.`,
        }
      : {
          title: `Hapus ${removing.item.label}?`,
          description: "Program studi yang masih dipakai mahasiswa tidak dapat dihapus.",
        })

  return (
    <Page>
      <PageHeader title="Program Studi" description="Departemen dan program studi untuk data dosen dan mahasiswa." />

      <Panel>
        <PanelToolbar>
          <h2 className="flex-1 type-section-title text-fg">Departemen</h2>
          <Button variant="outline" onClick={() => setDepartmentForm({ open: true, item: null })}>
            <Plus aria-hidden="true" />
            Tambah departemen
          </Button>
          <div className="ml-auto">
            <SelectionControls
              selection={departmentSelection}
              onDelete={() => setBulk({ kind: "department", items: departmentSelection.selected })}
            />
          </div>
        </PanelToolbar>
        {departments.loading && !departments.data ? (
          <LoadingRows rows={2} />
        ) : departments.error ? (
          <ErrorState error={departments.error} onRetry={departments.reload} />
        ) : (departments.data ?? []).length === 0 ? (
          <EmptyState
            icon={Building2}
            title="Belum ada departemen"
            description="Tambahkan departemen terlebih dahulu, lalu program studinya."
          />
        ) : (
          <>
            <Table>
              <thead>
                <tr>
                  <SelectAllCell selection={departmentSelection} label="Pilih semua departemen" />
                  <Th>Kode</Th>
                  <Th>Nama</Th>
                  <Th>Program studi</Th>
                  <ActionsHeader />
                </tr>
              </thead>
              <tbody>
                {departmentPager.items.map((item) => (
                  <Tr key={item.id} selected={departmentSelection.isSelected(item.id)}>
                    <SelectCell selection={departmentSelection} item={item} label={`Pilih ${item.name}`} />
                    <Td className="type-code text-fg">{item.code}</Td>
                    <Td className="font-medium text-fg">{item.name}</Td>
                    <Td className="tabular-nums">{item.study_program_count}</Td>
                    <Td>
                      <RowActions
                        name={item.name}
                        primary={{
                          label: "Edit",
                          icon: Pencil,
                          onClick: () => setDepartmentForm({ open: true, item }),
                        }}
                        actions={[
                          {
                            label: "Hapus departemen",
                            icon: Trash2,
                            danger: true,
                            onSelect: () => setRemoving({ kind: "department", item }),
                          },
                        ]}
                      />
                    </Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
            <Pagination {...departmentPager.props} />
          </>
        )}
      </Panel>

      <Panel>
        <PanelToolbar>
          <h2 className="flex-1 type-section-title text-fg">Program studi</h2>
          <div className="w-44">
            <SelectField
              id="program-department-filter"
              aria-label="Filter departemen"
              placeholder="Semua departemen"
              options={departmentOptions}
              value={departmentFilter}
              onChange={(event) => {
                setDepartmentFilter(event.target.value)
                programPager.setPage(1)
              }}
            />
          </div>
          <Button
            variant="outline"
            onClick={() => setImportOpen(true)}
            disabled={(departments.data ?? []).length === 0}
          >
            <FileUp aria-hidden="true" />
            Import
          </Button>
          <Button
            variant="outline"
            onClick={() => setProgramForm({ open: true, item: null })}
            disabled={(departments.data ?? []).length === 0}
          >
            <Plus aria-hidden="true" />
            Tambah program studi
          </Button>
          <div className="ml-auto">
            <SelectionControls
              selection={programSelection}
              onDelete={() => setBulk({ kind: "program", items: programSelection.selected })}
            />
          </div>
        </PanelToolbar>
        {programs.loading && !programs.data ? (
          <LoadingRows rows={4} />
        ) : programs.error ? (
          <ErrorState error={programs.error} onRetry={programs.reload} />
        ) : filteredPrograms.length === 0 ? (
          <EmptyState
            icon={GraduationCap}
            title={programs.data?.length ? "Tidak ada hasil" : "Belum ada program studi"}
            description={programs.data?.length ? "Ubah filter departemen." : undefined}
          />
        ) : (
          <>
            <Table>
              <thead>
                <tr>
                  <SelectAllCell selection={programSelection} label="Pilih semua program studi" />
                  <Th>Jenjang</Th>
                  <Th>Program studi</Th>
                  <Th>Departemen</Th>
                  <Th>Mahasiswa</Th>
                  <ActionsHeader />
                </tr>
              </thead>
              <tbody>
                {programPager.items.map((item) => (
                  <Tr key={item.id} selected={programSelection.isSelected(item.id)}>
                    <SelectCell selection={programSelection} item={item} label={`Pilih ${item.label}`} />
                    <Td>{LEVEL_LABELS[item.level]}</Td>
                    <Td className="font-medium text-fg">{item.name}</Td>
                    <Td title={item.department.name}>{item.department.code}</Td>
                    <Td className="tabular-nums">{item.student_count}</Td>
                    <Td>
                      <RowActions
                        name={item.label}
                        primary={{ label: "Edit", icon: Pencil, onClick: () => setProgramForm({ open: true, item }) }}
                        actions={[
                          {
                            label: "Hapus program studi",
                            icon: Trash2,
                            danger: true,
                            onSelect: () => setRemoving({ kind: "program", item }),
                          },
                        ]}
                      />
                    </Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
            <Pagination {...programPager.props} />
          </>
        )}
      </Panel>

      <DepartmentFormModal
        open={departmentForm.open}
        department={departmentForm.item}
        onClose={() => setDepartmentForm({ open: false, item: null })}
        onSaved={(saved, created) => {
          setDepartmentForm({ open: false, item: null })
          toast(created ? `Departemen ${saved.code} ditambahkan.` : `Departemen ${saved.code} diperbarui.`)
          reload()
        }}
      />
      <StudyProgramFormModal
        open={programForm.open}
        program={programForm.item}
        departments={departments.data ?? []}
        onClose={() => setProgramForm({ open: false, item: null })}
        onSaved={(saved, created) => {
          setProgramForm({ open: false, item: null })
          toast(created ? `${saved.label} ditambahkan.` : `${saved.label} diperbarui.`)
          reload()
        }}
      />
      <StudyProgramImportModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        onImported={(created) => {
          if (created > 0) toast(`${created} program studi berhasil di-import.`)
          reload()
        }}
      />
      {removing && removeCopy && (
        <ConfirmDialog
          open
          title={removeCopy.title}
          description={removeCopy.description}
          confirmLabel="Hapus"
          consequences={["Data ini dihapus permanen."]}
          onConfirm={async () => {
            if (removing.kind === "department") await adminApi.deleteDepartment(removing.item.id)
            else await adminApi.deleteStudyProgram(removing.item.id)
            toast(
              removing.kind === "department"
                ? `Departemen ${removing.item.code} dihapus.`
                : `${removing.item.label} dihapus.`,
            )
            reload()
          }}
          onClose={() => setRemoving(null)}
        />
      )}
      <BulkDeleteDialog<Department | StudyProgram>
        items={bulk?.items ?? null}
        noun={bulk?.kind === "department" ? "departemen" : "program studi"}
        nameOf={(item) => ("label" in item ? item.label : `${item.code} · ${item.name}`)}
        consequences={[
          "Data terpilih dihapus permanen.",
          bulk?.kind === "department"
            ? "Departemen yang masih memiliki program studi atau dosen tidak dihapus dan akan dilaporkan."
            : "Program studi yang masih dipakai mahasiswa tidak dihapus dan akan dilaporkan.",
        ]}
        run={(items, progress) =>
          deleteEach(
            items,
            (item) => ("label" in item ? item.label : item.code),
            (item) => ("label" in item ? adminApi.deleteStudyProgram(item.id) : adminApi.deleteDepartment(item.id)),
            progress,
          )
        }
        onClose={() => setBulk(null)}
        onDone={(outcome) => {
          if (outcome.deleted > 0)
            toast(`${outcome.deleted} ${bulk?.kind === "department" ? "departemen" : "program studi"} dihapus.`)
          departmentSelection.clear()
          programSelection.clear()
          reload()
        }}
      />
    </Page>
  )
}
