import { useEffect, useRef, useState } from 'react'
import { Pause, Play, RotateCcw } from 'lucide-react'
import { cn } from '../lib/cn'
import { SCENES, type Params, type Scene } from '../sim/scenes'
import { View3D, build3d, SUPPORTS_3D } from '../sim/view3d'
import { Select } from '../components/Select'

const W = 640
const H = 380
const SPEEDS = [0.25, 0.5, 1, 2, 4]

interface Sim {
  scene: Scene<unknown>
  params: Params
  state: unknown
  acc: number
}

function paramsOf(scene: Scene<unknown>): Params {
  return Object.fromEntries(scene.controls.map((c) => [c.key, c.value]))
}

/** Physics simulations: pick a scene, change its inputs, watch it run, read the numbers. */
export function SimulationsPage() {
  const [index, setIndex] = useState(0)
  const scene = SCENES[index] as Scene<unknown>
  const [params, setParams] = useState<Params>(() => paramsOf(scene))
  const [playing, setPlaying] = useState(true)
  const [speed, setSpeed] = useState(1)
  const [restarts, setRestarts] = useState(0)
  const [mode, setMode] = useState<'2d' | '3d'>('2d')
  const [, setTick] = useState(0)

  const canvasRef = useRef<HTMLCanvasElement>(null)
  const canvas3dRef = useRef<HTMLCanvasElement>(null)
  const viewRef = useRef<View3D | null>(null)
  const modeRef = useRef(mode)
  useEffect(() => {
    modeRef.current = mode
  }, [mode])
  const simRef = useRef<Sim | null>(null)
  const playRef = useRef(playing)
  const speedRef = useRef(speed)
  useEffect(() => {
    playRef.current = playing
    speedRef.current = speed
  }, [playing, speed])

  // A new scene, new inputs or Reset starts the simulation from its initial state.
  useEffect(() => {
    simRef.current = { scene, params, state: scene.create(params), acc: 0 }
  }, [scene, params, restarts])

  // One animation loop: advance the physics at a fixed step, then draw the frame.
  useEffect(() => {
    let raf = 0
    let last = performance.now()
    let frame = 0
    const loop = (now: number) => {
      const sim = simRef.current
      const canvas = canvasRef.current
      const real = Math.min(0.05, (now - last) / 1000)
      last = now
      if (sim && playRef.current) {
        sim.acc += real * speedRef.current
        const dt = 1 / 120
        let guard = 0
        while (sim.acc >= dt && guard < 60) {
          sim.scene.step(sim.state, sim.params, dt)
          sim.acc -= dt
          guard += 1
        }
      }
      if (sim && modeRef.current === '3d' && SUPPORTS_3D.has(sim.scene.id) && canvas3dRef.current) {
        if (!viewRef.current) viewRef.current = new View3D(canvas3dRef.current)
        const view = viewRef.current
        const cv = canvas3dRef.current
        const cw = cv.clientWidth || W
        const ch = cv.clientHeight || H
        if (cv.width !== Math.floor(cw * (window.devicePixelRatio || 1))) view.resize(cw, ch)
        view.render((g) => {
          build3d(sim.scene.id, sim.state, sim.params, g)
        })
      } else if (sim && canvas) {
        const dpr = window.devicePixelRatio || 1
        if (canvas.width !== W * dpr) {
          canvas.width = W * dpr
          canvas.height = H * dpr
        }
        const ctx = canvas.getContext('2d')
        if (ctx) {
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
          ctx.fillStyle = '#ffffff'
          ctx.fillRect(0, 0, W, H)
          sim.scene.draw(ctx, sim.state, sim.params, W, H)
        }
      }
      frame += 1
      if (frame % 6 === 0) setTick((t) => t + 1)
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => {
      cancelAnimationFrame(raf)
      viewRef.current?.dispose()
      viewRef.current = null
    }
  }, [])

  const sim = simRef.current
  const readouts = sim ? sim.scene.readouts(sim.state, sim.params) : []

  function chooseScene(i: number) {
    setIndex(i)
    setParams(paramsOf(SCENES[i] as Scene<unknown>))
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-8 py-8">
      <header className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight text-ink dark:text-ink-dark">Simulations</h1>
        <p className="text-sm text-ink-muted dark:text-ink-dark-muted">
          Change the inputs and watch the physics happen. Changing an input restarts the run.
        </p>
      </header>

      <div className="flex flex-wrap gap-2">
        <Select
          className="w-full max-w-md"
          ariaLabel="Simulation"
          value={String(index)}
          onChange={(v) => chooseScene(Number(v))}
          options={SCENES.map((s, i) => ({ value: String(i), label: s.title, hint: s.topic }))}
        />
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        <section className="card-surface space-y-4 p-5">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wide text-ink-faint">{scene.topic}</div>
            <p className="mt-1 text-sm leading-relaxed text-ink dark:text-ink-dark">{scene.blurb}</p>
            <p className="mt-2 font-mono text-xs text-brand-700 dark:text-brand-300">{scene.formula}</p>
          </div>

          <div className="relative">
            <canvas
              ref={canvasRef}
              style={{ width: '100%', aspectRatio: `${W} / ${H}`, display: mode === '2d' ? 'block' : 'none' }}
              className="rounded-xl border border-border"
            />
            <canvas
              ref={canvas3dRef}
              style={{ width: '100%', aspectRatio: `${W} / ${H}`, display: mode === '3d' ? 'block' : 'none', touchAction: 'none' }}
              className="rounded-xl border border-border"
            />
            {mode === '3d' && !SUPPORTS_3D.has(scene.id) && (
              <p className="pointer-events-none absolute bottom-2 left-3 text-[11px] text-ink-muted">3D is not available for this experiment yet: showing 2D.</p>
            )}
            {mode === '3d' && SUPPORTS_3D.has(scene.id) && (
              <p className="pointer-events-none absolute bottom-2 left-3 text-[11px] text-ink-muted">
                Drag to rotate · scroll to zoom
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setPlaying((p) => !p)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-brand-600 px-3 py-1.5 text-sm text-white"
            >
              {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
              {playing ? 'Pause' : 'Play'}
            </button>
            <button
              onClick={() => setRestarts((n) => n + 1)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-border px-3 py-1.5 text-sm text-ink dark:border-border-dark dark:text-ink-dark"
            >
              <RotateCcw className="h-4 w-4" /> Reset
            </button>
            <div className="flex gap-1 rounded-xl bg-surface p-1 dark:bg-surface-dark-raised">
              {(['2d', '3d'] as const).map((m) => (
                <button
                  key={m}
                  onClick={() => setMode(m)}
                  className={cn(
                    'rounded-lg px-3 py-1 text-xs font-medium',
                    mode === m ? 'bg-brand-600 text-white' : 'text-ink-muted dark:text-ink-dark-muted',
                  )}
                >
                  {m.toUpperCase()}
                </button>
              ))}
            </div>
            <div className="ml-auto flex gap-1">
              {SPEEDS.map((s) => (
                <button
                  key={s}
                  onClick={() => setSpeed(s)}
                  className={cn(
                    'rounded-lg px-2.5 py-1 text-xs font-medium',
                    speed === s ? 'bg-brand-600 text-white' : 'text-ink-muted dark:text-ink-dark-muted',
                  )}
                >
                  {s}×
                </button>
              ))}
            </div>
          </div>
        </section>

        <aside className="card-surface space-y-5 p-5">
          <section className="space-y-4">
            <h2 className="text-sm font-semibold text-ink dark:text-ink-dark">Inputs</h2>
            {scene.controls.map((c) =>
              c.options ? (
                <div key={c.key} className="space-y-1.5">
                  <div className="text-xs text-ink dark:text-ink-dark">{c.label}</div>
                  <Select
                    ariaLabel={c.label}
                    value={String(params[c.key])}
                    onChange={(v) => setParams((p) => ({ ...p, [c.key]: Number(v) }))}
                    options={c.options.map((o) => ({ value: String(o.value), label: o.label }))}
                  />
                </div>
              ) : (
              <label key={c.key} className="block space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-ink dark:text-ink-dark">{c.label}</span>
                  <span className="font-mono text-ink-muted dark:text-ink-dark-muted">
                    {Number(params[c.key]).toFixed(c.step < 0.01 ? 4 : c.step < 1 ? 2 : 0)} {c.unit}
                  </span>
                </div>
                <input
                  type="range"
                  min={c.min}
                  max={c.max}
                  step={c.step}
                  value={params[c.key]}
                  onChange={(e) => setParams((p) => ({ ...p, [c.key]: Number(e.target.value) }))}
                  className="w-full accent-brand-600"
                />
              </label>
              ),
            )}
          </section>

          <section className="space-y-2">
            <h2 className="text-sm font-semibold text-ink dark:text-ink-dark">Readings</h2>
            <dl className="space-y-1.5">
              {readouts.map((r) => (
                <div key={r.label} className="flex items-baseline justify-between gap-3 text-sm">
                  <dt className="text-ink-muted dark:text-ink-dark-muted">{r.label}</dt>
                  <dd className="font-mono text-ink dark:text-ink-dark">{r.value}</dd>
                </div>
              ))}
            </dl>
          </section>
        </aside>
      </div>
    </div>
  )
}
