import { useMemo, useState } from "react"
import { FileUp, KeyRound, Pencil, Plus, Power, Trash2, UserX } from "lucide-react"
import { Button } from "@/components/ui/button"
import type { User } from "@/lib/auth"
import { matchesQuery, paginate } from "@/lib/pagination"
import { useAsync } from "@/lib/useAsync"
import Badge from "@/shared/Badge"
import ConfirmDialog from "@/shared/ConfirmDialog"
import { EmptyState, ErrorState, LoadingRows } from "@/shared/DataState"
import PageHeader from "@/shared/PageHeader"
import Pagination from "@/shared/Pagination"
import SearchInput from "@/shared/SearchInput"
import SelectField from "@/shared/SelectField"
import { Panel, PanelToolbar, Table, Td, Th, Tr } from "@/shared/Table"
import { useToast } from "@/shared/Toast"
import { adminApi, type ManagedRole } from "@/features/admin/api"
import { UserImportModal } from "@/features/admin/EntityImportModals"
import { UNIT_LABEL } from "@/features/admin/importers"
import UserFormModal from "@/features/admin/UserFormModal"

type Action = { kind: "toggle" | "reset" | "delete"; user: User }

const STATUS_OPTIONS = [
  { value: "active", label: "Aktif" },
  { value: "inactive", label: "Nonaktif" },
]

const COPY: Record<ManagedRole, { title: string; description: string; noun: string; idLabel: string }> = {
  lecturer: { title: "Dosen", description: "Kelola akun dosen.", noun: "dosen", idLabel: "NIP" },
  student: { title: "Mahasiswa", description: "Kelola akun mahasiswa.", noun: "mahasiswa", idLabel: "NRP" },
}

function identifierOf(user: User, role: ManagedRole) {
  return (role === "lecturer" ? user.nip : user.nrp) ?? "-"
}

function unitOf(user: User, role: ManagedRole) {
  return role === "lecturer"
    ? user.department && { id: user.department.id, label: user.department.code, title: user.department.name }
    : user.study_program && { id: user.study_program.id, label: user.study_program.label, title: user.study_program.department.name }
}

export default function UsersPage({ role }: { role: ManagedRole }) {
  const copy = COPY[role]
  const toast = useToast()
  const { data, error, loading, reload } = useAsync(() => adminApi.users(role), [role])
  const [query, setQuery] = useState("")
  const [status, setStatus] = useState("")
  const [unit, setUnit] = useState("")
  const [page, setPage] = useState(1)
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<User | null>(null)
  const [action, setAction] = useState<Action | null>(null)
  const [importOpen, setImportOpen] = useState(false)

  const filtered = useMemo(
    () =>
      (data ?? [])
        .filter((user) => matchesQuery(query, user.name, user.email, user.nip, user.nrp))
        .filter((user) => !status || (status === "active") === user.is_active)
        .filter((user) => !unit || unitOf(user, role)?.id === unit)
        .sort((a, b) => a.name.localeCompare(b.name, "id")),
    [data, query, status, unit, role],
  )
  const unitOptions = useMemo(() => {
    const options = new Map<string, string>()
    for (const user of data ?? []) {
      const value = unitOf(user, role)
      if (value) options.set(value.id, value.label)
    }
    return Array.from(options, ([value, label]) => ({ value, label })).sort((a, b) => a.label.localeCompare(b.label, "id"))
  }, [data, role])
  const view = paginate(filtered, page)

  const openForm = (user: User | null) => {
    setEditing(user)
    setFormOpen(true)
  }

  const runAction = async () => {
    if (!action) return
    const { kind, user } = action
    if (kind === "toggle") {
      await adminApi.updateUser(user.id, { is_active: !user.is_active })
      toast(user.is_active ? `Akun ${user.name} dinonaktifkan.` : `Akun ${user.name} diaktifkan.`)
    } else if (kind === "reset") {
      await adminApi.resetPassword(user.id)
      toast(`Password ${user.name} direset ke ${copy.idLabel}.`)
    } else {
      await adminApi.deleteUser(user.id)
      toast(`Akun ${user.name} dihapus.`)
    }
    reload()
  }

  const confirmCopy = action && {
    toggle: {
      title: action.user.is_active ? "Nonaktifkan akun?" : "Aktifkan akun?",
      description: action.user.is_active
        ? `${action.user.name} tidak dapat login dan sesi yang sedang berjalan langsung berakhir. Data tetap tersimpan.`
        : `${action.user.name} dapat login kembali.`,
      label: action.user.is_active ? "Nonaktifkan" : "Aktifkan",
      tone: action.user.is_active ? ("danger" as const) : ("primary" as const),
    },
    reset: {
      title: "Reset password?",
      description: `Password ${action.user.name} dikembalikan ke ${copy.idLabel} (${identifierOf(action.user, role)}) dan wajib diganti saat login berikutnya.`,
      label: "Reset password",
      tone: "primary" as const,
    },
    delete: {
      title: `Hapus ${copy.noun}?`,
      description: `Akun ${action.user.name} dan keikutsertaannya di mata kuliah/kelas akan dihapus permanen. Bila akun masih memiliki data, hapus akan ditolak; nonaktifkan saja.`,
      label: "Hapus",
      tone: "danger" as const,
    },
  }[action.kind]

  return (
    <div className="space-y-5 p-6">
      <PageHeader
        title={copy.title}
        description={copy.description}
        actions={
          <>
            <Button variant="outline" onClick={() => setImportOpen(true)}>
              <FileUp aria-hidden="true" />
              Impor dari file
            </Button>
            <Button onClick={() => openForm(null)}>
              <Plus aria-hidden="true" />
              Tambah {copy.noun}
            </Button>
          </>
        }
      />
      <Panel>
        <PanelToolbar>
          <SearchInput
            value={query}
            onChange={(value) => {
              setQuery(value)
              setPage(1)
            }}
            placeholder={`Cari nama, email, atau ${copy.idLabel}`}
          />
          <div className="w-56">
            <SelectField
              id="unit-filter"
              aria-label={`Filter ${UNIT_LABEL[role].toLowerCase()}`}
              placeholder={role === "lecturer" ? "Semua departemen" : "Semua program studi"}
              options={unitOptions}
              value={unit}
              onChange={(event) => {
                setUnit(event.target.value)
                setPage(1)
              }}
            />
          </div>
          <div className="w-40">
            <SelectField
              id="status-filter"
              aria-label="Filter status"
              placeholder="Semua status"
              options={STATUS_OPTIONS}
              value={status}
              onChange={(event) => {
                setStatus(event.target.value)
                setPage(1)
              }}
            />
          </div>
        </PanelToolbar>
        {loading && !data ? (
          <LoadingRows />
        ) : error ? (
          <ErrorState error={error} onRetry={reload} />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={UserX}
            title={data?.length ? "Tidak ada hasil" : `Belum ada ${copy.noun}`}
            description={data?.length ? "Ubah kata kunci atau filter pencarian." : `Tambahkan akun ${copy.noun} pertama.`}
          />
        ) : (
          <>
            <Table>
              <thead>
                <tr>
                  <Th>Nama</Th>
                  <Th>{copy.idLabel}</Th>
                  <Th>Email</Th>
                  <Th>{UNIT_LABEL[role]}</Th>
                  <Th>Status</Th>
                  <Th className="text-right">Aksi</Th>
                </tr>
              </thead>
              <tbody>
                {view.items.map((user) => (
                  <Tr key={user.id}>
                    <Td className="font-medium text-neutral-900">{user.name}</Td>
                    <Td className="tabular-nums">{identifierOf(user, role)}</Td>
                    <Td>{user.email}</Td>
                    <Td>
                      {unitOf(user, role) ? (
                        <span title={unitOf(user, role)!.title}>{unitOf(user, role)!.label}</span>
                      ) : (
                        <span className="text-neutral-400">Belum diisi</span>
                      )}
                    </Td>
                    <Td>
                      <div className="flex flex-wrap gap-1.5">
                        <Badge tone={user.is_active ? "success" : "neutral"}>{user.is_active ? "Aktif" : "Nonaktif"}</Badge>
                        {user.must_change_password && <Badge tone="warning">Belum ganti password</Badge>}
                      </div>
                    </Td>
                    <Td>
                      <div className="flex justify-end gap-1">
                        <Button variant="ghost" size="icon-sm" onClick={() => openForm(user)} aria-label={`Ubah ${user.name}`} title="Ubah">
                          <Pencil aria-hidden="true" />
                        </Button>
                        <Button variant="ghost" size="icon-sm" onClick={() => setAction({ kind: "reset", user })} aria-label={`Reset password ${user.name}`} title="Reset password">
                          <KeyRound aria-hidden="true" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          onClick={() => setAction({ kind: "toggle", user })}
                          aria-label={`${user.is_active ? "Nonaktifkan" : "Aktifkan"} ${user.name}`}
                          title={user.is_active ? "Nonaktifkan" : "Aktifkan"}
                        >
                          <Power aria-hidden="true" />
                        </Button>
                        <Button
                          variant="ghost-danger"
                          size="icon-sm"
                          onClick={() => setAction({ kind: "delete", user })}
                          aria-label={`Hapus ${user.name}`}
                          title="Hapus"
                        >
                          <Trash2 aria-hidden="true" />
                        </Button>
                      </div>
                    </Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
            <Pagination
              page={view.page}
              pages={view.pages}
              start={view.start}
              shown={view.items.length}
              total={filtered.length}
              onChange={setPage}
            />
          </>
        )}
      </Panel>

      <UserFormModal
        role={role}
        open={formOpen}
        user={editing}
        onClose={() => setFormOpen(false)}
        onSaved={(saved, created) => {
          setFormOpen(false)
          toast(created ? `Akun ${saved.name} ditambahkan.` : `Data ${saved.name} diperbarui.`)
          reload()
        }}
      />
      <UserImportModal
        role={role}
        open={importOpen}
        onClose={() => setImportOpen(false)}
        onImported={(created) => {
          if (created > 0) toast(`${created} ${copy.noun} diimpor.`)
          reload()
        }}
      />
      {confirmCopy && (
        <ConfirmDialog
          open={Boolean(action)}
          title={confirmCopy.title}
          description={confirmCopy.description}
          confirmLabel={confirmCopy.label}
          tone={confirmCopy.tone}
          onConfirm={runAction}
          onClose={() => setAction(null)}
        />
      )}
    </div>
  )
}
