import { useEffect, useRef, useState } from 'react'
import type { PDFDocumentProxy, RenderTask } from 'pdfjs-dist'
import { openBook } from './pdfBook'

/**
 * Draws one page of a book. Each page is drawn off-screen and copied over in one step,
 * and a page change cancels any render still running, so pages never overlap.
 */
export function PdfCanvas({
  deckId,
  page,
  zoom,
  onLoaded,
}: {
  deckId: string
  page: number
  zoom: number
  onLoaded: (numPages: number) => void
}) {
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [drawing, setDrawing] = useState(true)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const task = useRef<RenderTask | null>(null)

  useEffect(() => {
    let cancelled = false
    setDoc(null)
    setError(null)
    openBook(deckId)
      .then((d) => {
        if (cancelled) return
        setDoc(d)
        onLoaded(d.numPages)
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof Error ? err.message : String(err))
      })
    return () => {
      cancelled = true
    }
    // onLoaded is a stable callback from the parent; the book only reloads when deckId changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deckId])

  useEffect(() => {
    if (!doc) return
    let cancelled = false
    task.current?.cancel()
    setDrawing(true)
    doc
      .getPage(Math.min(Math.max(1, page), doc.numPages))
      .then(async (pg) => {
        if (cancelled) return
        const dpr = window.devicePixelRatio || 1
        const viewport = pg.getViewport({ scale: zoom * dpr })
        const off = document.createElement('canvas')
        off.width = Math.floor(viewport.width)
        off.height = Math.floor(viewport.height)
        const ctx = off.getContext('2d')
        if (!ctx) return
        const run = pg.render({ canvasContext: ctx, viewport })
        task.current = run
        try {
          await run.promise
        } catch {
          return // cancelled by a newer page or zoom
        }
        const canvas = canvasRef.current
        if (cancelled || !canvas) return
        canvas.width = off.width
        canvas.height = off.height
        canvas.style.width = `${Math.floor(viewport.width / dpr)}px`
        canvas.style.height = `${Math.floor(viewport.height / dpr)}px`
        canvas.getContext('2d')?.drawImage(off, 0, 0)
        setDrawing(false)
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof Error ? err.message : String(err))
      })
    return () => {
      cancelled = true
      task.current?.cancel()
    }
  }, [doc, page, zoom])

  if (error) {
    return (
      <p className="rounded-xl bg-danger/10 px-4 py-3 text-sm text-danger" role="alert">
        The book could not be opened: {error}
      </p>
    )
  }
  return (
    <div className="relative">
      {!doc && <p className="py-10 text-center text-sm text-ink-muted dark:text-ink-dark-muted">Opening the book…</p>}
      <canvas ref={canvasRef} className={`mx-auto block transition-opacity duration-150 ${drawing ? 'opacity-60' : 'opacity-100'}`} />
    </div>
  )
}
