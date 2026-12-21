import { useEffect, useMemo, useState } from "react"
import { Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { getApiErrorMessage } from "@/lib/api"
import { matchesQuery } from "@/lib/pagination"
import { useAsync } from "@/lib/useAsync"
import Alert from "@/shared/Alert"
import Modal, { ModalBody, ModalFooter } from "@/shared/Modal"
import SearchInput from "@/shared/SearchInput"
import { parseNrpList } from "@/shared/academic"
import { cn } from "@/lib/utils"
import { adminApi, type AddStudentsResult } from "@/features/admin/api"

type AddStudentsModalProps = {
  open: boolean
  classId: string
  enrolledIds: Set<string>
  onClose: () => void
  onAdded: (result: AddStudentsResult) => void
}

type Mode = "pick" | "paste"

export default function AddStudentsModal({ open, classId, enrolledIds, onClose, onAdded }: AddStudentsModalProps) {
  const students = useAsync(() => (open ? adminApi.users("student") : Promise.resolve([])), [open])
  const [mode, setMode] = useState<Mode>("pick")
  const [query, setQuery] = useState("")
  const [picked, setPicked] = useState<Set<string>>(new Set())
  const [text, setText] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!open) return
    setMode("pick")
    setQuery("")
    setPicked(new Set())
    setText("")
    setError(null)
  }, [open])

  const candidates = useMemo(
    () =>
      (students.data ?? [])
        .filter((user) => user.nrp && !enrolledIds.has(user.id))
        .filter((user) => matchesQuery(query, user.name, user.nrp, user.study_program?.label ?? ""))
        .sort((a, b) => (a.nrp ?? "").localeCompare(b.nrp ?? "")),
    [students.data, enrolledIds, query],
  )
  const nrps = mode === "pick" ? Array.from(picked) : parseNrpList(text)

  const toggle = (nrp: string) =>
    setPicked((current) => {
      const next = new Set(current)
      if (next.has(nrp)) next.delete(nrp)
      else next.add(nrp)
      return next
    })

  const submit = async () => {
    if (nrps.length === 0) return
    setSaving(true)
    setError(null)
    try {
      onAdded(await adminApi.addStudents(classId, nrps))
    } catch (err) {
      setError(getApiErrorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal open={open} onClose={() => !saving && onClose()} title="Tambah peserta" size="lg">
      <ModalBody>
        <div className="inline-flex self-start rounded-lg bg-neutral-100 p-1" role="tablist">
          {(
            [
              ["pick", "Pilih mahasiswa"],
              ["paste", "Tempel daftar NRP"],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              role="tab"
              aria-selected={mode === value}
              onClick={() => setMode(value)}
              className={cn(
                "rounded-md px-3 py-1.5 type-label-md transition-colors",
                mode === value ? "bg-white text-neutral-900 shadow-sm" : "text-neutral-500 hover:text-neutral-800",
              )}
            >
              {label}
            </button>
          ))}
        </div>
        {error && <Alert variant="error">{error}</Alert>}
        {mode === "pick" ? (
          <div className="flex flex-col gap-3">
            <SearchInput value={query} onChange={setQuery} placeholder="Cari nama, NRP, atau program studi" />
            <div className="max-h-72 overflow-y-auto rounded-xl border border-neutral-200">
              {students.loading && !students.data ? (
                <p className="px-4 py-6 text-center type-body-md text-neutral-500">Memuat mahasiswa…</p>
              ) : students.error ? (
                <p className="px-4 py-6 text-center type-body-md text-danger-600">{getApiErrorMessage(students.error)}</p>
              ) : candidates.length === 0 ? (
                <p className="px-4 py-6 text-center type-body-md text-neutral-500">
                  {query ? "Tidak ada mahasiswa yang cocok." : "Semua mahasiswa sudah terdaftar di kelas ini."}
                </p>
              ) : (
                <ul className="divide-y divide-neutral-100">
                  {candidates.map((user) => (
                    <li key={user.id}>
                      <label className="flex cursor-pointer items-center gap-3 px-4 py-2.5 hover:bg-neutral-50">
                        <input
                          type="checkbox"
                          className="size-4 accent-primary-600"
                          checked={picked.has(user.nrp!)}
                          onChange={() => toggle(user.nrp!)}
                        />
                        <span className="w-28 type-body-md text-neutral-500 tabular-nums">{user.nrp}</span>
                        <span className="flex-1 type-body-md text-neutral-900">{user.name}</span>
                        <span className="type-body-sm text-neutral-500">
                          {user.study_program?.label ?? "Tanpa prodi"}
                        </span>
                        {!user.is_active && <span className="type-body-sm text-neutral-400">Nonaktif</span>}
                      </label>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            <Label htmlFor="nrp-list" className="type-label-md text-neutral-700">
              Daftar NRP
            </Label>
            <textarea
              id="nrp-list"
              rows={8}
              value={text}
              onChange={(event) => setText(event.target.value)}
              placeholder={"3123600001\n3123600002\n3123600003"}
              className="w-full rounded-md border border-input px-3 py-2 font-mono text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
            />
            <p className="type-body-sm text-neutral-500">
              Pisahkan dengan baris baru, spasi, koma, atau titik koma. NRP yang tidak ditemukan atau sudah terdaftar akan
              dilaporkan setelah disimpan.
            </p>
          </div>
        )}
      </ModalBody>
      <ModalFooter>
        <Button type="button" variant="outline" onClick={onClose} disabled={saving}>
          Batal
        </Button>
        <Button onClick={submit} disabled={saving || nrps.length === 0}>
          {saving && <Loader2 className="animate-spin" aria-hidden="true" />}
          Tambah {nrps.length > 0 ? `${nrps.length} peserta` : "peserta"}
        </Button>
      </ModalFooter>
    </Modal>
  )
}
