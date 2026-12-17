import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from "react"
import axios from "axios"
import { ChevronLeft, ChevronRight, FileX, Hourglass, Loader2 } from "lucide-react"
import type { PDFDocumentProxy, RenderTask } from "pdfjs-dist"
import { Button } from "@/components/ui/button"
import { EmptyState, ErrorState } from "@/shared/DataState"
import { Panel, PanelToolbar } from "@/shared/Table"
import { materialsApi } from "@/features/materials/api"
import type { Material } from "@/features/materials/materials"

type LoadState = "loading" | "ready" | "unavailable" | "error"

async function loadPdf(data: ArrayBuffer) {
  const [pdfjs, worker] = await Promise.all([
    import("pdfjs-dist"),
    import("pdfjs-dist/build/pdf.worker.min.mjs?url"),
  ])
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default
  return pdfjs.getDocument({ data }).promise
}

function PreviewBody({ material }: { material: Material }) {
  const [state, setState] = useState<LoadState>("loading")
  const [error, setError] = useState<unknown>(null)
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null)
  const [page, setPage] = useState(1)
  const [width, setWidth] = useState(0)
  const [attempt, setAttempt] = useState(0)
  const [rendering, setRendering] = useState(false)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const observerRef = useRef<ResizeObserver | null>(null)

  const frameRef = useCallback((node: HTMLDivElement | null) => {
    observerRef.current?.disconnect()
    observerRef.current = null
    if (!node) return
    const observer = new ResizeObserver(([entry]) => setWidth(Math.floor(entry.contentRect.width)))
    observer.observe(node)
    observerRef.current = observer
  }, [])

  useEffect(() => {
    let cancelled = false
    let loaded: PDFDocumentProxy | null = null
    setState("loading")
    setPage(1)
    materialsApi
      .preview(material.id)
      .then(loadPdf)
      .then((doc) => {
        loaded = doc
        if (cancelled) return
        setPdf(doc)
        setState("ready")
      })
      .catch((err) => {
        if (cancelled) return
        setError(err)
        setState(axios.isAxiosError(err) && err.response?.status === 404 ? "unavailable" : "error")
      })
    return () => {
      cancelled = true
      setPdf(null)
      void (loaded as PDFDocumentProxy | null)?.loadingTask.destroy()
    }
  }, [material.id, material.processed_at, attempt])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!pdf || !canvas || !width) return
    let cancelled = false
    let task: RenderTask | null = null
    setRendering(true)
    pdf
      .getPage(page)
      .then((pdfPage) => {
        if (cancelled) return
        const base = pdfPage.getViewport({ scale: 1 })
        const viewport = pdfPage.getViewport({ scale: (width / base.width) * window.devicePixelRatio })
        canvas.width = Math.floor(viewport.width)
        canvas.height = Math.floor(viewport.height)
        task = pdfPage.render({ canvas, viewport })
        return task.promise
      })
      .then(() => {
        if (!cancelled) setRendering(false)
      })
      .catch((err) => {
        if (cancelled || (err as Error)?.name === "RenderingCancelledException") return
        setError(err)
        setState("error")
      })
    return () => {
      cancelled = true
      task?.cancel()
    }
  }, [pdf, page, width])

  const total = pdf?.numPages ?? 0
  const prev = () => setPage((p) => Math.max(1, p - 1))
  const next = () => setPage((p) => Math.min(total, p + 1))

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === "ArrowLeft") prev()
    if (event.key === "ArrowRight") next()
  }

  if (state === "unavailable") {
    return (
      <EmptyState
        icon={FileX}
        title="Pratinjau tidak tersedia"
        description="Pratinjau file ini gagal dibuat. Unduh file untuk melihat isinya, atau tekan Proses ulang."
      />
    )
  }
  if (state === "error") {
    return <ErrorState error={error} onRetry={() => setAttempt((n) => n + 1)} />
  }

  return (
    <>
      <PanelToolbar>
        <p className="type-label-lg text-neutral-900">Pratinjau materi</p>
        <div className="ml-auto flex items-center gap-2">
          <Button variant="outline" size="icon-sm" onClick={prev} disabled={page <= 1 || !total} aria-label="Halaman sebelumnya">
            <ChevronLeft aria-hidden="true" />
          </Button>
          <span className="min-w-28 text-center type-body-sm text-neutral-600" aria-live="polite">
            {total ? `Halaman ${page} dari ${total}` : "Memuat…"}
          </span>
          <Button variant="outline" size="icon-sm" onClick={next} disabled={page >= total} aria-label="Halaman berikutnya">
            <ChevronRight aria-hidden="true" />
          </Button>
        </div>
      </PanelToolbar>
      <div className="bg-neutral-100 p-4 outline-none" tabIndex={0} onKeyDown={onKeyDown} aria-label="Pratinjau materi">
        <div ref={frameRef} className="relative mx-auto max-w-3xl">
          {state === "loading" ? (
            <div className="flex aspect-[4/3] items-center justify-center rounded-md bg-white">
              <Loader2 className="size-6 animate-spin text-neutral-400" aria-hidden="true" />
              <span className="sr-only">Memuat pratinjau</span>
            </div>
          ) : (
            <>
              <canvas ref={canvasRef} className="block h-auto w-full rounded-md bg-white shadow-sm" />
              {rendering && (
                <Loader2 className="absolute top-3 right-3 size-5 animate-spin text-neutral-400" aria-hidden="true" />
              )}
            </>
          )}
        </div>
      </div>
    </>
  )
}

export default function MaterialPreview({ material }: { material: Material }) {
  return (
    <Panel>
      {material.status === "ready" ? (
        <PreviewBody material={material} />
      ) : (
        <EmptyState
          icon={Hourglass}
          title="Pratinjau belum tersedia"
          description={
            material.status === "failed"
              ? "Materi gagal diproses. Pratinjau muncul setelah materi berhasil diproses ulang."
              : "Pratinjau muncul setelah materi selesai diproses."
          }
        />
      )}
    </Panel>
  )
}
