import { useState } from "react"
import { ListChecks, Loader2, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { getApiErrorMessage } from "@/lib/api"
import Alert from "@/shared/Alert"
import { CONFIRM_PHRASE, DangerNotice, PhraseInput } from "@/shared/ConfirmDialog"
import Modal, { ModalBody, ModalFooter } from "@/shared/Modal"
import { Td, Th } from "@/shared/Table"

export const PHRASE_THRESHOLD = 5
const PREVIEW_LIMIT = 5

type Identified = { id: string }

export function useSelection<T extends Identified>(items: T[], selectable: (item: T) => boolean = () => true) {
  const [ids, setIds] = useState<Set<string>>(new Set())
  const [active, setActive] = useState(false)
  const available = items.filter(selectable)
  const selected = active ? available.filter((item) => ids.has(item.id)) : []
  const allSelected = available.length > 0 && selected.length === available.length

  return {
    active,
    available: available.length,
    start: () => setActive(true),
    selected,
    count: selected.length,
    allSelected,
    someSelected: selected.length > 0 && !allSelected,
    canSelect: (item: Identified) => available.some((entry) => entry.id === item.id),
    isSelected: (id: string) => ids.has(id),
    toggle: (id: string) =>
      setIds((current) => {
        const next = new Set(current)
        if (next.has(id)) next.delete(id)
        else next.add(id)
        return next
      }),
    toggleAll: () => setIds(allSelected ? new Set() : new Set(available.map((item) => item.id))),
    clear: () => {
      setIds(new Set())
      setActive(false)
    },
  }
}

type CheckboxProps = {
  checked: boolean
  indeterminate?: boolean
  disabled?: boolean
  label: string
  onChange: () => void
}

export function SelectCheckbox({ checked, indeterminate, disabled, label, onChange }: CheckboxProps) {
  return (
    <input
      type="checkbox"
      aria-label={label}
      className="size-4 cursor-pointer rounded accent-primary-600 disabled:cursor-not-allowed disabled:opacity-40"
      checked={checked}
      disabled={disabled}
      ref={(node) => {
        if (node) node.indeterminate = Boolean(indeterminate)
      }}
      onChange={onChange}
      onClick={(event) => event.stopPropagation()}
    />
  )
}

type Selection = ReturnType<typeof useSelection<Identified>>

export function SelectAllCell({ selection, label }: { selection: Selection; label: string }) {
  if (!selection.active) return null
  return (
    <Th className="w-10 pr-0" data-select="">
      <SelectCheckbox
        label={label}
        checked={selection.allSelected}
        indeterminate={selection.someSelected}
        onChange={selection.toggleAll}
      />
    </Th>
  )
}

export function SelectCell<T extends Identified>({
  selection,
  item,
  label,
}: {
  selection: Selection
  item: T
  label: string
}) {
  if (!selection.active) return null
  return (
    <Td className="w-10 pr-0" data-select="">
      <SelectCheckbox
        label={label}
        checked={selection.isSelected(item.id)}
        disabled={!selection.canSelect(item)}
        onChange={() => selection.toggle(item.id)}
      />
    </Td>
  )
}

export function SelectionControls({
  selection,
  onDelete,
  deleteLabel = "Hapus",
}: {
  selection: Selection
  onDelete: () => void
  deleteLabel?: string
}) {
  if (!selection.active)
    return (
      <Button variant="outline" onClick={selection.start} disabled={selection.available === 0}>
        <ListChecks aria-hidden="true" />
        Pilih
      </Button>
    )
  return (
    <div className="flex animate-fade-in items-center gap-2" role="group" aria-label="Aksi untuk data terpilih">
      <span className="type-label whitespace-nowrap text-fg-secondary tabular-nums">{selection.count} dipilih</span>
      <Button
        onClick={onDelete}
        disabled={selection.count === 0}
        className="bg-danger-600 text-white hover:bg-danger-700"
      >
        <Trash2 aria-hidden="true" />
        {deleteLabel}
      </Button>
      <Button variant="outline" onClick={selection.clear}>
        Batal
      </Button>
    </div>
  )
}

export type BulkFailure = { name: string; message: string }
export type BulkOutcome = { deleted: number; failed: BulkFailure[] }

export async function deleteEach<T>(
  items: T[],
  nameOf: (item: T) => string,
  remove: (item: T) => Promise<unknown>,
  progress: (done: number) => void,
): Promise<BulkOutcome> {
  const failed: BulkFailure[] = []
  let deleted = 0
  for (const [index, item] of items.entries()) {
    try {
      await remove(item)
      deleted += 1
    } catch (error) {
      failed.push({ name: nameOf(item), message: getApiErrorMessage(error) })
    }
    progress(index + 1)
  }
  return { deleted, failed }
}

type BulkDeleteDialogProps<T> = {
  items: T[] | null
  noun: string
  nameOf: (item: T) => string
  consequences?: string[]
  requirePhrase?: boolean
  verb?: { label: string; running: string; done: string }
  run: (items: T[], progress: (done: number) => void) => Promise<BulkOutcome>
  onClose: () => void
  onDone: (outcome: BulkOutcome) => void
}

export function BulkDeleteDialog<T>({
  items,
  noun,
  nameOf,
  consequences,
  requirePhrase,
  verb = { label: "Hapus", running: "Menghapus", done: "terhapus" },
  run,
  onClose,
  onDone,
}: BulkDeleteDialogProps<T>) {
  const [phrase, setPhrase] = useState("")
  const [done, setDone] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [failures, setFailures] = useState<BulkFailure[] | null>(null)
  const list = items ?? []
  const running = done !== null && failures === null
  const needsPhrase = requirePhrase ?? list.length >= PHRASE_THRESHOLD
  const blocked = needsPhrase && phrase.trim().toUpperCase() !== CONFIRM_PHRASE

  const reset = () => {
    setPhrase("")
    setDone(null)
    setError(null)
    setFailures(null)
  }

  const close = () => {
    if (running) return
    reset()
    onClose()
  }

  const confirm = async () => {
    setError(null)
    setDone(0)
    try {
      const outcome = await run(list, setDone)
      onDone(outcome)
      if (outcome.failed.length > 0) {
        setFailures(outcome.failed)
        return
      }
      reset()
      onClose()
    } catch (err) {
      setError(getApiErrorMessage(err))
      setDone(null)
    }
  }

  if (failures) {
    return (
      <Modal open onClose={close} title={`Sebagian ${noun} gagal diproses`}>
        <ModalBody>
          <p className="type-body text-fg-secondary">
            {list.length - failures.length} dari {list.length} {noun} {verb.done}. {failures.length} {noun} berikut
            gagal:
          </p>
          <ul className="divide-y divide-line-subtle rounded-lg border border-line">
            {failures.map((failure) => (
              <li key={failure.name} className="space-y-0.5 px-3 py-2.5">
                <p className="type-label text-fg">{failure.name}</p>
                <p className="type-caption text-danger-700">{failure.message}</p>
              </li>
            ))}
          </ul>
        </ModalBody>
        <ModalFooter>
          <Button onClick={close}>Tutup</Button>
        </ModalFooter>
      </Modal>
    )
  }

  const preview = list.slice(0, PREVIEW_LIMIT)
  return (
    <Modal open={items !== null} onClose={close} title={`${verb.label} ${list.length} ${noun}?`}>
      <ModalBody>
        <ul className="space-y-1 type-body text-fg-secondary">
          {preview.map((item, index) => (
            <li key={index} className="truncate">
              • {nameOf(item)}
            </li>
          ))}
          {list.length > preview.length && (
            <li className="type-caption text-fg-muted">dan {list.length - preview.length} lainnya</li>
          )}
        </ul>
        <DangerNotice consequences={consequences ?? [`${list.length} ${noun} terpilih dihapus permanen.`]} />
        {needsPhrase && <PhraseInput value={phrase} onChange={setPhrase} disabled={running} />}
        {error && <Alert variant="error">{error}</Alert>}
      </ModalBody>
      <ModalFooter>
        <Button variant="outline" onClick={close} disabled={running}>
          Batal
        </Button>
        <Button
          onClick={confirm}
          disabled={running || blocked}
          className="bg-danger-600 text-white hover:bg-danger-700"
        >
          {running && <Loader2 className="animate-spin" aria-hidden="true" />}
          {running ? `${verb.running} ${done} dari ${list.length}…` : `${verb.label} ${list.length} ${noun}`}
        </Button>
      </ModalFooter>
    </Modal>
  )
}
