import { useMemo, useState } from "react"
import { Building2, GraduationCap, Pencil, Plus, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { useAsync } from "@/lib/useAsync"
import ConfirmDialog from "@/shared/ConfirmDialog"
import { EmptyState, ErrorState, LoadingRows } from "@/shared/DataState"
import PageHeader from "@/shared/PageHeader"
import SelectField from "@/shared/SelectField"
import { Panel, PanelToolbar, Table, Td, Th, Tr } from "@/shared/Table"
import { useToast } from "@/shared/Toast"
import { LEVEL_LABELS, type Department, type StudyProgram } from "@/shared/academic"
import { adminApi } from "@/features/admin/api"
import { DepartmentFormModal, StudyProgramFormModal } from "@/features/admin/StudyProgramFormModals"

type Editing<T> = { open: boolean; item: T | null }
type Removing = { kind: "department"; item: Department } | { kind: "program"; item: StudyProgram }

function RowActions({ label, onEdit, onDelete }: { label: string; onEdit: () => void; onDelete: () => void }) {
  return (
    <div className="flex justify-end gap-1">
      <Button variant="ghost" size="icon-sm" onClick={onEdit} aria-label={`Ubah ${label}`} title="Ubah">
        <Pencil aria-hidden="true" />
      </Button>
      <Button variant="ghost-danger" size="icon-sm" onClick={onDelete} aria-label={`Hapus ${label}`} title="Hapus">
        <Trash2 aria-hidden="true" />
      </Button>
    </div>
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

  const reload = () => {
    departments.reload()
    programs.reload()
  }
  const filteredPrograms = useMemo(
    () => (programs.data ?? []).filter((item) => !departmentFilter || item.department.id === departmentFilter),
    [programs.data, departmentFilter],
  )
  const departmentOptions = (departments.data ?? []).map((item) => ({ value: item.id, label: item.code }))

  const removeCopy =
    removing &&
    (removing.kind === "department"
      ? {
          title: "Hapus departemen?",
          description: `${removing.item.code} · ${removing.item.name} akan dihapus. Departemen yang masih memiliki program studi atau dosen tidak dapat dihapus.`,
        }
      : {
          title: "Hapus program studi?",
          description: `${removing.item.label} akan dihapus. Program studi yang masih dipakai mahasiswa tidak dapat dihapus.`,
        })

  return (
    <div className="space-y-5 p-6">
      <PageHeader
        title="Program Studi"
        description="Departemen dan program studi yang dipakai pada data dosen dan mahasiswa. Program studi kelas mengikuti pesertanya."
      />

      <Panel>
        <PanelToolbar>
          <h2 className="flex-1 type-title-sm text-neutral-900">Departemen</h2>
          <Button variant="outline" onClick={() => setDepartmentForm({ open: true, item: null })}>
            <Plus aria-hidden="true" />
            Tambah departemen
          </Button>
        </PanelToolbar>
        {departments.loading && !departments.data ? (
          <LoadingRows rows={2} />
        ) : departments.error ? (
          <ErrorState error={departments.error} onRetry={departments.reload} />
        ) : (departments.data ?? []).length === 0 ? (
          <EmptyState icon={Building2} title="Belum ada departemen" description="Tambahkan departemen sebelum program studi." />
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Kode</Th>
                <Th>Nama</Th>
                <Th>Program studi</Th>
                <Th className="text-right">Aksi</Th>
              </tr>
            </thead>
            <tbody>
              {(departments.data ?? []).map((item) => (
                <Tr key={item.id}>
                  <Td className="type-code text-neutral-900">{item.code}</Td>
                  <Td className="font-medium text-neutral-900">{item.name}</Td>
                  <Td className="tabular-nums">{item.study_program_count}</Td>
                  <Td>
                    <RowActions
                      label={item.name}
                      onEdit={() => setDepartmentForm({ open: true, item })}
                      onDelete={() => setRemoving({ kind: "department", item })}
                    />
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        )}
      </Panel>

      <Panel>
        <PanelToolbar>
          <h2 className="flex-1 type-title-sm text-neutral-900">Program studi</h2>
          <div className="w-44">
            <SelectField
              id="program-department-filter"
              aria-label="Filter departemen"
              placeholder="Semua departemen"
              options={departmentOptions}
              value={departmentFilter}
              onChange={(event) => setDepartmentFilter(event.target.value)}
            />
          </div>
          <Button
            variant="outline"
            onClick={() => setProgramForm({ open: true, item: null })}
            disabled={(departments.data ?? []).length === 0}
          >
            <Plus aria-hidden="true" />
            Tambah program studi
          </Button>
        </PanelToolbar>
        {programs.loading && !programs.data ? (
          <LoadingRows rows={4} />
        ) : programs.error ? (
          <ErrorState error={programs.error} onRetry={programs.reload} />
        ) : filteredPrograms.length === 0 ? (
          <EmptyState
            icon={GraduationCap}
            title={programs.data?.length ? "Tidak ada hasil" : "Belum ada program studi"}
            description={programs.data?.length ? "Ubah filter departemen." : "Tambahkan program studi, mis. S.Tr. Teknik Informatika."}
          />
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Jenjang</Th>
                <Th>Program studi</Th>
                <Th>Departemen</Th>
                <Th>Mahasiswa</Th>
                <Th className="text-right">Aksi</Th>
              </tr>
            </thead>
            <tbody>
              {filteredPrograms.map((item) => (
                <Tr key={item.id}>
                  <Td>{LEVEL_LABELS[item.level]}</Td>
                  <Td className="font-medium text-neutral-900">{item.name}</Td>
                  <Td title={item.department.name}>{item.department.code}</Td>
                  <Td className="tabular-nums">{item.student_count}</Td>
                  <Td>
                    <RowActions
                      label={item.label}
                      onEdit={() => setProgramForm({ open: true, item })}
                      onDelete={() => setRemoving({ kind: "program", item })}
                    />
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>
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
      {removing && removeCopy && (
        <ConfirmDialog
          open
          title={removeCopy.title}
          description={removeCopy.description}
          confirmLabel="Hapus"
          onConfirm={async () => {
            if (removing.kind === "department") await adminApi.deleteDepartment(removing.item.id)
            else await adminApi.deleteStudyProgram(removing.item.id)
            toast(removing.kind === "department" ? `Departemen ${removing.item.code} dihapus.` : `${removing.item.label} dihapus.`)
            reload()
          }}
          onClose={() => setRemoving(null)}
        />
      )}
    </div>
  )
}
