import { useEffect, useRef, useState } from 'react'
import * as pdfjs from 'pdfjs-dist'
import type { PDFDocumentProxy } from 'pdfjs-dist'
import { ChevronLeft, ChevronRight, ZoomIn, ZoomOut } from 'lucide-react'
import type { Deck, Unit } from '@shared/types'
import { OptionBar } from './OptionBar'
import { Button } from './Button'

pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).href

/** One loaded document per deck, so moving between sub-topics does not reload the book. */
const documents = new Map<string, Promise<PDFDocumentProxy>>()

function loadBook(deck: Deck): Promise<PDFDocumentProxy> {
  let doc = documents.get(deck.id)
  if (!doc) {
    doc = window.amex.readBook(deck.id).then((data) =>
      pdfjs.getDocument({
        data,
        standardFontDataUrl: new URL('pdfjs-dist/standard_fonts/', import.meta.url).href,
      }).promise,
    )
    documents.set(deck.id, doc)
    doc.catch(() => documents.delete(deck.id))
  }
  return doc
}

/**
 * Reads the original textbook page by page, with an overview of the book's units
 * and sub-topics on the left. Choosing a sub-topic opens its first page.
 */
export function BookReader({
  deck,
  startUnit,
  onBack,
}: {
  deck: Deck
  startUnit: Unit | null
  onBack: () => void
}) {
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null)
  const [page, setPage] = useState(startUnit?.pageStart ?? 1)
  const [scale, setScale] = useState(1.2)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError(null)
    loadBook(deck)
      .then((d) => {
        if (!cancelled) {
          setDoc(d)
          setLoading(false)
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : String(err))
          setLoading(false)
        }
      })
    return () => {
      cancelled = true
    }
  }, [deck])

  useEffect(() => {
    if (!doc || !canvasRef.current) return
    let cancelled = false
    doc.getPage(page).then((pg) => {
      if (cancelled || !canvasRef.current) return
      const dpr = window.devicePixelRatio || 1
      const viewport = pg.getViewport({ scale: scale * dpr })
      const canvas = canvasRef.current
      canvas.width = Math.floor(viewport.width)
      canvas.height = Math.floor(viewport.height)
      canvas.style.width = `${Math.floor(viewport.width / dpr)}px`
      canvas.style.height = `${Math.floor(viewport.height / dpr)}px`
      const ctx = canvas.getContext('2d')
      if (ctx) void pg.render({ canvasContext: ctx, viewport }).promise
    })
    return () => {
      cancelled = true
    }
  }, [doc, page, scale])

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (!doc) return
      if (e.key === 'ArrowRight' || e.key === 'PageDown') setPage((p) => Math.min(doc.numPages, p + 1))
      if (e.key === 'ArrowLeft' || e.key === 'PageUp') setPage((p) => Math.max(1, p - 1))
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [doc])

  const units = deck.units.filter((u) => u.number != null)
  const numPages = doc?.numPages ?? 0

  return (
    <div className="flex h-full min-h-0 gap-5 px-6 py-6">
      <aside className="flex w-72 shrink-0 flex-col gap-3 overflow-y-auto pr-1">
        <Button variant="ghost" size="sm" onClick={onBack} icon={<ChevronLeft className="h-4 w-4" />} className="self-start">
          Back
        </Button>
        <h2 className="text-sm font-semibold text-ink dark:text-ink-dark">Overview</h2>
        {units.map((u) => (
          <OptionBar
            key={u.number ?? u.name}
            title={u.name}
            meta={`Pages ${u.pageStart}–${u.pageEnd}`}
            active={startUnit?.number === u.number}
            onClick={() => setPage(u.pageStart)}
          />
        ))}
      </aside>

      <section className="flex min-w-0 flex-1 flex-col gap-3">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h1 className="truncate text-base font-semibold text-ink dark:text-ink-dark">{deck.title}</h1>
            <p className="text-xs text-ink-muted dark:text-ink-dark-muted">
              {numPages > 0 ? `Page ${page} of ${numPages}` : 'Loading the book…'}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => setScale((s) => Math.max(0.6, s - 0.2))} icon={<ZoomOut className="h-4 w-4" />}>
              Smaller
            </Button>
            <Button variant="outline" size="sm" onClick={() => setScale((s) => Math.min(2.5, s + 0.2))} icon={<ZoomIn className="h-4 w-4" />}>
              Larger
            </Button>
            <Button variant="outline" size="sm" onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page <= 1}>
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button variant="outline" size="sm" onClick={() => setPage((p) => Math.min(numPages, p + 1))} disabled={page >= numPages}>
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>

        {error && (
          <p className="rounded-xl bg-danger/10 px-4 py-3 text-sm text-danger" role="alert">
            {error}
          </p>
        )}
        {loading && !error && <p className="text-sm text-ink-muted dark:text-ink-dark-muted">Opening the book…</p>}

        <div className="min-h-0 flex-1 overflow-auto rounded-2xl border border-border bg-white p-4 dark:border-border-dark">
          <canvas ref={canvasRef} className="mx-auto block" />
        </div>
      </section>
    </div>
  )
}
