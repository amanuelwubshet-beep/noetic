/**
 * User-authored simulation scenarios ("custom scenarios").
 *
 * A custom scenario is plain data — no code. It defines its own scenario text,
 * its own input controls (parameters), its own state variables, and the physics
 * as safe arithmetic expressions (see expr.ts): for each state variable, the
 * expression for d(variable)/dt. The host integrates the equations at a fixed
 * step, exactly like the built-in scenes, and the scenario renders as a live
 * time-series plot. Saved locally and exported/imported as JSON.
 */

import { type Control, type Params, type Readout, type Scene } from './scenes'
import { checkExpr, tryEvaluate } from './expr'

export interface CustomVar {
  key: string
  label: string
  unit: string
  /** Starting value; a number or a safe expression over parameters. */
  initial: string
}

export interface CustomUpdate {
  key: string // which state variable this drives; d(key)/dt = expression
  expression: string
}

export interface CustomOutput {
  label: string
  expression: string
}

export interface CustomSceneDef {
  id: string
  title: string
  topic: string
  blurb: string
  formula: string
  controls: Control[]
  vars: CustomVar[]
  updates: CustomUpdate[]
  outputs: CustomOutput[]
  createdAt: number
  updatedAt: number
}

export const CUSTOM_ID_PREFIX = 'custom:'

const STORAGE_KEY = 'noetic.sim.customScenes'

/* ------------------------------ persistence ----------------------------- */

export function loadCustomScenes(): CustomSceneDef[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.map(normalizeCustomScene).filter((d): d is CustomSceneDef => d !== null)
  } catch {
    return []
  }
}

export function saveCustomScenes(list: CustomSceneDef[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list))
  } catch {
    /* storage full / unavailable — keep the in-memory copy */
  }
}

export function newCustomScene(partial?: Partial<CustomSceneDef>): CustomSceneDef {
  const now = Date.now()
  return {
    id: CUSTOM_ID_PREFIX + randomId(),
    title: 'My scenario',
    topic: 'Custom',
    blurb: 'Describe what this simulation shows.',
    formula: '',
    controls: [],
    vars: [{ key: 'x', label: 'x', unit: '', initial: '0' }],
    updates: [{ key: 'x', expression: '0' }],
    outputs: [],
    createdAt: now,
    updatedAt: now,
    ...partial,
  }
}

function randomId(): string {
  const c = globalThis.crypto
  if (c && typeof c.randomUUID === 'function') return c.randomUUID()
  return Math.random().toString(36).slice(2) + Date.now().toString(36)
}

/* ------------------------------ validation ------------------------------ */

const RESERVED_LIST = ['PI', 'pi', 'E', 'e', 'TAU', 'tau', 'g']
const IDENT = /^[A-Za-z_][A-Za-z0-9_]*$/
const RESERVED = new Set(['t', 'dt', 'PI', 'pi', 'E', 'e', 'TAU', 'tau', 'g'])

export function isValidIdent(s: string): boolean {
  return IDENT.test(s) && !RESERVED.has(s)
}

/** Return a list of human-readable problems; empty means the scenario is runnable. */
export function validateCustomScene(def: CustomSceneDef): string[] {
  const errors: string[] = []
  if (def.title.trim() === '') errors.push('Scenario needs a title.')

  // parameter keys
  const paramKeys = def.controls.map((c) => c.key)
  const seenParam = new Set<string>()
  for (const c of def.controls) {
    if (!isValidIdent(c.key)) errors.push(`Parameter key "${c.key || '(blank)'}" must start with a letter/underscore and not be reserved.`)
    if (seenParam.has(c.key)) errors.push(`Duplicate parameter key "${c.key}".`)
    seenParam.add(c.key)
    if (!(c.max >= c.min)) errors.push(`Parameter "${c.label || c.key}": max must be ≥ min.`)
    if (!(c.step > 0)) errors.push(`Parameter "${c.label || c.key}": step must be > 0.`)
    if (!Number.isFinite(c.value)) errors.push(`Parameter "${c.label || c.key}": default must be a number.`)
  }

  // state variable keys
  const varKeys = def.vars.map((v) => v.key)
  const seenVar = new Set<string>()
  for (const v of def.vars) {
    if (!isValidIdent(v.key)) errors.push(`State variable "${v.key || '(blank)'}" must start with a letter/underscore and not be reserved.`)
    if (seenVar.has(v.key)) errors.push(`Duplicate state variable "${v.key}".`)
    if (seenParam.has(v.key)) errors.push(`State variable "${v.key}" clashes with a parameter of the same name.`)
    seenVar.add(v.key)
    const initNames = [...paramKeys, ...varKeys.filter((k) => k !== v.key), ...RESERVED_LIST, 't', 'dt']
    const err = checkExpr(v.initial || '0', initNames)
    if (err) errors.push(`Initial value for "${v.key || '(blank)'}": ${err}`)
  }
  if (def.vars.length === 0) errors.push('Add at least one state variable.')

  const scopeNames = [...paramKeys, ...varKeys, 't', 'dt', ...RESERVED_LIST]

  // update expressions
  const updated = new Set<string>()
  for (const u of def.updates) {
    if (!seenVar.has(u.key)) {
      errors.push(`Update targets unknown state variable "${u.key || '(blank)'}".`)
      continue
    }
    updated.add(u.key)
    const err = checkExpr(u.expression, scopeNames)
    if (err) errors.push(`Update for "${u.key}": ${err}`)
  }
  for (const key of varKeys) {
    if (!updated.has(key)) errors.push(`State variable "${key}" has no update expression (it will stay constant; add d(${key})/dt).`)
  }

  // outputs
  for (const o of def.outputs) {
    if (o.label.trim() === '') errors.push('Output needs a label.')
    const err = checkExpr(o.expression, scopeNames)
    if (err) errors.push(`Output "${o.label || '(blank)'}": ${err}`)
  }

  return errors
}

/* ------------------------------ scene build ----------------------------- */

export interface CustomSimState {
  t: number
  vars: Record<string, number>
  hist: { t: number; v: number[] }[]
}

const HIST_MAX = 600
const COLORS = ['#2563eb', '#16a34a', '#d97706', '#dc2626', '#7c3aed', '#0891b2', '#db2777', '#65a30d']
const fmt = (x: number, d = 3) => (Number.isFinite(x) ? x.toFixed(d) : '—')

function varOrder(def: CustomSceneDef): string[] {
  return def.vars.map((v) => v.key)
}

function scopeOf(s: CustomSimState, p: Params, dt: number): Record<string, number> {
  return { t: s.t, dt, ...p, ...s.vars }
}

function addScaled(y: number[], k: number[], scale: number): number[] {
  return y.map((v, i) => v + k[i] * scale)
}

/* Evaluate d(variable)/dt for every variable at a given state snapshot. */
function derivs(order: string[], updates: Map<string, string>, p: Params, t: number, y: number[], dt: number): number[] {
  const vars: Record<string, number> = {}
  order.forEach((key, i) => { vars[key] = y[i] ?? 0 })
  const scope: Record<string, number> = { t, dt, ...p, ...vars }
  return order.map((key) => {
    const expr = updates.get(key)
    if (!expr || expr.trim() === '') return 0
    const r = tryEvaluate(expr, scope)
    return r.ok && Number.isFinite(r.value) ? r.value : 0
  })
}

function initialValue(v: CustomVar, p: Params, partial: Record<string, number>): number {
  const scope: Record<string, number> = { t: 0, dt: 0, ...p, ...partial }
  const r = tryEvaluate(v.initial || '0', scope)
  if (r.ok && Number.isFinite(r.value)) return r.value
  const numeric = Number(v.initial)
  return Number.isFinite(numeric) ? numeric : 0
}

/** Build a runnable Scene from a custom scenario definition. */
export function sceneFromCustom(def: CustomSceneDef): Scene<CustomSimState> {
  const order = varOrder(def)
  const updates = new Map(def.updates.map((u) => [u.key, u.expression]))

  return {
    id: def.id,
    title: def.title,
    topic: def.topic,
    blurb: def.blurb,
    formula: def.formula,
    controls: def.controls,
    create(p: Params): CustomSimState {
      const vars: Record<string, number> = {}
      for (const v of def.vars) {
        vars[v.key] = initialValue(v, p, vars)
      }
      return { t: 0, vars, hist: [{ t: 0, v: order.map((k) => vars[k] ?? 0) }] }
    },
    step(s: CustomSimState, p: Params, dt: number): void {
      // 4th-order Runge–Kutta over the user-defined derivative expressions.
      const t = s.t
      const y0 = order.map((k) => s.vars[k] ?? 0)
      const k1 = derivs(order, updates, p, t, y0, dt)
      const k2 = derivs(order, updates, p, t + dt / 2, addScaled(y0, k1, dt / 2), dt)
      const k3 = derivs(order, updates, p, t + dt / 2, addScaled(y0, k2, dt / 2), dt)
      const k4 = derivs(order, updates, p, t + dt, addScaled(y0, k3, dt), dt)
      const next: Record<string, number> = { ...s.vars }
      order.forEach((key, i) => {
        const candidate = y0[i] + (dt / 6) * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i])
        if (Number.isFinite(candidate)) next[key] = candidate // otherwise hold last good value
      })
      s.vars = next
      s.t += dt
      s.hist.push({ t: s.t, v: order.map((k) => s.vars[k] ?? 0) })
      if (s.hist.length > HIST_MAX) s.hist.shift()
    },
    draw(ctx, s, _p, w, h): void {
      drawTimeSeries(ctx, s, order, def, w, h)
    },
    readouts(s: CustomSimState, p: Params): Readout[] {
      const out: Readout[] = [{ label: 'Time', value: `${fmt(s.t, 2)} s` }]
      for (const v of def.vars) {
        const val = s.vars[v.key] ?? 0
        out.push({ label: v.label || v.key, value: `${fmt(val)}${v.unit ? ' ' + v.unit : ''}` })
      }
      const scope = scopeOf(s, p, 0)
      for (const o of def.outputs) {
        const r = tryEvaluate(o.expression, scope)
        out.push({ label: o.label || 'Output', value: r.ok ? fmt(r.value) : '—' })
      }
      return out
    },
  }
}

/* ------------------------------ drawing -------------------------------- */

function drawTimeSeries(ctx: CanvasRenderingContext2D, s: CustomSimState, order: string[], def: CustomSceneDef, w: number, h: number): void {
  const padL = 8
  const padR = 8
  const padT = 10
  const padB = 16
  const plotW = Math.max(1, w - padL - padR)
  const plotH = Math.max(1, h - padT - padB)

  // frame
  ctx.strokeStyle = '#cbd5e1'
  ctx.lineWidth = 1
  ctx.strokeRect(padL, padT, plotW, plotH)

  const hist = s.hist
  if (hist.length === 0 || order.length === 0) return

  // shared y-range across all series for readability
  let lo = Infinity
  let hi = -Infinity
  for (const pt of hist) {
    for (const val of pt.v) {
      if (Number.isFinite(val)) {
        if (val < lo) lo = val
        if (val > hi) hi = val
      }
    }
  }
  if (!Number.isFinite(lo) || !Number.isFinite(hi)) return
  if (lo === hi) {
    lo -= 1
    hi += 1
  }
  const span = hi - lo
  lo -= span * 0.05
  hi += span * 0.05

  const tMax = hist[hist.length - 1].t || 1
  const tMin = hist[0].t
  const tSpan = Math.max(1e-9, tMax - tMin)

  const xOf = (t: number) => padL + ((t - tMin) / tSpan) * plotW
  const yOf = (v: number) => padT + plotH - ((v - lo) / (hi - lo)) * plotH

  // zero line
  if (lo < 0 && hi > 0) {
    ctx.strokeStyle = 'rgba(100,116,139,0.4)'
    ctx.beginPath()
    ctx.moveTo(padL, yOf(0))
    ctx.lineTo(padL + plotW, yOf(0))
    ctx.stroke()
  }

  order.forEach((_key, idx) => {
    ctx.strokeStyle = COLORS[idx % COLORS.length]
    ctx.lineWidth = 1.75
    ctx.beginPath()
    let started = false
    for (const pt of hist) {
      const v = pt.v[idx]
      if (!Number.isFinite(v)) continue
      const x = xOf(pt.t)
      const y = yOf(v)
      if (!started) {
        ctx.moveTo(x, y)
        started = true
      } else {
        ctx.lineTo(x, y)
      }
    }
    ctx.stroke()
  })

  // legend
  ctx.font = '11px system-ui, sans-serif'
  let lx = padL + 6
  const ly = padT + 12
  for (let idx = 0; idx < order.length; idx++) {
    const label = def.vars[idx]?.label || order[idx]
    ctx.fillStyle = COLORS[idx % COLORS.length]
    ctx.fillRect(lx, ly - 7, 10, 3)
    ctx.fillText(label, lx + 14, ly)
    lx += 14 + ctx.measureText(label).width + 14
    if (lx > w - 60) break
  }
}

/* ------------------------------ import/export --------------------------- */

export function exportCustomScene(def: CustomSceneDef): string {
  return JSON.stringify(def, null, 2)
}

export function parseCustomScene(json: string): CustomSceneDef {
  const parsed = JSON.parse(json)
  const def = normalizeCustomScene(parsed)
  if (!def) throw new Error('Not a valid custom scenario.')
  return def
}

function normalizeCustomScene(raw: unknown): CustomSceneDef | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  const num = (x: unknown, d: number) => (typeof x === 'number' && Number.isFinite(x) ? x : d)
  const str = (x: unknown, d: string) => (typeof x === 'string' ? x : d)
  const controls: Control[] = Array.isArray(r.controls)
    ? r.controls.map((c) => normalizeControl(c)).filter((c): c is Control => c !== null)
    : []
  const vars: CustomVar[] = Array.isArray(r.vars)
    ? r.vars
        .map((v) => {
          if (!v || typeof v !== 'object') return null
          const vo = v as Record<string, unknown>
          return { key: str(vo.key, ''), label: str(vo.label, ''), unit: str(vo.unit, ''), initial: str(vo.initial, '0') }
        })
        .filter((v): v is CustomVar => v !== null)
    : []
  const updates: CustomUpdate[] = Array.isArray(r.updates)
    ? r.updates
        .map((u) => {
          if (!u || typeof u !== 'object') return null
          const uo = u as Record<string, unknown>
          return { key: str(uo.key, ''), expression: str(uo.expression, '0') }
        })
        .filter((u): u is CustomUpdate => u !== null)
    : []
  const outputs: CustomOutput[] = Array.isArray(r.outputs)
    ? r.outputs
        .map((o) => {
          if (!o || typeof o !== 'object') return null
          const oo = o as Record<string, unknown>
          return { label: str(oo.label, ''), expression: str(oo.expression, '0') }
        })
        .filter((o): o is CustomOutput => o !== null)
    : []
  const rawId = typeof r.id === 'string' ? r.id : ''
  return {
    id: rawId.startsWith(CUSTOM_ID_PREFIX) ? rawId : CUSTOM_ID_PREFIX + randomId(),
    title: str(r.title, 'My scenario'),
    topic: str(r.topic, 'Custom'),
    blurb: str(r.blurb, ''),
    formula: str(r.formula, ''),
    controls,
    vars,
    updates,
    outputs,
    createdAt: num(r.createdAt, Date.now()),
    updatedAt: num(r.updatedAt, Date.now()),
  }
}

function normalizeControl(raw: unknown): Control | null {
  if (!raw || typeof raw !== 'object') return null
  const c = raw as Record<string, unknown>
  const num = (x: unknown, d: number) => (typeof x === 'number' && Number.isFinite(x) ? x : d)
  const key = typeof c.key === 'string' ? c.key : ''
  if (key === '') return null
  const min = num(c.min, 0)
  const max = num(c.max, 1)
  const value = num(c.value, min)
  return {
    key,
    label: typeof c.label === 'string' ? c.label : key,
    min,
    max: max >= min ? max : min,
    step: num(c.step, 0.1) > 0 ? num(c.step, 0.1) : 0.1,
    value: Math.min(max >= min ? max : min, Math.max(min, value)),
    unit: typeof c.unit === 'string' ? c.unit : '',
  }
}

export function isCustomSceneId(id: string): boolean {
  return id.startsWith(CUSTOM_ID_PREFIX)
}
