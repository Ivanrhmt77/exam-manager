import { useEffect, useRef, useState } from "react"
import { useBlocker, useNavigate, useParams } from "react-router"
import { ArrowDown, ArrowUp, ClipboardList, Layers, Loader2, Pencil, Plus, Trash2, Wand2, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { getApiErrorMessage } from "@/lib/api"
import { useAsync } from "@/lib/useAsync"
import Alert from "@/shared/Alert"
import Badge from "@/shared/Badge"
import ConfirmDialog from "@/shared/ConfirmDialog"
import { EmptyState, ErrorState, LoadingRows } from "@/shared/DataState"
import Modal, { ModalBody, ModalFooter } from "@/shared/Modal"
import { Page } from "@/shared/Layout"
import PageHeader from "@/shared/PageHeader"
import { ActionMenu } from "@/shared/RowActions"
import SelectField from "@/shared/SelectField"
import { Panel, PanelToolbar } from "@/shared/Table"
import { useToast } from "@/shared/Toast"
import { toOptions } from "@/shared/academic"
import { useCourse } from "@/features/lecturer/CourseLayout"
import { useQuestionSources } from "@/features/questions/QuestionFormModal"
import { DIFFICULTY_LABELS, QUESTION_TYPE_LABELS, QUESTION_TYPE_TONES } from "@/features/questions/questions"
import ExamFormModal from "@/features/exams/ExamFormModal"
import type { Exam } from "@/features/exams/exams"
import { questionSetsApi } from "@/features/question-sets/api"
import AutoAssembleModal from "@/features/question-sets/AutoAssembleModal"
import QuestionPickerModal from "@/features/question-sets/QuestionPickerModal"
import QuestionSetFormModal from "@/features/question-sets/QuestionSetFormModal"
import {
  ORDER_LABELS,
  formatPercent,
  formatPoints,
  itemsFromSet,
  moveItem,
  orderItems,
  parsePoints,
  pointsError,
  sameItems,
  toPayload,
  totalPoints,
  type AssemblyRule,
  type EditorItem,
  type OrderMode,
  type QuestionSet,
} from "@/features/question-sets/questionSets"
import MathText from "@/shared/MathText"

const MAX_QUESTIONS = 200

type Dialog = "edit" | "delete" | "picker" | "assemble" | "exam" | null

export default function QuestionSetDetailPage() {
  const course = useCourse()
  const { setId = "" } = useParams()
  const navigate = useNavigate()
  const toast = useToast()
  const sources = useQuestionSources(course.id)
  const { data, error, loading, reload } = useAsync(() => questionSetsApi.get(setId), [setId])
  const [questionSet, setQuestionSet] = useState<QuestionSet | null>(null)
  const [items, setItems] = useState<EditorItem[]>([])
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [dialog, setDialog] = useState<Dialog>(null)
  const leaving = useRef(false)
  const listPath = `/courses/${course.id}/question-sets`

  useEffect(() => {
    if (!data) return
    setQuestionSet(data)
    setItems(itemsFromSet(data))
  }, [data])

  const baseline = questionSet ? itemsFromSet(questionSet) : []
  const dirty = questionSet !== null && !sameItems(items, baseline)
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      dirty && !leaving.current && currentLocation.pathname !== nextLocation.pathname,
  )

  useEffect(() => {
    if (!dirty) return
    const warn = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener("beforeunload", warn)
    return () => window.removeEventListener("beforeunload", warn)
  }, [dirty])

  if (!questionSet) {
    return (
      <Page>
        <PageHeader breadcrumbs={[{ label: "Paket Soal", to: listPath }]} title="Paket soal" />
        <Panel>{error && !loading ? <ErrorState error={error} onRetry={reload} /> : <LoadingRows rows={4} />}</Panel>
      </Page>
    )
  }

  const total = totalPoints(items)
  const invalid = items.some((item) => pointsError(item.points))
  const tooMany = items.length > MAX_QUESTIONS

  const replaceSet = (next: QuestionSet, resetItems: boolean) => {
    setQuestionSet(next)
    if (resetItems) setItems(itemsFromSet(next))
  }

  const save = async () => {
    if (invalid || tooMany) return
    setSaving(true)
    setSaveError(null)
    try {
      replaceSet(await questionSetsApi.setItems(questionSet.id, toPayload(items)), true)
      toast("Daftar soal disimpan.")
    } catch (err) {
      setSaveError(getApiErrorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  const updatePoints = (questionId: string, points: string) =>
    setItems((current) => current.map((item) => (item.question_id === questionId ? { ...item, points } : item)))

  const addItems = (added: EditorItem[]) => {
    setItems((current) => [...current, ...added])
    setDialog(null)
    toast(`${added.length} soal ditambahkan. Simpan untuk menerapkan.`)
  }

  const applyAssembly = (assembled: EditorItem[], rules: AssemblyRule[]) => {
    setItems(assembled)
    setQuestionSet({ ...questionSet, assembly_rules: rules })
    setDialog(null)
    toast("Usulan soal dipakai. Simpan untuk menerapkan.")
  }

  const reorder = (mode: OrderMode) => setItems((current) => orderItems(current, mode))

  const remove = async () => {
    await questionSetsApi.remove(questionSet.id)
    leaving.current = true
    toast("Paket soal dihapus.")
    navigate(listPath, { replace: true })
  }

  const examCreated = (exam: Exam) => {
    setDialog(null)
    toast("Ujian dibuat dari paket soal.")
    navigate(`/courses/${course.id}/exams/${exam.id}`)
  }

  const canUse = !dirty && questionSet.items.length > 0

  return (
    <Page className="pb-24 lg:pb-24">
      <PageHeader
        breadcrumbs={[{ label: "Paket Soal", to: listPath }]}
        title={questionSet.title}
        meta={<span className="type-caption text-fg-muted">Dipakai {questionSet.exam_count} ujian</span>}
        description={questionSet.description}
        actions={
          <>
            <Button
              onClick={() => setDialog("exam")}
              disabled={!canUse}
              title={
                dirty ? "Simpan daftar soal terlebih dahulu" : !canUse ? "Tambahkan soal terlebih dahulu" : undefined
              }
            >
              <ClipboardList aria-hidden="true" />
              Pakai untuk ujian
            </Button>
            <Button variant="outline" onClick={() => setDialog("edit")}>
              <Pencil aria-hidden="true" />
              Ubah
            </Button>
            <ActionMenu
              label="Aksi lain untuk paket soal"
              triggerLabel="Lainnya"
              actions={[{ label: "Hapus paket", icon: Trash2, danger: true, onSelect: () => setDialog("delete") }]}
            />
          </>
        }
      />
      <Panel>
        <PanelToolbar>
          <div>
            <h2 className="type-section-title text-fg">Daftar soal</h2>
            <p className="type-caption text-fg-muted tabular-nums">
              {items.length} soal · total bobot {formatPoints(total)}
            </p>
          </div>
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <div className="w-44">
              <SelectField
                id="set-order"
                aria-label="Urutkan soal"
                placeholder="Urutkan…"
                options={toOptions(ORDER_LABELS)}
                value=""
                onChange={(event) => event.target.value && reorder(event.target.value as OrderMode)}
                disabled={items.length < 2 || saving}
              />
            </div>
            <Button variant="outline" onClick={() => setDialog("assemble")} disabled={saving}>
              <Wand2 aria-hidden="true" />
              Susun otomatis
            </Button>
            <Button variant="outline" onClick={() => setDialog("picker")} disabled={saving}>
              <Plus aria-hidden="true" />
              Tambah dari bank soal
            </Button>
          </div>
        </PanelToolbar>
        {(saveError || tooMany) && (
          <div className="px-4 pt-3">
            <Alert variant="error">{saveError ?? `Paket soal maksimal ${MAX_QUESTIONS} soal.`}</Alert>
          </div>
        )}
        {items.length === 0 ? (
          <EmptyState
            icon={Layers}
            title="Belum ada soal"
            description="Tambahkan soal dari bank soal atau susun otomatis berdasarkan topik, tipe, dan tingkat kesulitan."
          />
        ) : (
          <ol className="divide-y divide-line-subtle">
            {items.map((item, index) => {
              const problem = pointsError(item.points)
              const saved = questionSet.items.some((other) => other.question_id === item.question_id)
              return (
                <li key={item.question_id} className="flex items-start gap-3 px-4 py-3">
                  <span className="w-7 shrink-0 pt-0.5 type-label text-fg-muted tabular-nums">{index + 1}.</span>
                  <div className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-1.5">
                      <Badge tone={QUESTION_TYPE_TONES[item.question_type]}>
                        {QUESTION_TYPE_LABELS[item.question_type]}
                      </Badge>
                      <Badge>{DIFFICULTY_LABELS[item.difficulty]}</Badge>
                      {!saved && <Badge tone="primary">baru</Badge>}
                    </span>
                    <p className="mt-1.5 line-clamp-3 type-body whitespace-pre-line text-fg">
                      <MathText text={item.question_text} />
                    </p>
                    <p className="mt-1 type-caption text-fg-muted">Topik: {item.topic_name ?? "-"}</p>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1">
                    <label className="flex items-center gap-2 type-caption text-fg-secondary">
                      Bobot
                      <Input
                        inputMode="decimal"
                        value={item.points}
                        onChange={(event) => updatePoints(item.question_id, event.target.value)}
                        aria-invalid={Boolean(problem)}
                        aria-label={`Bobot soal ${index + 1}`}
                        className="h-8 w-20 text-right text-sm"
                        disabled={saving}
                      />
                    </label>
                    <span
                      className={problem ? "type-caption text-danger-600" : "type-caption text-fg-muted tabular-nums"}
                    >
                      {problem ?? formatPercent(parsePoints(item.points), total)}
                    </span>
                  </div>
                  <div className="flex shrink-0 gap-0.5">
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => setItems((current) => moveItem(current, index, index - 1))}
                      disabled={index === 0 || saving}
                      aria-label={`Naikkan soal ${index + 1}`}
                      title="Naikkan"
                    >
                      <ArrowUp aria-hidden="true" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => setItems((current) => moveItem(current, index, index + 1))}
                      disabled={index === items.length - 1 || saving}
                      aria-label={`Turunkan soal ${index + 1}`}
                      title="Turunkan"
                    >
                      <ArrowDown aria-hidden="true" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      onClick={() =>
                        setItems((current) => current.filter((other) => other.question_id !== item.question_id))
                      }
                      disabled={saving}
                      aria-label={`Keluarkan soal ${index + 1}`}
                      title="Keluarkan dari paket"
                    >
                      <X className="text-danger-600" aria-hidden="true" />
                    </Button>
                  </div>
                </li>
              )
            })}
          </ol>
        )}
      </Panel>
      {dirty && (
        <div className="pointer-events-none fixed inset-x-0 bottom-6 z-30 flex justify-center px-4 lg:pl-60">
          <div
            role="status"
            className="pointer-events-auto flex animate-rise-in flex-wrap items-center gap-3 rounded-xl border border-warning-200 bg-surface px-4 py-3 shadow-lg"
          >
            <span className="type-label text-warning-800">Perubahan daftar soal belum disimpan.</span>
            <Button variant="outline" onClick={() => setItems(baseline)} disabled={saving}>
              Batalkan perubahan
            </Button>
            <Button onClick={save} disabled={saving || invalid || tooMany}>
              {saving && <Loader2 className="animate-spin" aria-hidden="true" />}
              Simpan daftar soal
            </Button>
          </div>
        </div>
      )}
      <QuestionSetFormModal
        open={dialog === "edit"}
        courseId={course.id}
        questionSet={questionSet}
        onClose={() => setDialog(null)}
        onSaved={(next) => {
          replaceSet(next, false)
          setDialog(null)
          toast("Paket soal diperbarui.")
        }}
      />
      <QuestionPickerModal
        open={dialog === "picker"}
        courseId={course.id}
        topics={sources.topics}
        added={new Set(items.map((item) => item.question_id))}
        onClose={() => setDialog(null)}
        onAdd={addItems}
      />
      <AutoAssembleModal
        open={dialog === "assemble"}
        setId={questionSet.id}
        topics={sources.topics}
        initialRules={questionSet.assembly_rules}
        hasItems={items.length > 0}
        onClose={() => setDialog(null)}
        onApply={applyAssembly}
      />
      <ExamFormModal
        open={dialog === "exam"}
        courseId={course.id}
        exam={null}
        questionSet={questionSet}
        onClose={() => setDialog(null)}
        onSaved={examCreated}
      />
      <ConfirmDialog
        open={dialog === "delete"}
        title="Hapus paket soal?"
        description={questionSet.title}
        consequences={[
          "Soal di bank soal tidak ikut terhapus.",
          "Ujian yang sudah dibuat dari paket ini tetap ada beserta salinan soalnya.",
        ]}
        confirmLabel="Hapus paket"
        onConfirm={remove}
        onClose={() => setDialog(null)}
      />
      <Modal open={blocker.state === "blocked"} onClose={() => blocker.reset?.()} title="Tinggalkan halaman?">
        <ModalBody>
          <p className="type-body text-fg-secondary">Perubahan daftar soal belum disimpan dan akan hilang.</p>
        </ModalBody>
        <ModalFooter>
          <Button variant="outline" onClick={() => blocker.reset?.()}>
            Tetap di sini
          </Button>
          <Button onClick={() => blocker.proceed?.()} className="bg-danger-600 text-white hover:bg-danger-700">
            Tinggalkan
          </Button>
        </ModalFooter>
      </Modal>
    </Page>
  )
}
