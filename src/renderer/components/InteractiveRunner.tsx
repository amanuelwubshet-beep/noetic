import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { ChevronLeft, Check, X, RotateCcw, Play } from 'lucide-react'

import { cn } from '../lib/cn'
import { Button } from './Button'
import { LEVEL_INFO, type Level } from '@shared/levels'
import { buildTasks, topicFor, TOPIC_LABEL, type Task, type TopicId } from '../lib/interactiveTasks'

/** Questions per session: a unit's bank holds at least 50 distinct questions per level. */
const TASK_COUNT = 50

export function InteractiveRunner({
  level,
  unitName,
  subject,
  onBack,
}: {
  level: Level
  unitName: string
  /** Subject title, e.g. "Grade 11 Physics", used to pick the right exercises. */
  subject: string
  onBack: () => void
}) {
  const topic: TopicId | null = topicFor(unitName, subject)
  const [seed, setSeed] = useState(() => Date.now())
  const tasks = useMemo(
    () => (topic ? buildTasks(topic, level, seed, TASK_COUNT) : []),
    [topic, level, seed],
  )
  const [index, setIndex] = useState(0)
  const [checked, setChecked] = useState<boolean | null>(null)
  const [results, setResults] = useState<boolean[]>([])
  const [finished, setFinished] = useState(false)
  // Each task registers its checker here when it mounts.
  const [answerReady, setAnswerReady] = useState<(() => boolean) | null>(null)

  function check() {
    if (!answerReady) return
    const ok = answerReady()
    setChecked(ok)
    setResults((r) => [...r, ok])
  }

  function next() {
    if (index + 1 >= tasks.length) {
      setFinished(true)
      return
    }
    setIndex((i) => i + 1)
    setChecked(null)
    setAnswerReady(null)
  }

  function restart() {
    setSeed(Date.now())
    setIndex(0)
    setChecked(null)
    setAnswerReady(null)
    setResults([])
    setFinished(false)
  }

  const header = (
    <header className="mb-6">
      <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-brand-500">
        Interactive · {LEVEL_INFO[level].label}
        {topic && ` · ${TOPIC_LABEL[topic]}`}
      </div>
      <h1 className="mt-1 text-2xl font-semibold tracking-tight text-ink dark:text-ink-dark">{unitName}</h1>
      {topic && !finished && tasks.length > 0 && (
        <p className="mt-1 text-sm text-ink-muted dark:text-ink-dark-muted">
          Task {index + 1} of {tasks.length} · {results.filter(Boolean).length} correct
        </p>
      )}
    </header>
  )

  const back = (
    <button
      type="button"
      onClick={onBack}
      className="mb-4 inline-flex items-center gap-1 text-sm text-ink-muted hover:text-ink dark:text-ink-dark-muted dark:hover:text-ink-dark"
    >
      <ChevronLeft className="h-4 w-4" /> Levels
    </button>
  )

  if (!topic) {
    return (
      <div className="mx-auto max-w-3xl px-8 py-8">
        {back}
        {header}
        <div className="card-surface p-6 text-[15px] text-ink-muted dark:text-ink-dark-muted">
          There are no interactive exercises for this unit yet. Use the Questions option instead.
        </div>
      </div>
    )
  }

  const task = tasks[index]
  const score = results.filter(Boolean).length

  return (
    <div className="mx-auto max-w-3xl px-8 py-8">
      {back}
      {header}

      {finished ? (
        <div className="card-surface p-8 text-center">
          <div className="text-5xl font-semibold tabular-nums text-ink dark:text-ink-dark">
            {score} / {tasks.length}
          </div>
          <p className="mt-3 text-base text-ink-muted dark:text-ink-dark-muted">
            {score === tasks.length ? 'Every task correct.' : 'Try again for a higher score.'}
          </p>
          <div className="mt-6 flex justify-center gap-3">
            <Button variant="secondary" onClick={restart} icon={<RotateCcw className="h-4 w-4" />}>
              New set
            </Button>
            <Button variant="outline" onClick={onBack}>
              Back to levels
            </Button>
          </div>
        </div>
      ) : (
        <div className="card-surface space-y-6 p-7">
          <p className="text-[17px] leading-relaxed text-ink dark:text-ink-dark">{task.prompt}</p>

          {/* Keyed so each task starts with fresh widget state. */}
          <TaskWidget
            key={`${index}-${seed}`}
            task={task}
            locked={checked !== null}
            // Wrap in a function: passing a bare function to a state setter would call it.
            onRegister={(fn) => setAnswerReady(() => fn)}
          />

          {checked === null ? (
            <Button variant="primary" size="lg" className="w-full" disabled={!answerReady} onClick={check}>
              Check answer
            </Button>
          ) : (
            <div className="space-y-4">
              <div
                className={cn(
                  'flex items-start gap-3 rounded-xl p-4 text-[15px]',
                  checked ? 'bg-success/10 text-success' : 'bg-danger/10 text-danger',
                )}
              >
                {checked ? <Check className="mt-0.5 h-5 w-5 shrink-0" /> : <X className="mt-0.5 h-5 w-5 shrink-0" />}
                <span>
                  {checked ? 'Correct.' : 'Not quite.'}
                  <span className="mt-1 block text-ink-muted dark:text-ink-dark-muted">{task.reveal}</span>
                </span>
              </div>
              <Button variant="primary" size="lg" className="w-full" onClick={next}>
                {index + 1 >= tasks.length ? 'See score' : 'Next task'}
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

function TaskWidget({
  task,
  locked,
  onRegister,
}: {
  task: Task
  locked: boolean
  onRegister: (fn: () => boolean) => void
}) {
  if (task.kind === 'drag') return <DragCart task={task} locked={locked} onRegister={onRegister} />
  if (task.kind === 'plot') return <PlotGraph task={task} locked={locked} onRegister={onRegister} />
  return <SliderValue task={task} locked={locked} onRegister={onRegister} />
}

/* -------------------------------------------------------------------------- */
/*                         Widget 1: drag a moving object                     */
/* -------------------------------------------------------------------------- */

const TRACK_MIN = -10
const TRACK_MAX = 20
const TRACK_W = 560
const TRACK_H = 170
const TRACK_PAD = 28
const TRACK_Y = 92

function trackX(x: number) {
  return TRACK_PAD + ((x - TRACK_MIN) / (TRACK_MAX - TRACK_MIN)) * (TRACK_W - 2 * TRACK_PAD)
}

function DragCart({
  task,
  locked,
  onRegister,
}: {
  task: Extract<Task, { kind: 'drag' }>
  locked: boolean
  onRegister: (fn: () => boolean) => void
}) {
  const [x, setX] = useState(task.x0)
  const [dragging, setDragging] = useState(false)
  const svgRef = useRef<SVGSVGElement>(null)

  // The checker reads the latest position through a ref.
  const xRef = useRef(x)
  xRef.current = x
  useEffect(() => {
    onRegister(() => Math.abs(xRef.current - task.target) <= task.tol)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  function setFromPointer(clientX: number) {
    const svg = svgRef.current
    if (!svg || locked) return
    const rect = svg.getBoundingClientRect()
    const svgX = ((clientX - rect.left) / rect.width) * TRACK_W
    const raw = TRACK_MIN + ((svgX - TRACK_PAD) / (TRACK_W - 2 * TRACK_PAD)) * (TRACK_MAX - TRACK_MIN)
    setX(Math.round(Math.min(TRACK_MAX, Math.max(TRACK_MIN, raw)) * 10) / 10)
  }

  const ticks: number[] = []
  for (let v = TRACK_MIN; v <= TRACK_MAX; v += 5) ticks.push(v)

  const cartW = 44
  const cartH = 30

  return (
    <div className="space-y-2">
      <svg
        ref={svgRef}
        viewBox={`0 0 ${TRACK_W} ${TRACK_H}`}
        className={cn('w-full touch-none select-none', locked ? 'cursor-default' : 'cursor-grab')}
        onPointerDown={(e) => {
          if (locked) return
          setDragging(true)
          e.currentTarget.setPointerCapture(e.pointerId)
          setFromPointer(e.clientX)
        }}
        onPointerMove={(e) => dragging && setFromPointer(e.clientX)}
        onPointerUp={() => setDragging(false)}
        onPointerCancel={() => setDragging(false)}
      >
        <line
          x1={TRACK_PAD}
          x2={TRACK_W - TRACK_PAD}
          y1={TRACK_Y}
          y2={TRACK_Y}
          className="stroke-border dark:stroke-border-dark"
          strokeWidth={4}
        />
        {ticks.map((v) => (
          <g key={v}>
            <line x1={trackX(v)} x2={trackX(v)} y1={TRACK_Y - 7} y2={TRACK_Y + 7} className="stroke-ink-faint" strokeWidth={1.5} />
            <text x={trackX(v)} y={TRACK_Y + 28} textAnchor="middle" className="fill-ink-faint" fontSize={13}>
              {v} m
            </text>
          </g>
        ))}
        {/* start marker */}
        <circle cx={trackX(task.x0)} cy={TRACK_Y} r={4} className="fill-ink-faint" />
        {/* the correct final position, shown after checking */}
        {locked && (
          <rect
            x={trackX(task.target) - cartW / 2}
            y={TRACK_Y - cartH - 14}
            width={cartW}
            height={cartH}
            rx={6}
            className="fill-success/40 stroke-success"
            strokeWidth={2}
          />
        )}
        {/* the cart */}
        <rect
          x={trackX(x) - cartW / 2}
          y={TRACK_Y - cartH - 14}
          width={cartW}
          height={cartH}
          rx={6}
          className="fill-brand-500 dark:fill-brand-300"
        />
        <circle cx={trackX(x) - 11} cy={TRACK_Y - 2} r={5} className="fill-ink" />
        <circle cx={trackX(x) + 11} cy={TRACK_Y - 2} r={5} className="fill-ink" />
      </svg>
      <p className="text-center text-[14px] text-ink-faint">
        Position: {x} m{locked ? ` · correct: ${task.target} m` : ' (drag the cart or tap the track)'}
      </p>
    </div>
  )
}

/* -------------------------------------------------------------------------- */
/*                          Widget 2: plot points on a graph                  */
/* -------------------------------------------------------------------------- */

const PLOT_SIZE = 320
const PLOT_RANGE = 6
const PLOT_SCALE = (PLOT_SIZE / 2 - 14) / PLOT_RANGE

function px(v: number) {
  return PLOT_SIZE / 2 + v * PLOT_SCALE
}
function py(v: number) {
  return PLOT_SIZE / 2 - v * PLOT_SCALE
}

function PlotGraph({
  task,
  locked,
  onRegister,
}: {
  task: Extract<Task, { kind: 'plot' }>
  locked: boolean
  onRegister: (fn: () => boolean) => void
}) {
  const [points, setPoints] = useState<{ x: number; y: number }[]>([])
  const svgRef = useRef<SVGSVGElement>(null)
  const pointsRef = useRef(points)
  pointsRef.current = points

  useEffect(() => {
    onRegister(() =>
      task.xs.every((xt) => {
        const p = pointsRef.current.find((q) => Math.abs(q.x - xt) < 1e-6)
        return !!p && Math.abs(p.y - task.fn(xt)) <= task.tol
      }),
    )
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  function onPointerUp(e: ReactPointerEvent<SVGSVGElement>) {
    if (locked || !svgRef.current) return
    const rect = svgRef.current.getBoundingClientRect()
    const sx = ((e.clientX - rect.left) / rect.width) * PLOT_SIZE
    const sy = ((e.clientY - rect.top) / rect.height) * PLOT_SIZE
    const x = (sx - PLOT_SIZE / 2) / PLOT_SCALE
    const y = (PLOT_SIZE / 2 - sy) / PLOT_SCALE
    const snap = (v: number) => Math.round(v / task.step) * task.step

    // Tapping an existing point removes it.
    const near = points.find((p) => Math.hypot(p.x - x, p.y - y) < 0.4)
    if (near) {
      setPoints(points.filter((p) => p !== near))
      return
    }
    const nx = snap(x)
    const ny = snap(y)
    if (Math.abs(nx) > PLOT_RANGE || Math.abs(ny) > PLOT_RANGE) return
    // One point per x-value.
    setPoints([...points.filter((p) => Math.abs(p.x - nx) > 1e-6), { x: nx, y: ny }])
  }

  // The curve, as separate segments so asymptotes and holes are not joined.
  const segments = useMemo(() => {
    const out: string[] = []
    let current: string[] = []
    for (let x = -PLOT_RANGE; x <= PLOT_RANGE + 1e-9; x += 0.05) {
      const y = task.fn(x)
      if (!Number.isFinite(y) || Math.abs(y) > PLOT_RANGE) {
        if (current.length > 1) out.push(current.join(' '))
        current = []
        continue
      }
      current.push(`${px(x).toFixed(1)},${py(y).toFixed(1)}`)
    }
    if (current.length > 1) out.push(current.join(' '))
    return out
  }, [task])

  const grid: number[] = []
  for (let v = -PLOT_RANGE; v <= PLOT_RANGE; v++) grid.push(v)

  return (
    <div className="space-y-3">
      <div className="flex justify-center">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${PLOT_SIZE} ${PLOT_SIZE}`}
          className="w-full max-w-[440px] touch-none select-none"
          onPointerUp={onPointerUp}
        >
          {grid.map((v) => (
            <g key={v}>
              <line
                x1={px(v)}
                x2={px(v)}
                y1={0}
                y2={PLOT_SIZE}
                className="stroke-border dark:stroke-border-dark"
                strokeWidth={v === 0 ? 1.5 : 0.6}
              />
              <line
                x1={0}
                x2={PLOT_SIZE}
                y1={py(v)}
                y2={py(v)}
                className="stroke-border dark:stroke-border-dark"
                strokeWidth={v === 0 ? 1.5 : 0.6}
              />
            </g>
          ))}
          <text x={PLOT_SIZE - 16} y={PLOT_SIZE / 2 - 6} fontSize={13} className="fill-ink-faint">x</text>
          <text x={PLOT_SIZE / 2 + 6} y={14} fontSize={13} className="fill-ink-faint">y</text>

          {locked &&
            segments.map((pts, i) => (
              <polyline key={i} points={pts} fill="none" className="stroke-success" strokeWidth={2.5} />
            ))}

          {locked &&
            task.xs.map((xt) => (
              <circle key={`c${xt}`} cx={px(xt)} cy={py(task.fn(xt))} r={5} className="fill-success" />
            ))}

          {points.map((p) => {
            const correct = locked && task.xs.some((xt) => Math.abs(p.x - xt) < 1e-6 && Math.abs(p.y - task.fn(xt)) <= task.tol)
            return (
              <circle
                key={`${p.x},${p.y}`}
                cx={px(p.x)}
                cy={py(p.y)}
                r={7}
                strokeWidth={2}
                className={cn(
                  !locked && 'fill-brand-500 dark:fill-brand-300',
                  locked && (correct ? 'fill-success/30 stroke-success' : 'fill-danger/30 stroke-danger'),
                )}
              />
            )
          })}
        </svg>
      </div>
      <p className="text-center text-[14px] text-ink-faint">
        {task.label} · points at x = {task.xs.join(', ')} · placed {points.length}
      </p>
      {locked && <p className="text-center text-[14px] text-ink-muted dark:text-ink-dark-muted">{task.reveal}</p>}
    </div>
  )
}

/* -------------------------------------------------------------------------- */
/*                 Widget 3: set a value on a slider (with optional motion)   */
/* -------------------------------------------------------------------------- */

function SliderValue({
  task,
  locked,
  onRegister,
}: {
  task: Extract<Task, { kind: 'slider' }>
  locked: boolean
  onRegister: (fn: () => boolean) => void
}) {
  const [value, setValue] = useState(task.min)
  const valueRef = useRef(value)
  valueRef.current = value
  const [runT, setRunT] = useState<number | null>(null)

  useEffect(() => {
    onRegister(() => Math.abs(valueRef.current - task.target) <= task.tol)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const motion = task.motion
  const running = runT !== null && runT < 1

  // Animate the trolley for the motion, using the slider's acceleration.
  function run() {
    if (!motion) return
    const steps = 60
    let i = 0
    setRunT(0)
    const id = window.setInterval(() => {
      i++
      setRunT(i / steps)
      if (i >= steps) window.clearInterval(id)
    }, 25)
  }

  const pos = (time: number, acc: number) => (motion ? motion.u * time + 0.5 * acc * time * time : 0)
  const duration = motion?.t ?? 0
  const finalDist = pos(duration, value)
  const scaleMax = motion ? Math.max(Math.abs(pos(duration, task.target)), Math.abs(finalDist), 1) * 1.25 : 1
  const cartPct = motion && runT !== null ? Math.min(100, Math.max(0, (pos(runT * duration, value) / scaleMax) * 100)) : 0

  return (
    <div className="space-y-5">
      <div>
        <div className="flex items-center justify-between text-[15px] text-ink-muted dark:text-ink-dark-muted">
          <span>Set the value</span>
          <span className="text-[18px] font-semibold tabular-nums text-ink dark:text-ink-dark">
            {round1(value)} {task.unit}
          </span>
        </div>
        <input
          type="range"
          min={task.min}
          max={task.max}
          step={task.stepSize}
          value={value}
          disabled={locked}
          onChange={(e) => setValue(Number(e.target.value))}
          className="mt-3 h-3 w-full accent-brand-500"
          aria-label="Value"
        />
        <div className="flex justify-between text-[12px] text-ink-faint">
          <span>{task.min}</span>
          <span>{task.max}</span>
        </div>
      </div>

      {motion && (
        <div className="rounded-xl border border-border p-4 dark:border-border-dark">
          <div className="relative h-10">
            <div className="absolute inset-x-0 top-1/2 h-px bg-border dark:bg-border-dark" />
            <div
              className="absolute top-1/2 h-6 w-10 -translate-y-1/2 rounded-md bg-brand-500 dark:bg-brand-300"
              style={{ left: `${cartPct}%` }}
            />
          </div>
          <div className="mt-3 flex items-center justify-between text-[14px] text-ink-faint">
            <span>
              Distance after {duration} s with your value: {round1(finalDist)} m
            </span>
            <button
              type="button"
              disabled={locked || running}
              onClick={run}
              className="inline-flex items-center gap-1 font-medium text-brand-600 disabled:opacity-40 dark:text-brand-300"
            >
              <Play className="h-4 w-4" /> Run
            </button>
          </div>
        </div>
      )}

      {locked && <p className="text-[14px] text-ink-muted dark:text-ink-dark-muted">Correct value: {task.target} {task.unit}</p>}
    </div>
  )
}

function round1(v: number) {
  return Math.round(v * 100) / 100
}

/** One interactive question, shown in place of a flashcard. Reports the result when the user moves on. */
export function SingleInteractive({
  task,
  onDone,
}: {
  task: Task
  onDone: (correct: boolean) => void
}) {
  const [answerReady, setAnswerReady] = useState<(() => boolean) | null>(null)
  const [checked, setChecked] = useState<boolean | null>(null)

  function check() {
    if (!answerReady) return
    setChecked(answerReady())
  }

  return (
    <div className="card-surface space-y-6 p-7">
      <p className="text-[17px] leading-relaxed text-ink dark:text-ink-dark">{task.prompt}</p>
      <TaskWidget task={task} locked={checked !== null} onRegister={(fn) => setAnswerReady(() => fn)} />
      {checked === null ? (
        <Button variant="primary" size="lg" className="w-full" disabled={!answerReady} onClick={check}>
          Check answer
        </Button>
      ) : (
        <div className="space-y-4">
          <div
            className={cn(
              'flex items-start gap-3 rounded-xl p-4 text-[15px]',
              checked ? 'bg-success/10 text-success' : 'bg-danger/10 text-danger',
            )}
          >
            {checked ? <Check className="mt-0.5 h-5 w-5 shrink-0" /> : <X className="mt-0.5 h-5 w-5 shrink-0" />}
            <span>
              {checked ? 'Correct.' : 'Not quite.'}
              <span className="mt-1 block text-ink-muted dark:text-ink-dark-muted">{task.reveal}</span>
            </span>
          </div>
          <Button variant="primary" size="lg" className="w-full" onClick={() => onDone(checked)}>
            Next card
          </Button>
        </div>
      )}
    </div>
  )
}
