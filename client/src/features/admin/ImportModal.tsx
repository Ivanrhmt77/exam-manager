import { useEffect, useMemo, useRef, useState, type ChangeEvent, type ReactNode } from "react"
import { Download, FileUp, Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { getApiErrorMessage } from "@/lib/api"
import { paginate } from "@/lib/pagination"
import { cn } from "@/lib/utils"
import Alert from "@/shared/Alert"
import Badge from "@/shared/Badge"
import Modal, { ModalBody, ModalFooter } from "@/shared/Modal"
import Pagination from "@/shared/Pagination"
import { Table, Td, Th, Tr } from "@/shared/Table"
import {
  IMPORT_BATCH_SIZE,
  chunk,
  type ImportResult,
  type ImportSkipped,
  type ParseResult,
} from "@/features/admin/importFile"
import type { Previewed } from "@/features/admin/importers"

const PAGE_SIZE = 5

export type ImportColumn<R> = {
  header: string
  value: (row: R) => string
  render?: (row: R) => ReactNode
  className?: string
}

type ImportModalProps<R extends { line: number }> = {
  open: boolean
  onClose: () => void
  onImported: (created: number) => void
  title: string
  required: string[]
  optional?: string[]
  notes?: string[]
  noun: string
  templateName: string
  templateCsv: string
  columns: ImportColumn<R>[]
  reasonLabels: Record<string, string>
  load: (fileName: string, text: string) => Promise<ParseResult<Previewed<R>>>
  submit: (rows: R[]) => Promise<ImportResult>
}

type Report = { created: number; skipped: ImportSkipped[]; error: string | null }

const MAX_FILE_BYTES = 2 * 1024 * 1024

function downloadTemplate(name: string, csv: string) {
  const url = URL.createObjectURL(new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" }))
  const link = document.createElement("a")
  link.href = url
  link.download = name
  link.click()
  URL.revokeObjectURL(url)
}

export default function ImportModal<R extends { line: number }>({
  open,
  onClose,
  onImported,
  title,
  required,
  optional,
  notes,
  noun,
  templateName,
  templateCsv,
  columns,
  reasonLabels,
  load,
  submit,
}: ImportModalProps<R>) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [fileName, setFileName] = useState("")
  const [rows, setRows] = useState<Previewed<R>[]>([])
  const [error, setError] = useState<string | null>(null)
  const [reading, setReading] = useState(false)
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null)
  const [report, setReport] = useState<Report | null>(null)

  useEffect(() => {
    if (!open) return
    setFileName("")
    setRows([])
    setError(null)
    setProgress(null)
    setReport(null)
    setPage(1)
    setOnlyInvalid(false)
    setSkippedPage(1)
  }, [open])

  const [page, setPage] = useState(1)
  const [onlyInvalid, setOnlyInvalid] = useState(false)
  const [skippedPage, setSkippedPage] = useState(1)
  const valid = useMemo(() => rows.filter((row) => !row.reason), [rows])
  const shownRows = useMemo(() => (onlyInvalid ? rows.filter((row) => row.reason) : rows), [rows, onlyInvalid])
  const preview = paginate(shownRows, page, PAGE_SIZE)
  const skippedView = paginate(report?.skipped ?? [], skippedPage, PAGE_SIZE)
  const invalid = rows.length - valid.length
  const importing = progress !== null && report === null

  const pickFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ""
    if (!file) return
    setFileName(file.name)
    setRows([])
    setPage(1)
    setOnlyInvalid(false)
    setReport(null)
    setError(null)
    if (file.size > MAX_FILE_BYTES) {
      setError("Ukuran file maksimal 2 MB.")
      return
    }
    setReading(true)
    try {
      const parsed = await load(file.name, await file.text())
      if (parsed.error) {
        setError(parsed.error)
        return
      }
      setRows(parsed.rows)
    } catch (err) {
      setError(getApiErrorMessage(err, "File tidak dapat dibaca."))
    } finally {
      setReading(false)
    }
  }

  const runImport = async () => {
    const batches = chunk(
      valid.map(({ reason: _reason, ...row }) => row as unknown as R),
      IMPORT_BATCH_SIZE,
    )
    const skipped: ImportSkipped[] = rows
      .filter((row) => row.reason)
      .map((row) => ({ line: row.line, reason: row.reason! }))
    let created = 0
    setProgress({ done: 0, total: valid.length })
    for (const batch of batches) {
      try {
        const result = await submit(batch)
        created += result.created.length
        skipped.push(...result.skipped)
        setProgress((current) => current && { ...current, done: current.done + batch.length })
      } catch (err) {
        setReport({ created, skipped, error: getApiErrorMessage(err) })
        if (created > 0) onImported(created)
        return
      }
    }
    skipped.sort((a, b) => a.line - b.line)
    setReport({ created, skipped, error: null })
    onImported(created)
  }

  return (
    <Modal open={open} onClose={() => !importing && onClose()} title={title} size="lg">
      <ModalBody>
        {report ? (
          <>
            {report.error && <Alert variant="error">Import terhenti: {report.error}</Alert>}
            <Alert variant={report.created > 0 ? "success" : "info"}>
              {report.created} {noun} berhasil ditambahkan
              {report.skipped.length > 0 ? `, ${report.skipped.length} baris dilewati.` : "."}
            </Alert>
            {report.skipped.length > 0 && (
              <div className="overflow-hidden rounded-xl border border-line">
                <div className="overflow-x-auto">
                  <Table scroll>
                    <thead>
                      <tr>
                        <Th>Baris</Th>
                        <Th>Alasan dilewati</Th>
                      </tr>
                    </thead>
                    <tbody>
                      {skippedView.items.map((item) => (
                        <Tr key={item.line}>
                          <Td className="tabular-nums">{item.line}</Td>
                          <Td>
                            <span className="block max-w-96 truncate">{reasonLabels[item.reason] ?? item.reason}</span>
                          </Td>
                        </Tr>
                      ))}
                    </tbody>
                  </Table>
                </div>
                {skippedView.pages > 1 && (
                  <Pagination
                    page={skippedView.page}
                    pages={skippedView.pages}
                    start={skippedView.start}
                    shown={skippedView.items.length}
                    total={report.skipped.length}
                    onChange={setSkippedPage}
                  />
                )}
              </div>
            )}
          </>
        ) : (
          <>
            <div className="space-y-2 rounded-lg bg-surface-muted p-3">
              <p className="type-caption text-fg-muted">
                Kolom wajib:{" "}
                {required.map((column) => (
                  <code key={column} className="mr-1 rounded bg-surface px-1.5 py-0.5 type-code text-fg">
                    {column}
                  </code>
                ))}
              </p>
              {optional && optional.length > 0 && (
                <p className="type-caption text-fg-muted">
                  Kolom opsional:{" "}
                  {optional.map((column) => (
                    <code key={column} className="mr-1 rounded bg-surface px-1.5 py-0.5 type-code text-fg-secondary">
                      {column}
                    </code>
                  ))}
                </p>
              )}
              {notes?.map((note) => (
                <p key={note} className="type-caption text-fg-muted">
                  {note}
                </p>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-3 rounded-xl border border-dashed border-line-strong bg-surface-muted p-4">
              <input
                ref={inputRef}
                type="file"
                accept=".csv,.json,text/csv,application/json"
                className="sr-only"
                onChange={pickFile}
              />
              <Button variant="outline" onClick={() => inputRef.current?.click()} disabled={reading || importing}>
                {reading ? <Loader2 className="animate-spin" aria-hidden="true" /> : <FileUp aria-hidden="true" />}
                Pilih file
              </Button>
              <span className="min-w-0 flex-1 truncate type-body text-fg-secondary">
                {fileName || "Belum ada file (.csv atau .json, maks. 2 MB)"}
              </span>
            </div>
            {error && <Alert variant="error">{error}</Alert>}
            {rows.length > 0 && (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap gap-2">
                    <Badge tone="success">{valid.length} siap di-import</Badge>
                    {invalid > 0 && <Badge tone="danger">{invalid} bermasalah</Badge>}
                  </div>
                  {invalid > 0 && (
                    <div className="flex rounded-lg border border-line p-0.5" role="group" aria-label="Filter preview">
                      {[
                        { value: false, label: `Semua (${rows.length})` },
                        { value: true, label: `Bermasalah (${invalid})` },
                      ].map((option) => (
                        <button
                          key={option.label}
                          type="button"
                          aria-pressed={onlyInvalid === option.value}
                          onClick={() => {
                            setOnlyInvalid(option.value)
                            setPage(1)
                          }}
                          className={cn(
                            "rounded-md px-2.5 py-1 type-label-sm text-fg-secondary transition-colors",
                            onlyInvalid === option.value && "bg-surface-hover text-fg",
                          )}
                        >
                          {option.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <div className="overflow-hidden rounded-xl border border-line">
                  <div className="overflow-x-auto">
                    <Table scroll>
                      <thead>
                        <tr>
                          <Th className="px-3">Baris</Th>
                          <Th className="px-3">Status</Th>
                          {columns.map((column) => (
                            <Th key={column.header} className="px-3">
                              {column.header}
                            </Th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {preview.items.map((row) => (
                          <Tr key={row.line}>
                            <Td className="px-3 text-fg-subtle tabular-nums">{row.line}</Td>
                            <Td className="px-3">
                              {row.reason ? (
                                <Badge tone="danger" className="max-w-64">
                                  <span className="truncate">{reasonLabels[row.reason] ?? row.reason}</span>
                                </Badge>
                              ) : (
                                <Badge tone="success">Siap</Badge>
                              )}
                            </Td>
                            {columns.map((column) => (
                              <Td key={column.header} className={cn("px-3", column.className)}>
                                <span className="block max-w-56 truncate">
                                  {column.render?.(row) ?? (column.value(row) || "-")}
                                </span>
                              </Td>
                            ))}
                          </Tr>
                        ))}
                      </tbody>
                    </Table>
                  </div>
                  {preview.pages > 1 && (
                    <Pagination
                      page={preview.page}
                      pages={preview.pages}
                      start={preview.start}
                      shown={preview.items.length}
                      total={shownRows.length}
                      onChange={setPage}
                    />
                  )}
                </div>
                {importing && progress && (
                  <div className="flex flex-col gap-1.5">
                    <div
                      className="h-2 overflow-hidden rounded-full bg-surface-hover"
                      role="progressbar"
                      aria-valuemin={0}
                      aria-valuemax={progress.total}
                      aria-valuenow={progress.done}
                      aria-label="Progres import"
                    >
                      <div
                        className="h-full bg-primary-600 transition-all"
                        style={{ width: `${(progress.done / progress.total) * 100}%` }}
                      />
                    </div>
                    <p className="type-caption text-fg-muted tabular-nums">
                      Proses import {progress.done} / {progress.total}…
                    </p>
                  </div>
                )}
              </>
            )}
          </>
        )}
      </ModalBody>
      <ModalFooter>
        {report ? (
          <Button onClick={onClose}>Selesai</Button>
        ) : (
          <>
            <Button variant="ghost" className="mr-auto" onClick={() => downloadTemplate(templateName, templateCsv)}>
              <Download aria-hidden="true" />
              Download template CSV
            </Button>
            <Button variant="outline" onClick={onClose} disabled={importing}>
              Batal
            </Button>
            <Button onClick={runImport} disabled={importing || valid.length === 0}>
              {importing && <Loader2 className="animate-spin" aria-hidden="true" />}
              Import {valid.length > 0 ? `${valid.length} ${noun}` : ""}
            </Button>
          </>
        )}
      </ModalFooter>
    </Modal>
  )
}
