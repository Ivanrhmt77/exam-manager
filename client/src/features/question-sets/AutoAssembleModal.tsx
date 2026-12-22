import { useEffect, useState } from "react"
import { ArrowLeft, Loader2, Plus, Shuffle, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { getApiErrorMessage } from "@/lib/api"
import { cn } from "@/lib/utils"
import Alert from "@/shared/Alert"
import Badge from "@/shared/Badge"
import Modal, { ModalBody, ModalFooter } from "@/shared/Modal"
import SelectField from "@/shared/SelectField"
import { DIFFICULTY_LABELS, QUESTION_TYPE_LABELS, QUESTION_TYPE_TONES, toOptions } from "@/features/questions/questions"
import { questionSetsApi } from "@/features/question-sets/api"
import {
  MAX_RULES,
  countError,
  emptyRule,
  formatPercent,
  formatPoints,
  itemFromBank,
  parsePoints,
  pointsError,
  rowsFromRules,
  rowsToRules,
  rowsValid,
  type AssembledQuestion,
  type AssemblyRule,
  type EditorItem,
  type RuleRow,
} from "@/features/question-sets/questionSets"
import MathText from "@/shared/MathText"

type Choice = { value: string; label: string }

type AutoAssembleModalProps = {
  open: boolean
  setId: string
  topics: Choice[]
  initialRules: AssemblyRule[] | null
  hasItems: boolean
  onClose: () => void
  onApply: (items: EditorItem[], rules: AssemblyRule[]) => void
}

export default function AutoAssembleModal({
  open,
  setId,
  topics,
  initialRules,
  hasItems,
  onClose,
  onApply,
}: AutoAssembleModalProps) {
  const [rows, setRows] = useState<RuleRow[]>([])
  const [available, setAvailable] = useState<number[] | null>(null)
  const [proposal, setProposal] = useState<AssembledQuestion[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  const valid = rowsValid(rows)
  const rulesKey = valid ? JSON.stringify(rowsToRules(rows)) : ""

  useEffect(() => {
    if (!open) return
    setRows(rowsFromRules(initialRules))
    setProposal(null)
    setError(null)
    setAvailable(null)
  }, [open, initialRules])

  useEffect(() => {
    if (!open || !rulesKey) return
    let active = true
    const timer = setTimeout(() => {
      questionSetsApi
        .assemble(setId, JSON.parse(rulesKey), true)
        .then((result) => active && setAvailable(result.available))
        .catch(() => active && setAvailable(null))
    }, 300)
    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [open, setId, rulesKey])

  const update = (key: string, patch: Partial<RuleRow>) => {
    setRows((current) => current.map((row) => (row.key === key ? { ...row, ...patch } : row)))
    setAvailable(null)
  }

  const remove = (key: string) => {
    setRows((current) => current.filter((row) => row.key !== key))
    setAvailable(null)
  }

  const requested = rows.reduce((sum, row) => sum + (countError(row.count) ? 0 : Number(row.count)), 0)
  const requestedPoints = rows.reduce(
    (sum, row) =>
      sum + (countError(row.count) || pointsError(row.points) ? 0 : Number(row.count) * parsePoints(row.points)),
    0,
  )
  const shortage = available !== null && rows.some((row, index) => Number(row.count) > (available[index] ?? 0))

  const assemble = async () => {
    if (!valid) return
    setPending(true)
    setError(null)
    try {
      const result = await questionSetsApi.assemble(setId, rowsToRules(rows), false)
      setAvailable(result.available)
      setProposal(result.items)
    } catch (err) {
      setError(getApiErrorMessage(err))
    } finally {
      setPending(false)
    }
  }

  const apply = () => {
    if (!proposal) return
    onApply(
      proposal.map((item) => itemFromBank(item, item.points)),
      rowsToRules(rows),
    )
  }

  const proposalTotal = proposal?.reduce((sum, item) => sum + parsePoints(item.points), 0) ?? 0
  const usedCount = proposal?.filter((item) => item.used).length ?? 0

  return (
    <Modal
      open={open}
      onClose={() => !pending && onClose()}
      title="Susun soal otomatis"
      description="Tentukan jumlah soal per baris. Soal dipilih acak dari bank soal, diutamakan yang belum dipakai di paket lain."
      size="lg"
    >
      {proposal ? (
        <ModalBody>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 type-caption text-fg-secondary">
            <span>{proposal.length} soal</span>
            <span>Total bobot {formatPoints(proposalTotal)}</span>
            {usedCount > 0 && <Badge tone="warning">{usedCount} soal sudah ada di paket soal lain</Badge>}
          </div>
          <ol className="divide-y divide-line-subtle rounded-lg border border-line">
            {proposal.map((item, index) => (
              <li key={item.question_id} className="flex items-start gap-3 px-4 py-3">
                <span className="w-6 shrink-0 type-label text-fg-muted tabular-nums">{index + 1}.</span>
                <div className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-1.5">
                    <Badge tone={QUESTION_TYPE_TONES[item.question_type]}>
                      {QUESTION_TYPE_LABELS[item.question_type]}
                    </Badge>
                    <Badge>{DIFFICULTY_LABELS[item.difficulty]}</Badge>
                    {item.used && <Badge tone="warning">ada di paket lain</Badge>}
                  </span>
                  <p className="mt-1.5 line-clamp-2 type-body whitespace-pre-line text-fg">
                    <MathText text={item.question_text} />
                  </p>
                  <p className="mt-1 type-caption text-fg-muted">Topik: {item.topic_name ?? "-"}</p>
                </div>
                <span className="shrink-0 type-caption text-fg-secondary tabular-nums">
                  {formatPoints(item.points)} ({formatPercent(parsePoints(item.points), proposalTotal)})
                </span>
              </li>
            ))}
          </ol>
          {hasItems && (
            <Alert variant="warning">
              Usulan ini mengganti seluruh daftar soal. Perubahan tersimpan setelah Anda menekan Simpan daftar soal.
            </Alert>
          )}
          {error && <Alert variant="error">{error}</Alert>}
        </ModalBody>
      ) : (
        <ModalBody>
          <div className="space-y-3">
            {rows.map((row, index) => {
              const count = available?.[index]
              const short = count !== undefined && !countError(row.count) && Number(row.count) > count
              return (
                <div key={row.key} className="rounded-lg border border-line p-3">
                  <div className="grid gap-2 sm:grid-cols-[1.4fr_1fr_1fr]">
                    <SelectField
                      id={`${row.key}-topic`}
                      aria-label={`Topik baris ${index + 1}`}
                      placeholder="Semua topik"
                      options={topics}
                      value={row.topic_id}
                      onChange={(event) => update(row.key, { topic_id: event.target.value })}
                      disabled={pending}
                    />
                    <SelectField
                      id={`${row.key}-type`}
                      aria-label={`Tipe soal baris ${index + 1}`}
                      options={toOptions(QUESTION_TYPE_LABELS)}
                      value={row.question_type}
                      onChange={(event) =>
                        update(row.key, { question_type: event.target.value as RuleRow["question_type"] })
                      }
                      disabled={pending}
                    />
                    <SelectField
                      id={`${row.key}-difficulty`}
                      aria-label={`Tingkat kesulitan baris ${index + 1}`}
                      placeholder="Semua tingkat"
                      options={toOptions(DIFFICULTY_LABELS)}
                      value={row.difficulty}
                      onChange={(event) => update(row.key, { difficulty: event.target.value as RuleRow["difficulty"] })}
                      disabled={pending}
                    />
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <label className="flex items-center gap-2 type-caption text-fg-secondary">
                      Jumlah
                      <Input
                        type="number"
                        min={1}
                        max={100}
                        value={row.count}
                        onChange={(event) => update(row.key, { count: event.target.value })}
                        aria-invalid={Boolean(countError(row.count))}
                        className="h-9 w-20 text-sm"
                        disabled={pending}
                      />
                    </label>
                    <label className="flex items-center gap-2 type-caption text-fg-secondary">
                      Bobot per soal
                      <Input
                        inputMode="decimal"
                        value={row.points}
                        onChange={(event) => update(row.key, { points: event.target.value })}
                        aria-invalid={Boolean(pointsError(row.points))}
                        className="h-9 w-20 text-sm"
                        disabled={pending}
                      />
                    </label>
                    <span
                      className={cn("type-caption tabular-nums", short ? "text-danger-600" : "text-fg-muted")}
                      aria-live="polite"
                    >
                      {count === undefined ? "" : `Tersedia: ${count}`}
                    </span>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      className="ml-auto"
                      onClick={() => remove(row.key)}
                      disabled={pending || rows.length === 1}
                      aria-label={`Hapus baris ${index + 1}`}
                      title="Hapus baris"
                    >
                      <Trash2 className="text-danger-600" aria-hidden="true" />
                    </Button>
                  </div>
                  {(countError(row.count) || pointsError(row.points)) && (
                    <p className="mt-1.5 type-caption text-danger-600">
                      {countError(row.count) ?? pointsError(row.points)}
                    </p>
                  )}
                </div>
              )
            })}
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Button
              variant="outline"
              onClick={() => setRows((current) => [...current, emptyRule()])}
              disabled={pending || rows.length >= MAX_RULES}
            >
              <Plus aria-hidden="true" />
              Tambah baris
            </Button>
            <span className="type-caption text-fg-secondary tabular-nums">
              Total {requested} soal · bobot {formatPoints(requestedPoints)}
            </span>
          </div>
          {shortage && (
            <Alert variant="warning">
              Soal di bank soal tidak cukup untuk baris bertanda merah. Kurangi jumlah atau ubah filter.
            </Alert>
          )}
          <p className="type-caption text-fg-muted">
            Satu soal hanya dipakai sekali. Bila beberapa baris tumpang tindih, jumlah tersedia bisa lebih kecil dari
            yang ditampilkan.
          </p>
          {error && <Alert variant="error">{error}</Alert>}
        </ModalBody>
      )}
      <ModalFooter>
        {proposal ? (
          <>
            <Button variant="outline" className="mr-auto" onClick={() => setProposal(null)} disabled={pending}>
              <ArrowLeft aria-hidden="true" />
              Ubah distribusi
            </Button>
            <Button variant="outline" onClick={assemble} disabled={pending}>
              {pending ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Shuffle aria-hidden="true" />}
              Acak ulang
            </Button>
            <Button onClick={apply} disabled={pending}>
              Pakai usulan
            </Button>
          </>
        ) : (
          <>
            <Button variant="outline" onClick={onClose} disabled={pending}>
              Batal
            </Button>
            <Button onClick={assemble} disabled={pending || !valid || shortage}>
              {pending && <Loader2 className="animate-spin" aria-hidden="true" />}
              Susun
            </Button>
          </>
        )}
      </ModalFooter>
    </Modal>
  )
}
