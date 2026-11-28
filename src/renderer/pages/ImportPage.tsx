import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import {
  ArrowLeft,
  BookOpen,
  Check,
  CheckCircle2,
  FileText,
  Layers,
  Loader2,
  Sparkles,
  Square,
} from 'lucide-react'

import { Button } from '../components/Button'
import { Banner, Spinner } from '../components/Banner'
import { ProgressBar } from '../components/Progress'
import { cn } from '../lib/cn'
import type {
  AppSettings,
  Deck,
  GenerateProgress,
  ParsedPdf,
} from '@shared/types'

type Phase = 'idle' | 'parsing' | 'ready' | 'generating' | 'done'

/** Bucket for chunks that sit before the first detected heading. */
const NO_HEADING = 'no-heading'

/**
 * Bucket chunks by the unit they belong to, in document order.
 * Shared by the parse handler (which seeds the selection) and the view.
 */
function groupUnits(chunks: { index: number; chapter: string | null }[]) {
  const byChapter = new Map<string, number[]>()
  for (const chunk of chunks) {
    const key = chunk.chapter ?? NO_HEADING
    const list = byChapter.get(key)
    if (list) list.push(chunk.index)
    else byChapter.set(key, [chunk.index])
  }

  return Array.from(byChapter.entries())
    .map(([name, chunkIndexes]) => ({
      name,
      chunkIndexes,
      chunks: chunkIndexes.length,
      isLoose: name === NO_HEADING,
    }))
    // Real chapters first, in document order; loose sections go last.
    .sort((a, b) => {
      if (a.isLoose !== b.isLoose) return a.isLoose ? 1 : -1
      return a.chunkIndexes[0] - b.chunkIndexes[0]
    })
}

export function ImportPage({
  settings,
  onDeckCreated,
  onOpenDeck,
  onGenerationDone,
}: {
  settings: AppSettings
  onDeckCreated: (deck: Deck) => Promise<void> | void
  onOpenDeck: (deckId: string) => void
  onGenerationDone: () => Promise<void> | void
}) {
  const [phase, setPhase] = useState<Phase>('idle')
  const [parsed, setParsed] = useState<ParsedPdf | null>(null)
  const [path, setPath] = useState<string | null>(null)
  const [deckId, setDeckId] = useState<string | null>(null)
  const [progress, setProgress] = useState<GenerateProgress | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [cardsPerChunk, setCardsPerChunk] = useState(settings.cardsPerChunk)
  /** Write a prose summary and key points for each selected unit. */
  const [summarizeUnits, setSummarizeUnits] = useState(true)
  const [dragging, setDragging] = useState(false)
  /** Chapter names the user wants cards from. Empty means "everything". */
  const [selectedUnits, setSelectedUnits] = useState<Set<string>>(new Set())
  /** Inclusive page range the user wants cards from; null means "whole book". */
  const [pageRange, setPageRange] = useState<{ from: number; to: number } | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const dragDepth = useRef(0)

  /**
   * Group parsed chunks into selectable units.
   *
   * Chunks carry the chapter they were found under; anything before the first
   * heading lands in the "no heading" bucket, which is how front matter and
   * appendices get included rather than silently dropped.
   */
  const units = useMemo(() => (parsed ? groupUnits(parsed.chunks) : []), [parsed])

  /** Chunk indexes the user wants, after unit *and* page filtering. */
  const targetChunks = useMemo(() => {
    if (!parsed) return []

    return parsed.chunks
      .filter((c) => {
        const unitName = c.chapter ?? NO_HEADING
        if (!selectedUnits.has(unitName)) return false
        if (!pageRange) return true
        // A chunk counts if any page it covers falls inside the range.
        // pageEnd is missing in decks parsed by older builds, so fall back.
        const end = c.pageEnd ?? c.page
        return end >= pageRange.from && c.page <= pageRange.to
      })
      .map((c) => c.index)
  }, [parsed, units, selectedUnits, pageRange])

  /** Pages that actually contain readable text, for the picker. */
  const readablePages = useMemo(() => {
    if (!parsed) return { first: 1, last: 1 }
    const pages = parsed.chunks.map((c) => c.page)
    return { first: Math.min(...pages), last: Math.max(...pages) }
  }, [parsed])

  /** Human description of the active page filter. */
  const pageLabel = useMemo(() => {
    if (!pageRange) return 'Whole document'
    const { from, to } = pageRange
    return from === to ? `Page ${from}` : `Pages ${from}–${to}`
  }, [pageRange])

  function applyPageRange(from: number, to: number) {
    if (from <= 1 && to >= readablePages.last) {
      setPageRange(null)
      return
    }
    setPageRange({ from, to })
  }

  function toggleUnit(name: string) {
    setSelectedUnits((prev) => {
      const next = new Set(prev)
      if (next.has(name)) next.delete(name)
      else next.add(name)
      return next
    })
  }

  function selectAll() {
    setSelectedUnits(new Set(units.map((u) => u.name)))
  }

  function clearUnits() {
    setSelectedUnits(new Set())
  }

  /* Progress events from main. */
  useEffect(() => {
    return window.amex.onGenerateProgress((p) => {
      if (deckId && p.deckId !== deckId) return
      setProgress(p)
    })
  }, [deckId])

  /* -------------------------- file selection --------------------------- */

  async function handleFile(filePath: string) {
    setError(null)
    setPhase('parsing')
    setParsed(null)
    setProgress(null)
    setSelectedUnits(new Set())

    try {
      const result = await window.amex.parsePdf(filePath)
      if (result.chunks.length === 0) {
        setPhase('idle')
        setError(
          result.likelyScanned
            ? 'This PDF looks like a scan — it has page images but no selectable text. OCR support is not available yet.'
            : 'No readable text found in this PDF.',
        )
        return
      }
      setParsed(result)
      // Everything is selected by default; the user narrows it from there.
      setSelectedUnits(new Set(groupUnits(result.chunks).map((u) => u.name)))
      setPageRange(null)
      setPath(filePath)
      setPhase('ready')
    } catch (err) {
      setPhase('idle')
      setError(err instanceof Error ? err.message : 'Could not read that PDF.')
    }
  }

  async function pickFile() {
    const picked = await window.amex.pickPdf()
    if (picked) await handleFile(picked)
  }

  /* Native drag-drop: Electron gives us an absolute path on the file object. */
  const onDragEnter = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    dragDepth.current += 1
    setDragging(true)
  }, [])

  const onDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    dragDepth.current -= 1
    if (dragDepth.current <= 0) setDragging(false)
  }, [])

  const onDrop = useCallback(
    async (e: React.DragEvent) => {
      e.preventDefault()
      dragDepth.current = 0
      setDragging(false)

      const file = e.dataTransfer.files?.[0]
      if (!file) return
      // Electron ≥32 exposes the real filesystem path.
      const filePath = (file as File & { path?: string }).path
      if (!filePath) {
        setError('Could not resolve that file. Use the Choose PDF button instead.')
        return
      }
      await handleFile(filePath)
    },
    [],
  )

  /* ---------------------------- generation ----------------------------- */

  async function startGeneration() {
    if (!parsed || !path) return
    if (targetChunks.length === 0) {
      setError('Select at least one unit to generate cards for.')
      return
    }
    setError(null)
    setPhase('generating')

    try {
      const deck = await window.amex.createDeck({
        title: parsed.title,
        sourceFile: path,
        chapters: parsed.chapters,
      })
      setDeckId(deck.id)
      await onDeckCreated(deck)

      const result = await window.amex.generate({
        deckId: deck.id,
        // Empty means "every chunk"; a list restricts generation to those units.
        chunkIndexes: targetChunks,
        summarize: summarizeUnits,
      })

      if (result.added === 0) {
        setPhase('ready')
        setError(
          'No cards could be generated. Check that your model is pulled and try a smaller batch, or switch providers in Settings.',
        )
        return
      }

      setPhase('done')
      await onGenerationDone()
    } catch (err) {
      setPhase(parsed ? 'ready' : 'idle')
      // Main now explains what actually went wrong (quota, key, throttling),
      // so surface that rather than a generic guess.
      setError(err instanceof Error ? err.message : 'Generation failed.')
    }
  }

  async function cancel() {
    if (deckId) await window.amex.cancelGenerate(deckId)
  }

  const pct =
    progress && progress.total > 0 ? progress.completed / progress.total : 0

  return (
    <div
      className="mx-auto max-w-3xl px-8 py-8"
      onDragEnter={onDragEnter}
      onDragOver={(e) => e.preventDefault()}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
    >
      <header className="mb-7">
        <h1 className="text-2xl font-semibold tracking-tight text-ink dark:text-ink-dark">
          Import a textbook
        </h1>
        <p className="mt-1 text-sm text-ink-muted dark:text-ink-dark-muted">
          Pick a PDF and Noetic turns each chapter into flashcards and practice questions.
        </p>
      </header>

      {error && (
        <Banner tone="error" className="mb-5" onDismiss={() => setError(null)}>
          {error}
        </Banner>
      )}

      {/* Drop zone / picker */}
      {phase === 'idle' || phase === 'parsing' || (phase === 'ready' && !parsed) ? (
        <button
          onClick={pickFile}
          disabled={phase === 'parsing'}
          className={cn(
            'group relative flex w-full flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-16 transition-all',
            dragging
              ? 'scale-[1.01] border-brand-500 bg-brand-50/60 dark:bg-brand-500/10'
              : 'border-border hover:border-brand-400 hover:bg-surface-raised/60 dark:border-border-dark dark:hover:bg-surface-dark-raised/50',
            phase === 'parsing' && 'cursor-wait',
          )}
        >
          <div className=" pointer-events-none absolute inset-0 rounded-2xl opacity-40" />

          <div className="relative">
            {phase === 'parsing' ? (
              <Loader2 className="h-11 w-11 animate-spin text-brand-500" />
            ) : (
              <FileText className="h-10 w-10 text-ink-faint transition-transform group-hover:scale-105" />
            )}
          </div>

          <div className="relative mt-5 text-center">
            {phase === 'parsing' ? (
              <>
                <p className="text-base font-medium text-ink dark:text-ink-dark">
                  Reading your PDF…
                </p>
                <p className="mt-1 text-sm text-ink-muted dark:text-ink-dark-muted">
                  Extracting text and detecting chapters
                </p>
              </>
            ) : (
              <>
                <p className="text-base font-medium text-ink dark:text-ink-dark">
                  Drop a PDF here, or click to browse
                </p>
                <p className="mt-1 text-sm text-ink-muted dark:text-ink-dark-muted">
                  Text-based PDFs work best
                </p>
              </>
            )}
          </div>
        </button>
      ) : null}

      {/* Review + generate */}
      {parsed && phase !== 'generating' && phase !== 'done' && (
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-5">
          <div className="card-surface p-5">
            <div className="flex items-start gap-4">
              <FileText className="h-6 w-6 shrink-0 text-ink-faint" />
              <div className="min-w-0 flex-1">
                <h2 className="truncate text-base font-semibold text-ink dark:text-ink-dark">
                  {parsed.title}
                </h2>
                <p className="mt-0.5 truncate text-xs text-ink-faint dark:text-ink-dark-faint">
                  {path}
                </p>

                <dl className="mt-4 grid grid-cols-3 gap-3">
                  <Stat label="Pages" value={parsed.pageCount} />
                  <Stat label="Sections" value={parsed.chunks.length} />
                  <Stat label="Chapters" value={parsed.chapters.length} />
                </dl>
              </div>
            </div>

            {parsed.likelyScanned && (
              <Banner tone="warning" className="mt-4" title="Mostly scanned pages">
                {parsed.imageOnlyPages.length} of {parsed.pageCount} pages had no text layer.
                Card quality will be limited to the pages that do have text.
              </Banner>
            )}

            {parsed.chapters.length > 0 || units.length > 0 ? (
              <UnitSelector
                units={units}
                selected={selectedUnits}
                cardsPerChunk={cardsPerChunk}
                onToggle={toggleUnit}
                onSelectAll={selectAll}
                onClear={clearUnits}
              />
            ) : null}
          </div>

          {!settings.provider.model && (
            <Banner tone="warning" title="No model selected">
              Generation needs an AI model.{' '}
              <span className="text-ink dark:text-ink-dark">Configure one in Settings first</span> — for
              example run <code className="rounded bg-black/5 px-1 dark:bg-white/10">ollama pull gemma3:4b</code>.
            </Banner>
          )}

          <div className="card-surface flex flex-wrap items-center justify-between gap-4 p-5">
            <div>
              <label htmlFor="cpc" className="text-sm font-medium text-ink dark:text-ink-dark">
                Cards per section
              </label>
              <p className="text-xs text-ink-muted dark:text-ink-dark-muted">
                Roughly {targetChunks.length * cardsPerChunk} cards from {targetChunks.length} selected
                section{targetChunks.length === 1 ? '' : 's'}
                {pageRange && ` on ${pageLabel.toLowerCase()}`}. More takes longer.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <input
                id="cpc"
                type="range"
                min={3}
                max={20}
                value={cardsPerChunk}
                onChange={(e) => setCardsPerChunk(Number(e.target.value))}
                className="w-36 accent-brand-500"
              />
              <span className="w-8 text-right text-sm font-semibold tabular-nums text-ink dark:text-ink-dark">
                {cardsPerChunk}
              </span>
            </div>
          </div>

          <PageRangePicker
            pageCount={parsed.pageCount}
            first={readablePages.first}
            last={readablePages.last}
            range={pageRange}
            label={pageLabel}
            matchedChunks={targetChunks.length}
            onApply={applyPageRange}
            onClear={() => setPageRange(null)}
          />

          <div className="card-surface p-5">
            <label className="flex cursor-pointer items-start gap-3">
              <input
                type="checkbox"
                checked={summarizeUnits}
                onChange={(e) => setSummarizeUnits(e.target.checked)}
                className="sr-only"
              />
              <span
                aria-hidden
                className={cn(
                  'mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded border transition-colors',
                  summarizeUnits
                    ? 'border-brand-500 bg-brand-500 text-white'
                    : 'border-border dark:border-border-dark',
                )}
              >
                {summarizeUnits && <Check className="h-3 w-3" strokeWidth={3} />}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium text-ink dark:text-ink-dark">
                  Summarise each unit
                </span>
                <span className="mt-0.5 block text-xs text-ink-muted dark:text-ink-dark-muted">
                  Adds a short overview and key points you can read before testing yourself.
                  Costs one extra model call per unit.
                </span>
              </span>
            </label>
          </div>

          <div className="flex gap-3">
            <Button variant="outline" onClick={() => setPhase('idle')} icon={<ArrowLeft className="h-4 w-4" />}>
              Choose another
            </Button>
            <Button
              className="flex-1"
              size="lg"
              onClick={startGeneration}
              disabled={!settings.provider.model || targetChunks.length === 0}
              icon={<Sparkles className="h-4 w-4" />}
            >
              Generate ~{targetChunks.length * cardsPerChunk} cards
            </Button>
          </div>
        </motion.div>
      )}

      {/* Generating */}
      {phase === 'generating' && (
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-5">
          <div className="card-surface p-6">
            <div className="flex items-center gap-3">
              <Loader2 className="h-5 w-5 animate-spin text-brand-500" />
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-medium text-ink dark:text-ink-dark">
                  {progress?.message ?? 'Starting generation…'}
                </div>
                <div className="text-xs text-ink-muted dark:text-ink-dark-muted">
                  {progress?.cardsAdded ?? 0} cards created so far
                  {progress?.unitName && ` · ${progress.unitName}`}
                </div>
              </div>
            </div>

            <ProgressBar value={pct} className="mt-4" />

            <div className="mt-2 flex justify-between text-[11px] tabular-nums text-ink-faint dark:text-ink-dark-faint">
              <span>
                Step {progress?.completed ?? 0} of {progress?.total ?? '…'}
              </span>
              <span>{Math.round(pct * 100)}%</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-ink-faint dark:text-ink-dark-faint">
              A local model generates roughly 2–5 cards per second. Larger models are slower.
            </p>
            <Button variant="outline" onClick={cancel} icon={<Square className="h-3.5 w-3.5" />}>
              Stop and keep cards
            </Button>
          </div>
        </motion.div>
      )}

      {/* Done */}
      {phase === 'done' && (
        <motion.div
          initial={{ opacity: 0, scale: 0.97 }}
          animate={{ opacity: 1, scale: 1 }}
          className="card-surface p-8 text-center"
        >
          <div className="mx-auto grid h-16 w-16 place-items-center rounded-2xl bg-success/15 text-success">
            <CheckCircle2 className="h-8 w-8" />
          </div>
          <h2 className="mt-5 text-xl font-semibold text-ink dark:text-ink-dark">
            {progress?.cardsAdded ?? 0} cards ready
          </h2>
          <p className="mt-1.5 text-sm text-ink-muted dark:text-ink-dark-muted">
            {progress?.message ?? 'Your deck has been generated.'}
          </p>

          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Button variant="outline" onClick={() => setPhase('idle')}>
              Import another
            </Button>
            {deckId && (
              <Button
                size="lg"
                onClick={() => onOpenDeck(deckId)}
                icon={<BookOpen className="h-4 w-4" />}
              >
                Start studying
              </Button>
            )}
          </div>
        </motion.div>
      )}

      {/* Drop veil */}
      <AnimatePresence>
        {dragging && phase !== 'generating' && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="pointer-events-none fixed inset-0 z-50 grid place-items-center bg-brand-500/10 "
          >
            <div className="rounded-2xl border-2 border-dashed border-brand-500 bg-surface-raised px-10 py-8 shadow-lift dark:bg-surface-dark-raised">
              <div className="flex items-center gap-3 text-lg font-semibold text-brand-600 dark:text-brand-300">
                <FileText className="h-6 w-6" />
                Drop to read
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {phase === 'parsing' && !parsed && (
        <div className="mt-6 flex justify-center">
          <Spinner label="Parsing PDF structure…" />
        </div>
      )}

      <input
        ref={inputRef}
        type="file"
        accept="application/pdf"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0] as (File & { path?: string }) | undefined
          if (f?.path) void handleFile(f.path)
        }}
      />
    </div>
  )
}

/**
 * Checkbox list of the units detected in the PDF.
 *
 * An empty `selected` set means "all units" — the default when a file is
 * first parsed — so the common case needs no clicking.
 */
function UnitSelector({
  units,
  selected,
  cardsPerChunk,
  onToggle,
  onSelectAll,
  onClear,
}: {
  units: { name: string; chunks: number; isLoose: boolean }[]
  selected: Set<string>
  cardsPerChunk: number
  onToggle: (name: string) => void
  onSelectAll: () => void
  onClear: () => void
}) {
  const [expanded, setExpanded] = useState(units.length > 6)
  const allSelected = units.length > 0 && selected.size === units.length

  if (units.length === 0) return null

  return (
    <div className="mt-5">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Layers className="h-3.5 w-3.5 text-brand-500" />
          <span className="text-[11px] font-medium uppercase tracking-wide text-ink-faint dark:text-ink-dark-faint">
            Select units
          </span>
        </div>
        <div className="flex items-center gap-2 text-[11px]">
          <button
            onClick={onSelectAll}
            className="text-brand-600 hover:underline dark:text-brand-300"
          >
            Select all
          </button>
          <span className="text-ink-faint dark:text-ink-dark-faint">·</span>
          <button
            onClick={onClear}
            className="text-brand-600 hover:underline dark:text-brand-300"
          >
            Clear
          </button>
          {units.length > 6 && (
            <>
              <span className="text-ink-faint dark:text-ink-dark-faint">·</span>
              <button
                onClick={() => setExpanded((v) => !v)}
                className="text-brand-600 hover:underline dark:text-brand-300"
              >
                {expanded ? 'Show fewer' : `Show all ${units.length}`}
              </button>
            </>
          )}
        </div>
      </div>

      <div className="max-h-64 space-y-1 overflow-y-auto rounded-xl border border-border bg-surface p-1.5 dark:border-border-dark dark:bg-surface-dark-raised">
        {units.slice(0, expanded ? units.length : 6).map((unit) => {
          const checked = allSelected || selected.has(unit.name)
          return (
            <label
              key={unit.name}
              className={cn(
                'flex cursor-pointer items-center gap-3 rounded-lg px-2.5 py-2 transition-colors',
                checked ? 'bg-brand-50 dark:bg-brand-500/10' : 'hover:bg-surface-raised dark:hover:bg-surface',
              )}
            >
              <input
                type="checkbox"
                checked={checked}
                onChange={() => onToggle(unit.name)}
                className="sr-only"
              />
              <span
                aria-hidden
                className={cn(
                  'grid h-4 w-4 shrink-0 place-items-center rounded border transition-colors',
                  checked
                    ? 'border-brand-500 bg-brand-500 text-white'
                    : 'border-border dark:border-border-dark',
                )}
              >
                {checked && <Check className="h-3 w-3" strokeWidth={3} />}
              </span>

              <span
                className={cn(
                  'min-w-0 flex-1 truncate text-[13px]',
                  unit.isLoose
                    ? 'italic text-ink-muted dark:text-ink-dark-muted'
                    : 'text-ink dark:text-ink-dark',
                )}
                title={unit.isLoose ? 'Front matter and sections without a heading' : unit.name}
              >
                {unit.isLoose ? 'Front matter / unlabelled sections' : unit.name}
              </span>

              <span className="shrink-0 text-[11px] tabular-nums text-ink-faint dark:text-ink-dark-faint">
                ≈{unit.chunks * cardsPerChunk}
              </span>
            </label>
          )
        })}
      </div>

      <p className="mt-1.5 text-[11px] text-ink-faint dark:text-ink-dark-faint">
        {allSelected
          ? `All ${units.length} units selected. Clear to pick specific ones.`
          : `${selected.size} of ${units.length} units selected.`}
      </p>
    </div>
  )
}

/**
 * Page range picker.
 *
 * Narrows generation to a span of pages, intersecting with whatever units are
 * selected. Useful for "just these pages" revision sets.
 */
function PageRangePicker({
  pageCount,
  first,
  last,
  range,
  label,
  matchedChunks,
  onApply,
  onClear,
}: {
  pageCount: number
  first: number
  last: number
  range: { from: number; to: number } | null
  label: string
  matchedChunks: number
  onApply: (from: number, to: number) => void
  onClear: () => void
}) {
  const [open, setOpen] = useState(range !== null)
  const [from, setFrom] = useState(range?.from ?? first)
  const [to, setTo] = useState(range?.to ?? last)

  const clamp = (n: number) => Math.max(1, Math.min(pageCount, n || 1))
  const active = range !== null

  const inputCls =
    'mt-1 h-9 w-20 rounded-lg border border-border bg-surface-raised px-2 text-sm tabular-nums outline-none focus:border-brand-400 dark:border-border-dark dark:bg-surface-dark-raised'
  const presetCls =
    'rounded-lg border border-border px-2 py-1.5 text-[11px] text-ink-muted transition-colors hover:bg-surface dark:border-border-dark dark:hover:bg-surface-dark-raised'

  return (
    <div className="card-surface p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          className="flex items-center gap-2 text-left"
        >
          <FileText className="h-4 w-4 text-brand-500" />
          <span className="text-sm font-medium text-ink dark:text-ink-dark">Pages</span>
          <span
            className={cn(
              'rounded-md px-1.5 py-0.5 text-[11px] font-medium',
              active
                ? 'bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300'
                : 'bg-surface text-ink-muted dark:bg-surface-dark-raised dark:text-ink-dark-muted',
            )}
          >
            {label}
          </span>
        </button>

        {active ? (
          <button
            onClick={() => {
              onClear()
              setFrom(first)
              setTo(last)
            }}
            className="text-[11px] text-brand-600 hover:underline dark:text-brand-300"
          >
            Use whole document
          </button>
        ) : (
          <button
            onClick={() => setOpen(true)}
            className="text-[11px] text-brand-600 hover:underline dark:text-brand-300"
          >
            Choose a range
          </button>
        )}
      </div>

      {open && (
        <div className="mt-4 space-y-3 border-t border-border pt-4 dark:border-border-dark">
          <div className="flex flex-wrap items-end gap-3">
            <div>
              <label
                htmlFor="page-from"
                className="block text-[11px] font-medium text-ink-muted dark:text-ink-dark-muted"
              >
                From
              </label>
              <input
                id="page-from"
                type="number"
                min={1}
                max={pageCount}
                value={from}
                onChange={(e) => setFrom(clamp(Number(e.target.value)))}
                className={inputCls}
              />
            </div>

            <div>
              <label
                htmlFor="page-to"
                className="block text-[11px] font-medium text-ink-muted dark:text-ink-dark-muted"
              >
                To
              </label>
              <input
                id="page-to"
                type="number"
                min={1}
                max={pageCount}
                value={to}
                onChange={(e) => setTo(clamp(Number(e.target.value)))}
                className={inputCls}
              />
            </div>

            <Button size="sm" onClick={() => onApply(Math.min(from, to), Math.max(from, to))}>
              Apply
            </Button>

            <div className="ml-auto flex gap-1.5">
              <button
                className={presetCls}
                onClick={() => {
                  setFrom(first)
                  setTo(last)
                  onApply(first, last)
                }}
              >
                All
              </button>
              <button
                className={presetCls}
                onClick={() => {
                  const mid = first + Math.floor((last - first + 1) / 2)
                  setFrom(first)
                  setTo(Math.max(first, mid - 1))
                  onApply(first, Math.max(first, mid - 1))
                }}
              >
                First half
              </button>
              <button
                className={presetCls}
                onClick={() => {
                  const mid = first + Math.ceil((last - first + 1) / 2)
                  setFrom(Math.min(last, mid))
                  setTo(last)
                  onApply(Math.min(last, mid), last)
                }}
              >
                Second half
              </button>
            </div>
          </div>

          <p className="text-[11px] text-ink-faint dark:text-ink-dark-faint">
            {active
              ? `${matchedChunks} section${matchedChunks === 1 ? '' : 's'} fall inside this range.`
              : `${pageCount} pages total, ${last - first + 1} with readable text (${first}–${last}).`}
          </p>
        </div>
      )}
    </div>
  )
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-xl bg-surface px-3 py-2 dark:bg-surface-dark-raised">
      <dt className="text-[11px] uppercase tracking-wide text-ink-faint dark:text-ink-dark-faint">
        {label}
      </dt>
      <dd className="text-lg font-semibold tabular-nums text-ink dark:text-ink-dark">{value}</dd>
    </div>
  )
}
