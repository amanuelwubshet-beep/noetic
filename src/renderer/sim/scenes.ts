/**
 * Physics scenes for the Simulations section. Each scene is a small, fixed-step
 * model: create() sets the start state, step() advances it by dt seconds, draw()
 * paints one frame on a canvas, and readouts() lists the live numbers.
 * Units are SI unless a control says otherwise (densities in kg/m³, lengths in m).
 */

export type Params = Record<string, number>

export interface Control {
  key: string
  label: string
  min: number
  max: number
  step: number
  value: number
  unit: string
  /** When set, the control is a dropdown of these numeric choices instead of a slider. */
  options?: { value: number; label: string }[]
}

export interface Readout {
  label: string
  value: string
}

export interface Scene<S> {
  id: string
  title: string
  topic: string
  blurb: string
  formula: string
  controls: Control[]
  create(p: Params): S
  step(s: S, p: Params, dt: number): void
  draw(ctx: CanvasRenderingContext2D, s: S, p: Params, w: number, h: number): void
  readouts(s: S, p: Params): Readout[]
}

const G = 9.8
const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x))
const fmt = (x: number, d = 2) => (Number.isFinite(x) ? x.toFixed(d) : '—')

/* ------------------------------ Buoyancy ------------------------------ */

interface BuoyancyState {
  z: number // height of the block's top above the water surface (m)
  v: number // vertical velocity (m/s)
}

const buoyancy: Scene<BuoyancyState> = {
  id: 'buoyancy',
  title: 'Buoyancy',
  topic: 'Fluid mechanics',
  blurb: 'A block is dropped into water. The upward buoyant force equals the weight of the water it pushes aside (Archimedes’ principle).',
  formula: 'F_b = ρ_fluid · g · V_submerged     W = ρ_block · g · V',
  controls: [
    { key: 'objD', label: 'Block density', min: 100, max: 2000, step: 10, value: 600, unit: 'kg/m³' },
    { key: 'fluidD', label: 'Fluid density', min: 800, max: 1500, step: 10, value: 1000, unit: 'kg/m³' },
  ],
  create: () => ({ z: 2.5, v: 0 }),
  step(s, p, dt) {
    const h = 1 // block height (m), cross-section 1 m²
    const sub = clamp((h - s.z) / h, 0, 1) // fraction of the block under the surface
    const buoy = p.fluidD * G * h * sub
    const weight = p.objD * G * h
    const damping = 0.6 * sub + 0.05
    const a = (buoy - weight) / (p.objD * h) - damping * s.v
    s.v += a * dt
    s.z += s.v * dt
    if (s.z - h < -4) {
      s.z = -4 + h
      s.v = 0
    }
  },
  draw(ctx, s, p, w, h) {
    const scale = (h - 40) / 8
    const yOf = (z: number) => h / 2 - z * scale
    ctx.fillStyle = 'rgba(96,165,250,0.35)'
    ctx.fillRect(0, h / 2, w, h / 2)
    ctx.strokeStyle = 'rgba(37,99,235,0.7)'
    ctx.beginPath()
    ctx.moveTo(0, h / 2)
    ctx.lineTo(w, h / 2)
    ctx.stroke()
    const bw = w * 0.14
    const top = yOf(s.z)
    ctx.fillStyle = p.objD > p.fluidD ? '#7c83c9' : '#c9f26b'
    ctx.fillRect(w / 2 - bw / 2, top, bw, scale * 1)
    ctx.strokeStyle = '#1f2330'
    ctx.strokeRect(w / 2 - bw / 2, top, bw, scale * 1)
  },
  readouts(s, p) {
    const h = 1
    const sub = clamp((h - s.z) / h, 0, 1)
    const buoy = p.fluidD * G * h * sub
    const weight = p.objD * G * h
    const net = buoy - weight
    const state = Math.abs(p.objD - p.fluidD) < 1 ? 'neutral' : p.objD < p.fluidD ? 'floats' : 'sinks'
    return [
      { label: 'Submerged', value: `${fmt(sub * 100, 0)} %` },
      { label: 'Weight', value: `${fmt(weight, 0)} N` },
      { label: 'Buoyant force', value: `${fmt(buoy, 0)} N` },
      { label: 'Net force (up +)', value: `${fmt(net, 0)} N` },
      { label: 'Behaviour', value: state },
    ]
  },
}

/* ------------------------------ Viscosity ----------------------------- */

interface ViscosityState {
  y: number // depth of the ball below the top of the fluid (m)
  v: number // speed, positive downward (m/s)
}

const VISC_R = 0.05 // ball radius (m)
const VISC_DEPTH = 20 // fluid depth shown (m)

const viscosity: Scene<ViscosityState> = {
  id: 'viscosity',
  title: 'Viscosity and falling bodies',
  topic: 'Fluid mechanics',
  blurb: 'A ball falls through a fluid. Viscous drag grows with speed until it balances the weight, giving a steady terminal velocity.',
  formula: 'Stokes drag F = 6πηrv     v_t = 2r²(ρ_s − ρ_f)g / 9η',
  controls: [
    { key: 'visc', label: 'Viscosity η', min: 0.05, max: 2, step: 0.05, value: 0.5, unit: 'Pa·s' },
    { key: 'ballD', label: 'Ball density', min: 1000, max: 4000, step: 50, value: 2000, unit: 'kg/m³' },
    { key: 'fluidD', label: 'Fluid density', min: 800, max: 1500, step: 10, value: 1000, unit: 'kg/m³' },
  ],
  create: () => ({ y: 0.5, v: 0 }),
  step(s, p, dt) {
    const r = VISC_R
    const V = (4 / 3) * Math.PI * r * r * r
    const m = p.ballD * V
    const weight = p.ballD * V * G
    const buoy = p.fluidD * V * G
    const stokes = 6 * Math.PI * p.visc * r * s.v
    const quad = 0.5 * p.fluidD * 0.47 * Math.PI * r * r * s.v * Math.abs(s.v)
    const net = weight - buoy - stokes - quad
    s.v += (net / m) * dt
    s.y += s.v * dt
    if (s.y > VISC_DEPTH - 0.5) {
      s.y = VISC_DEPTH - 0.5
      s.v = 0
    }
    if (s.y < 0.2) {
      s.y = 0.2
      if (s.v < 0) s.v = 0
    }
  },
  draw(ctx, s, p, w, h) {
    const yOf = (y: number) => 20 + (y / VISC_DEPTH) * (h - 40)
    const alpha = clamp(0.15 + p.visc * 0.25, 0.15, 0.75)
    ctx.fillStyle = `rgba(20,184,166,${alpha})`
    ctx.fillRect(0, 0, w, h)
    ctx.fillStyle = '#1f2330'
    const rpx = Math.max(4, (VISC_R / VISC_DEPTH) * (h - 40) * 3)
    ctx.beginPath()
    ctx.arc(w / 2, yOf(s.y), rpx, 0, Math.PI * 2)
    ctx.fillStyle = '#5b5bf0'
    ctx.fill()
  },
  readouts(s, p) {
    const r = VISC_R
    const vt = (2 * r * r * (p.ballD - p.fluidD) * G) / (9 * p.visc)
    const re = (p.fluidD * Math.abs(s.v) * 2 * r) / p.visc
    return [
      { label: 'Speed', value: `${fmt(Math.abs(s.v), 2)} m/s` },
      { label: 'Terminal speed (Stokes)', value: `${fmt(vt, 2)} m/s` },
      { label: 'Reynolds number', value: fmt(re, 2) },
      { label: 'Depth', value: `${fmt(s.y, 2)} m` },
    ]
  },
}

/* ------------------------- Energy transfer ---------------------------- */

interface PendulumState {
  th: number // angle from vertical (rad)
  w: number // angular velocity (rad/s)
  heat: number // energy lost to friction per kg (J/kg)
}

const pendulum: Scene<PendulumState> = {
  id: 'energy',
  title: 'Energy transfer',
  topic: 'Energy',
  blurb: 'A pendulum swings. Gravitational potential energy turns into kinetic energy and back. Friction turns the rest into thermal energy.',
  formula: 'KE = ½m(Lω)²    PE = mgL(1 − cos θ)    Heat rate = cω²·mL²',
  controls: [
    { key: 'len', label: 'Length', min: 0.5, max: 3, step: 0.1, value: 2, unit: 'm' },
    { key: 'angle', label: 'Release angle', min: 5, max: 80, step: 1, value: 50, unit: '°' },
    { key: 'damp', label: 'Friction', min: 0, max: 0.5, step: 0.01, value: 0.05, unit: '1/s' },
  ],
  create: (p) => ({ th: (p.angle * Math.PI) / 180, w: 0, heat: 0 }),
  step(s, p, dt) {
    const L = p.len
    const a = -(G / L) * Math.sin(s.th) - p.damp * s.w
    s.w += a * dt
    s.th += s.w * dt
    s.heat += p.damp * (L * s.w) * (L * s.w) * dt
  },
  draw(ctx, s, p, w, h) {
    const pivotX = w * 0.35
    const pivotY = 40
    const L = p.len
    const len = ((h - 80) * L) / 3
    const bx = pivotX + len * Math.sin(s.th)
    const by = pivotY + len * Math.cos(s.th)
    ctx.strokeStyle = '#2a2b2f'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.moveTo(pivotX, pivotY)
    ctx.lineTo(bx, by)
    ctx.stroke()
    ctx.fillStyle = '#5b5bf0'
    ctx.beginPath()
    ctx.arc(bx, by, 14, 0, Math.PI * 2)
    ctx.fill()
    // energy bars on the right
    const e = energies(s, p)
    const maxE = Math.max(1, e.total)
    const bars = [
      { label: 'Kinetic', v: e.ke, color: '#f59e0b' },
      { label: 'Potential', v: e.pe, color: '#5b5bf0' },
      { label: 'Thermal', v: e.heat, color: '#ef4444' },
    ]
    bars.forEach((b, i) => {
      const x = w * 0.66 + i * 60
      const bh = ((h - 90) * b.v) / maxE
      ctx.fillStyle = b.color
      ctx.fillRect(x, h - 40 - bh, 36, bh)
      ctx.fillStyle = '#1f2330'
      ctx.font = '12px Inter, sans-serif'
      ctx.fillText(b.label, x - 2, h - 22)
    })
  },
  readouts(s, p) {
    const e = energies(s, p)
    return [
      { label: 'Kinetic energy', value: `${fmt(e.ke, 2)} J/kg` },
      { label: 'Potential energy', value: `${fmt(e.pe, 2)} J/kg` },
      { label: 'Thermal energy', value: `${fmt(e.heat, 2)} J/kg` },
      { label: 'Total (conserved sum)', value: `${fmt(e.total, 2)} J/kg` },
    ]
  },
}

function energies(s: PendulumState, p: Params) {
  const ke = 0.5 * (p.len * s.w) * (p.len * s.w)
  const pe = G * p.len * (1 - Math.cos(s.th))
  return { ke, pe, heat: s.heat, total: ke + pe + s.heat }
}

/* ----------------------------- Projectile ----------------------------- */

interface ProjectileState {
  x: number
  y: number
  vx: number
  vy: number
  t: number
  trail: [number, number][]
  landed: boolean
  maxH: number
  range: number
}

const projectile: Scene<ProjectileState> = {
  id: 'motion',
  title: 'Complex motion',
  topic: 'Motion',
  blurb: 'A projectile flies under gravity. Air drag slows it more the faster it moves, so the real path is shorter than the ideal parabola.',
  formula: 'a = −k·|v|·v + g     (ideal, k = 0: range = v² sin 2θ / g)',
  controls: [
    { key: 'speed', label: 'Launch speed', min: 5, max: 80, step: 1, value: 35, unit: 'm/s' },
    { key: 'angle', label: 'Launch angle', min: 5, max: 85, step: 1, value: 45, unit: '°' },
    { key: 'drag', label: 'Air drag k', min: 0, max: 0.02, step: 0.0005, value: 0.002, unit: '1/m' },
    { key: 'g', label: 'Gravity', min: 1.6, max: 9.8, step: 0.1, value: 9.8, unit: 'm/s²' },
  ],
  create: (p) => {
    const a = (p.angle * Math.PI) / 180
    return { x: 0, y: 0, vx: p.speed * Math.cos(a), vy: p.speed * Math.sin(a), t: 0, trail: [[0, 0]], landed: false, maxH: 0, range: 0 }
  },
  step(s, p, dt) {
    if (s.landed) return
    const sp = Math.hypot(s.vx, s.vy)
    const ax = -p.drag * sp * s.vx
    const ay = -p.g - p.drag * sp * s.vy
    s.vx += ax * dt
    s.vy += ay * dt
    s.x += s.vx * dt
    s.y += s.vy * dt
    s.t += dt
    s.maxH = Math.max(s.maxH, s.y)
    if (Math.round(s.t / dt) % 4 === 0) s.trail.push([s.x, s.y])
    if (s.y < 0 && s.t > 0.05) {
      s.landed = true
      s.y = 0
      s.range = s.x
      s.trail.push([s.x, 0])
    }
  },
  draw(ctx, s, p, w, h) {
    const a = (p.angle * Math.PI) / 180
    const vy0 = p.speed * Math.sin(a)
    const idealRange = (p.speed * p.speed * Math.sin(2 * a)) / p.g
    const idealH = (vy0 * vy0) / (2 * p.g)
    const sx = (w - 40) / Math.max(20, idealRange * 1.15)
    const sy = (h - 60) / Math.max(10, idealH * 1.15)
    const sc = Math.min(sx, sy)
    const X = (x: number) => 20 + x * sc
    const Y = (y: number) => h - 30 - y * sc
    ctx.strokeStyle = '#2a2b2f'
    ctx.beginPath()
    ctx.moveTo(0, h - 30)
    ctx.lineTo(w, h - 30)
    ctx.stroke()
    ctx.strokeStyle = 'rgba(91,91,240,0.6)'
    ctx.lineWidth = 2
    ctx.beginPath()
    s.trail.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(X(x), Y(y)) : ctx.lineTo(X(x), Y(y))))
    ctx.stroke()
    ctx.lineWidth = 1
    ctx.fillStyle = '#5b5bf0'
    ctx.beginPath()
    ctx.arc(X(s.x), Y(s.y), 6, 0, Math.PI * 2)
    ctx.fill()
  },
  readouts(s) {
    const sp = Math.hypot(s.vx, s.vy)
    return [
      { label: 'Horizontal distance', value: `${fmt(s.x, 1)} m` },
      { label: 'Height', value: `${fmt(s.y, 1)} m` },
      { label: 'Highest point', value: `${fmt(s.maxH, 1)} m` },
      { label: 'Speed', value: `${fmt(sp, 1)} m/s` },
      { label: 'Landed range', value: s.landed ? `${fmt(s.range, 1)} m` : 'in flight' },
    ]
  },
}

/* --------------------------- Reactions ------------------------------ */

interface Particle {
  x: number
  y: number
  vx: number
  vy: number
  kind: 'A' | 'B' | 'C'
  color: string
}

interface Puff {
  x: number
  y: number
  age: number
  kind: 'heat' | 'absorb'
}

interface ReactionState {
  ps: Particle[]
  puffs: Puff[]
  heat: number // energy released (+) or absorbed (−), scaled
  reactions: number
  released: number
  absorbed: number
}

type Kind = 'metal' | 'halogen' | 'noble' | 'nonmetal' | 'oxygen' | 'hydrogen' | 'compound'

interface Element {
  symbol: string
  label: string
  colour: string
  kind: Kind
  valence: number // typical charge for metals (used to write formulas)
}

/** Forty reactants: elements and simple substances that can be chosen. */
export const ELEMENTS: Element[] = [
  { symbol: 'H₂', label: 'Hydrogen (H₂)', colour: '#e5e7eb', kind: 'hydrogen', valence: 1 },
  { symbol: 'He', label: 'Helium (He)', colour: '#fde68a', kind: 'noble', valence: 0 },
  { symbol: 'Li', label: 'Lithium (Li)', colour: '#e2e8f0', kind: 'metal', valence: 1 },
  { symbol: 'Be', label: 'Beryllium (Be)', colour: '#a3a3a3', kind: 'metal', valence: 2 },
  { symbol: 'B', label: 'Boron (B)', colour: '#6b7280', kind: 'nonmetal', valence: 0 },
  { symbol: 'C', label: 'Carbon (C)', colour: '#4b5563', kind: 'nonmetal', valence: 0 },
  { symbol: 'N₂', label: 'Nitrogen (N₂)', colour: '#a78bfa', kind: 'nonmetal', valence: 0 },
  { symbol: 'O₂', label: 'Oxygen (O₂)', colour: '#60a5fa', kind: 'oxygen', valence: 0 },
  { symbol: 'F₂', label: 'Fluorine (F₂)', colour: '#bef264', kind: 'halogen', valence: 1 },
  { symbol: 'Ne', label: 'Neon (Ne)', colour: '#fb7185', kind: 'noble', valence: 0 },
  { symbol: 'Na', label: 'Sodium (Na)', colour: '#fbbf24', kind: 'metal', valence: 1 },
  { symbol: 'Mg', label: 'Magnesium (Mg)', colour: '#d4d4d8', kind: 'metal', valence: 2 },
  { symbol: 'Al', label: 'Aluminium (Al)', colour: '#cbd5e1', kind: 'metal', valence: 3 },
  { symbol: 'Si', label: 'Silicon (Si)', colour: '#475569', kind: 'nonmetal', valence: 0 },
  { symbol: 'P', label: 'Phosphorus (P)', colour: '#f97316', kind: 'nonmetal', valence: 0 },
  { symbol: 'S', label: 'Sulfur (S)', colour: '#facc15', kind: 'nonmetal', valence: 0 },
  { symbol: 'Cl₂', label: 'Chlorine (Cl₂)', colour: '#84cc16', kind: 'halogen', valence: 1 },
  { symbol: 'Ar', label: 'Argon (Ar)', colour: '#c4b5fd', kind: 'noble', valence: 0 },
  { symbol: 'K', label: 'Potassium (K)', colour: '#f5d0fe', kind: 'metal', valence: 1 },
  { symbol: 'Ca', label: 'Calcium (Ca)', colour: '#e5e5e5', kind: 'metal', valence: 2 },
  { symbol: 'Ti', label: 'Titanium (Ti)', colour: '#94a3b8', kind: 'metal', valence: 4 },
  { symbol: 'Cr', label: 'Chromium (Cr)', colour: '#a1a1aa', kind: 'metal', valence: 3 },
  { symbol: 'Mn', label: 'Manganese (Mn)', colour: '#64748b', kind: 'metal', valence: 2 },
  { symbol: 'Fe', label: 'Iron (Fe)', colour: '#9ca3af', kind: 'metal', valence: 3 },
  { symbol: 'Co', label: 'Cobalt (Co)', colour: '#3b82f6', kind: 'metal', valence: 2 },
  { symbol: 'Ni', label: 'Nickel (Ni)', colour: '#a8a29e', kind: 'metal', valence: 2 },
  { symbol: 'Cu', label: 'Copper (Cu)', colour: '#c2410c', kind: 'metal', valence: 2 },
  { symbol: 'Zn', label: 'Zinc (Zn)', colour: '#cbd5e1', kind: 'metal', valence: 2 },
  { symbol: 'Br₂', label: 'Bromine (Br₂)', colour: '#b45309', kind: 'halogen', valence: 1 },
  { symbol: 'Kr', label: 'Krypton (Kr)', colour: '#e0e7ff', kind: 'noble', valence: 0 },
  { symbol: 'Ag', label: 'Silver (Ag)', colour: '#f1f5f9', kind: 'metal', valence: 1 },
  { symbol: 'Sn', label: 'Tin (Sn)', colour: '#cbd5e1', kind: 'metal', valence: 2 },
  { symbol: 'I₂', label: 'Iodine (I₂)', colour: '#7c3aed', kind: 'halogen', valence: 1 },
  { symbol: 'Ba', label: 'Barium (Ba)', colour: '#e7e5e4', kind: 'metal', valence: 2 },
  { symbol: 'Pt', label: 'Platinum (Pt)', colour: '#e2e8f0', kind: 'metal', valence: 2 },
  { symbol: 'Au', label: 'Gold (Au)', colour: '#facc15', kind: 'metal', valence: 3 },
  { symbol: 'Hg', label: 'Mercury (Hg)', colour: '#d1d5db', kind: 'metal', valence: 2 },
  { symbol: 'Pb', label: 'Lead (Pb)', colour: '#52525b', kind: 'metal', valence: 2 },
  { symbol: 'H₂O', label: 'Water (H₂O)', colour: '#93c5fd', kind: 'compound', valence: 0 },
  { symbol: 'CH₄', label: 'Methane (CH₄)', colour: '#fef08a', kind: 'compound', valence: 0 },
  { symbol: 'HCl', label: 'Hydrochloric acid (HCl)', colour: '#d9f99d', kind: 'compound', valence: 0 },
  { symbol: 'H₂SO₄', label: 'Sulfuric acid (H₂SO₄)', colour: '#fde68a', kind: 'compound', valence: 0 },
  { symbol: 'HNO₃', label: 'Nitric acid (HNO₃)', colour: '#fef9c3', kind: 'compound', valence: 0 },
  { symbol: 'CH₃COOH', label: 'Acetic acid (CH₃COOH)', colour: '#f5f5f4', kind: 'compound', valence: 0 },
  { symbol: 'H₃PO₄', label: 'Phosphoric acid (H₃PO₄)', colour: '#fef3c7', kind: 'compound', valence: 0 },
  { symbol: 'NaOH', label: 'Sodium hydroxide (NaOH)', colour: '#f1f5f9', kind: 'compound', valence: 0 },
  { symbol: 'KOH', label: 'Potassium hydroxide (KOH)', colour: '#e0f2fe', kind: 'compound', valence: 0 },
  { symbol: 'Ca(OH)₂', label: 'Calcium hydroxide (Ca(OH)₂)', colour: '#f8fafc', kind: 'compound', valence: 0 },
  { symbol: 'NH₃', label: 'Ammonia (NH₃)', colour: '#ddd6fe', kind: 'compound', valence: 0 },
  { symbol: 'NaCl', label: 'Sodium chloride (NaCl)', colour: '#ffffff', kind: 'compound', valence: 0 },
  { symbol: 'KNO₃', label: 'Potassium nitrate (KNO₃)', colour: '#fafaf9', kind: 'compound', valence: 0 },
  { symbol: 'AgNO₃', label: 'Silver nitrate (AgNO₃)', colour: '#e7e5e4', kind: 'compound', valence: 0 },
  { symbol: 'CuSO₄', label: 'Copper(II) sulfate (CuSO₄)', colour: '#38bdf8', kind: 'compound', valence: 0 },
  { symbol: 'BaCl₂', label: 'Barium chloride (BaCl₂)', colour: '#f5f5f4', kind: 'compound', valence: 0 },
  { symbol: 'Na₂CO₃', label: 'Sodium carbonate (Na₂CO₃)', colour: '#fafafa', kind: 'compound', valence: 0 },
  { symbol: 'NaHCO₃', label: 'Sodium bicarbonate (NaHCO₃)', colour: '#fafafa', kind: 'compound', valence: 0 },
  { symbol: 'CaCO₃', label: 'Calcium carbonate (CaCO₃)', colour: '#f5f5f4', kind: 'compound', valence: 0 },
  { symbol: 'NH₄Cl', label: 'Ammonium chloride (NH₄Cl)', colour: '#f0fdfa', kind: 'compound', valence: 0 },
  { symbol: 'NH₄NO₃', label: 'Ammonium nitrate (NH₄NO₃)', colour: '#f0fdfa', kind: 'compound', valence: 0 },
  { symbol: 'Na₂SO₄', label: 'Sodium sulfate (Na₂SO₄)', colour: '#fafafa', kind: 'compound', valence: 0 },
  { symbol: 'CaO', label: 'Calcium oxide (CaO)', colour: '#e5e7eb', kind: 'compound', valence: 0 },
  { symbol: 'MgO', label: 'Magnesium oxide (MgO)', colour: '#f5f5f4', kind: 'compound', valence: 0 },
  { symbol: 'CuO', label: 'Copper(II) oxide (CuO)', colour: '#1f2937', kind: 'compound', valence: 0 },
  { symbol: 'ZnO', label: 'Zinc oxide (ZnO)', colour: '#fafaf9', kind: 'compound', valence: 0 },
  { symbol: 'Al₂O₃', label: 'Aluminium oxide (Al₂O₃)', colour: '#e7e5e4', kind: 'compound', valence: 0 },
  { symbol: 'SO₂', label: 'Sulfur dioxide (SO₂)', colour: '#fde047', kind: 'compound', valence: 0 },
  { symbol: 'SO₃', label: 'Sulfur trioxide (SO₃)', colour: '#fef08a', kind: 'compound', valence: 0 },
  { symbol: 'CO', label: 'Carbon monoxide (CO)', colour: '#9ca3af', kind: 'compound', valence: 0 },
  { symbol: 'NO', label: 'Nitric oxide (NO)', colour: '#fca5a5', kind: 'compound', valence: 0 },
  { symbol: 'NO₂', label: 'Nitrogen dioxide (NO₂)', colour: '#fb923c', kind: 'compound', valence: 0 },
  { symbol: 'H₂O₂', label: 'Hydrogen peroxide (H₂O₂)', colour: '#bae6fd', kind: 'compound', valence: 0 },
  { symbol: 'H₂S', label: 'Hydrogen sulfide (H₂S)', colour: '#fef9c3', kind: 'compound', valence: 0 },
  { symbol: 'C₂H₆', label: 'Ethane (C₂H₆)', colour: '#e0f2fe', kind: 'compound', valence: 0 },
  { symbol: 'C₂H₄', label: 'Ethene (C₂H₄)', colour: '#e0f2fe', kind: 'compound', valence: 0 },
  { symbol: 'C₂H₅OH', label: 'Ethanol (C₂H₅OH)', colour: '#bfdbfe', kind: 'compound', valence: 0 },
  { symbol: 'C₃H₈', label: 'Propane (C₃H₈)', colour: '#e0f2fe', kind: 'compound', valence: 0 },
  { symbol: 'C₆H₁₂O₆', label: 'Glucose (C₆H₁₂O₆)', colour: '#f5f5f4', kind: 'compound', valence: 0 },
  { symbol: 'C₆H₆', label: 'Benzene (C₆H₆)', colour: '#fde68a', kind: 'compound', valence: 0 },
  { symbol: 'FeCl₃', label: 'Iron(III) chloride (FeCl₃)', colour: '#a16207', kind: 'compound', valence: 0 },
  { symbol: 'MgCl₂', label: 'Magnesium chloride (MgCl₂)', colour: '#f5f5f4', kind: 'compound', valence: 0 },
  { symbol: 'KCl', label: 'Potassium chloride (KCl)', colour: '#fafafa', kind: 'compound', valence: 0 },
  { symbol: 'CaCl₂', label: 'Calcium chloride (CaCl₂)', colour: '#f5f5f4', kind: 'compound', valence: 0 },
]

const SUB = '₀₁₂₃₄₅₆₇₈₉'
const sub = (n: number) => (n === 1 ? '' : String(n).split('').map((d) => SUB[Number(d)]).join(''))

/** The metal's own symbol, from the element label. */
const sym = (e: Element) => e.symbol

/** Reactions with exact equations and enthalpy changes (kJ/mol, scaled for display). */
const REACTION_TABLE: { a: string; b: string; product: string; dH: number; colour: string; equation: string }[] = [
  { a: 'H₂', b: 'O₂', product: 'H₂O', dH: -286, colour: '#38bdf8', equation: 'H₂ + ½O₂ → H₂O' },
  { a: 'Na', b: 'Cl₂', product: 'NaCl', dH: -411, colour: '#f8fafc', equation: '2Na + Cl₂ → 2NaCl' },
  { a: 'H₂', b: 'Cl₂', product: 'HCl', dH: -185, colour: '#bef264', equation: 'H₂ + Cl₂ → 2HCl' },
  { a: 'C', b: 'O₂', product: 'CO₂', dH: -394, colour: '#6b7280', equation: 'C + O₂ → CO₂' },
  { a: 'N₂', b: 'H₂', product: 'NH₃', dH: -46, colour: '#c4b5fd', equation: 'N₂ + 3H₂ → 2NH₃' },
  { a: 'Fe', b: 'O₂', product: 'Fe₂O₃', dH: -824, colour: '#b45309', equation: '4Fe + 3O₂ → 2Fe₂O₃' },
  { a: 'N₂', b: 'O₂', product: 'NO', dH: 90, colour: '#fca5a5', equation: 'N₂ + O₂ → 2NO' },
  { a: 'H₂', b: 'I₂', product: 'HI', dH: 53, colour: '#c084fc', equation: 'H₂ + I₂ → 2HI' },
  { a: 'Na', b: 'H₂O', product: 'NaOH', dH: -184, colour: '#e2e8f0', equation: '2Na + 2H₂O → 2NaOH + H₂' },
  { a: 'CH₄', b: 'O₂', product: 'CO₂', dH: -890, colour: '#94a3b8', equation: 'CH₄ + 2O₂ → CO₂ + 2H₂O' },
  { a: 'S', b: 'O₂', product: 'SO₂', dH: -297, colour: '#fde047', equation: 'S + O₂ → SO₂' },
  // acids and bases
  { a: 'HCl', b: 'NaOH', product: 'NaCl + H₂O', dH: -57, colour: '#f8fafc', equation: 'HCl + NaOH → NaCl + H₂O' },
  { a: 'H₂SO₄', b: 'NaOH', product: 'Na₂SO₄ + H₂O', dH: -114, colour: '#f8fafc', equation: 'H₂SO₄ + 2NaOH → Na₂SO₄ + 2H₂O' },
  { a: 'HNO₃', b: 'KOH', product: 'KNO₃ + H₂O', dH: -57, colour: '#f8fafc', equation: 'HNO₃ + KOH → KNO₃ + H₂O' },
  { a: 'HCl', b: 'KOH', product: 'KCl + H₂O', dH: -57, colour: '#f8fafc', equation: 'HCl + KOH → KCl + H₂O' },
  { a: 'HCl', b: 'Ca(OH)₂', product: 'CaCl₂ + H₂O', dH: -114, colour: '#f8fafc', equation: '2HCl + Ca(OH)₂ → CaCl₂ + 2H₂O' },
  { a: 'NH₃', b: 'HCl', product: 'NH₄Cl', dH: -176, colour: '#f8fafc', equation: 'NH₃ + HCl → NH₄Cl' },
  // acids with metals
  { a: 'HCl', b: 'Mg', product: 'MgCl₂ + H₂', dH: -466, colour: '#e0f2fe', equation: '2HCl + Mg → MgCl₂ + H₂' },
  { a: 'HCl', b: 'Zn', product: 'ZnCl₂ + H₂', dH: -153, colour: '#e0f2fe', equation: '2HCl + Zn → ZnCl₂ + H₂' },
  { a: 'H₂SO₄', b: 'Zn', product: 'ZnSO₄ + H₂', dH: -153, colour: '#e0f2fe', equation: 'H₂SO₄ + Zn → ZnSO₄ + H₂' },
  { a: 'HCl', b: 'Fe', product: 'FeCl₂ + H₂', dH: -89, colour: '#e0f2fe', equation: '2HCl + Fe → FeCl₂ + H₂' },
  // carbonates and oxides with acids
  { a: 'CaCO₃', b: 'HCl', product: 'CaCl₂ + H₂O + CO₂', dH: 20, colour: '#f8fafc', equation: 'CaCO₃ + 2HCl → CaCl₂ + H₂O + CO₂' },
  { a: 'Na₂CO₃', b: 'HCl', product: 'NaCl + H₂O + CO₂', dH: -40, colour: '#f8fafc', equation: 'Na₂CO₃ + 2HCl → 2NaCl + H₂O + CO₂' },
  { a: 'CuO', b: 'H₂SO₄', product: 'CuSO₄ + H₂O', dH: -60, colour: '#38bdf8', equation: 'CuO + H₂SO₄ → CuSO₄ + H₂O' },
  { a: 'MgO', b: 'HCl', product: 'MgCl₂ + H₂O', dH: -120, colour: '#f8fafc', equation: 'MgO + 2HCl → MgCl₂ + H₂O' },
  { a: 'ZnO', b: 'HCl', product: 'ZnCl₂ + H₂O', dH: -90, colour: '#f8fafc', equation: 'ZnO + 2HCl → ZnCl₂ + H₂O' },
  { a: 'CaO', b: 'HCl', product: 'CaCl₂ + H₂O', dH: -150, colour: '#f8fafc', equation: 'CaO + 2HCl → CaCl₂ + H₂O' },
  // precipitation (a solid forms)
  { a: 'AgNO₃', b: 'NaCl', product: 'AgCl (solid) + NaNO₃', dH: -20, colour: '#ffffff', equation: 'AgNO₃ + NaCl → AgCl↓ + NaNO₃' },
  { a: 'BaCl₂', b: 'CuSO₄', product: 'BaSO₄ (solid) + CuCl₂', dH: -10, colour: '#ffffff', equation: 'BaCl₂ + CuSO₄ → BaSO₄↓ + CuCl₂' },
  // endothermic: the cold-pack reaction
  { a: 'NH₄Cl', b: 'Ca(OH)₂', product: 'CaCl₂ + NH₃ + H₂O', dH: 120, colour: '#bae6fd', equation: '2NH₄Cl + Ca(OH)₂ → CaCl₂ + 2NH₃ + 2H₂O' },
  // gases
  { a: 'H₂S', b: 'O₂', product: 'SO₂ + H₂O', dH: -518, colour: '#fde047', equation: '2H₂S + 3O₂ → 2SO₂ + 2H₂O' },
  { a: 'CO', b: 'O₂', product: 'CO₂', dH: -566, colour: '#6b7280', equation: '2CO + O₂ → 2CO₂' },
  { a: 'NO', b: 'O₂', product: 'NO₂', dH: -114, colour: '#fb923c', equation: '2NO + O₂ → 2NO₂' },
  // combustion of organic compounds
  { a: 'C₂H₆', b: 'O₂', product: 'CO₂ + H₂O', dH: -1560, colour: '#94a3b8', equation: '2C₂H₆ + 7O₂ → 4CO₂ + 6H₂O' },
  { a: 'C₂H₄', b: 'O₂', product: 'CO₂ + H₂O', dH: -1411, colour: '#94a3b8', equation: 'C₂H₄ + 3O₂ → 2CO₂ + 2H₂O' },
  { a: 'C₂H₅OH', b: 'O₂', product: 'CO₂ + H₂O', dH: -1367, colour: '#94a3b8', equation: 'C₂H₅OH + 3O₂ → 2CO₂ + 3H₂O' },
  { a: 'C₃H₈', b: 'O₂', product: 'CO₂ + H₂O', dH: -2220, colour: '#94a3b8', equation: 'C₃H₈ + 5O₂ → 3CO₂ + 4H₂O' },
  { a: 'C₆H₁₂O₆', b: 'O₂', product: 'CO₂ + H₂O', dH: -2800, colour: '#94a3b8', equation: 'C₆H₁₂O₆ + 6O₂ → 6CO₂ + 6H₂O' },
  { a: 'C₆H₆', b: 'O₂', product: 'CO₂ + H₂O', dH: -3268, colour: '#94a3b8', equation: '2C₆H₆ + 15O₂ → 12CO₂ + 6H₂O' },
  { a: 'Si', b: 'O₂', product: 'SiO₂', dH: -911, colour: '#e2e8f0', equation: 'Si + O₂ → SiO₂' },
]

/** Rules for pairs not in the table: halides, oxides, water and hydrogen reactions. */
function ruleReaction(x: Element, y: Element): { product: string; dH: number; colour: string; equation: string } | null {
  if (x.kind === 'noble' || y.kind === 'noble' || x === y) return null
  // metal + halogen -> metal halide
  if (x.kind === 'metal' && y.kind === 'halogen') {
    const X = y.symbol.replace('₂', '')
    const v = x.valence
    const formula = v === 1 ? `${sym(x)}${X}` : `${sym(x)}${X}${sub(v)}`
    const eq = v === 1 ? `2${sym(x)} + ${y.symbol} → 2${formula}` : v === 2 ? `${sym(x)} + ${y.symbol} → ${formula}` : `2${sym(x)} + 3${y.symbol} → 2${formula}`
    return { product: formula, dH: -(350 + 40 * v), colour: '#f8fafc', equation: eq }
  }
  // metal + oxygen -> metal oxide
  if (x.kind === 'metal' && y.kind === 'oxygen') {
    const v = x.valence
    const formula = v === 1 ? `${sym(x)}₂O` : v === 2 ? `${sym(x)}O` : v === 3 ? `${sym(x)}₂O₃` : `${sym(x)}O₂`
    const eq = v === 1 ? `4${sym(x)} + O₂ → 2${sym(x)}₂O` : v === 2 ? `2${sym(x)} + O₂ → 2${sym(x)}O` : v === 3 ? `4${sym(x)} + 3O₂ → 2${sym(x)}₂O₃` : `${sym(x)} + O₂ → ${sym(x)}O₂`
    return { product: formula, dH: -(250 + 60 * v), colour: '#78716c', equation: eq }
  }
  // alkali metal and alkaline earth metal + water -> hydroxide + hydrogen
  if (x.kind === 'metal' && y.symbol === 'H₂O' && (x.valence === 1 || x.symbol === 'Ca' || x.symbol === 'Ba')) {
    const v = x.valence
    const formula = v === 1 ? `${sym(x)}OH` : `${sym(x)}(OH)₂`
    const eq = v === 1 ? `2${sym(x)} + 2H₂O → 2${formula} + H₂` : `${sym(x)} + 2H₂O → ${formula} + H₂`
    return { product: formula, dH: -(140 + 20 * v), colour: '#e2e8f0', equation: eq }
  }
  // hydrogen + halogen -> hydrogen halide
  if (x.kind === 'hydrogen' && y.kind === 'halogen') {
    const X = y.symbol.replace('₂', '')
    return { product: `H${X}`, dH: -90, colour: '#bef264', equation: `H₂ + ${y.symbol} → 2H${X}` }
  }
  // metal + sulfur -> metal sulfide
  if (x.kind === 'metal' && y.symbol === 'S') {
    const v = x.valence
    const formula = v === 1 ? `${sym(x)}₂S` : `${sym(x)}S`
    return { product: formula, dH: -(150 + 60 * v), colour: '#fde68a', equation: v === 1 ? `2${sym(x)} + S → ${formula}` : `${sym(x)} + S → ${formula}` }
  }
  // phosphorus and boron with oxygen
  const partner = x.kind === 'oxygen' ? y : x
  const hasO2 = x.kind === 'oxygen' || y.kind === 'oxygen'
  if (hasO2 && partner.symbol === 'P') return { product: 'P₂O₅', dH: -600, colour: '#fef3c7', equation: '4P + 5O₂ → 2P₂O₅' }
  if (hasO2 && partner.symbol === 'B') return { product: 'B₂O₃', dH: -640, colour: '#e2e8f0', equation: '4B + 3O₂ → 2B₂O₃' }
  return null
}

function findReaction(ia: number, ib: number) {
  const x = ELEMENTS[ia]
  const y = ELEMENTS[ib]
  if (!x || !y) return null
  const hit = REACTION_TABLE.find((r) => (r.a === x.symbol && r.b === y.symbol) || (r.a === y.symbol && r.b === x.symbol))
  if (hit) return hit
  return ruleReaction(x, y)
}

const reactions: Scene<ReactionState> = {
  id: 'reaction',
  title: 'Chemical reaction',
  topic: 'Chemistry',
  blurb: 'Choose two reactants. Particles collide, and a reaction happens when the collision energy reaches the activation energy. Exothermic reactions release heat as a red mist; endothermic reactions absorb heat, shown by snowflakes.',
  formula: 'Reaction if ½μv_rel² ≥ E_a     ΔH < 0: heat released     ΔH > 0: heat absorbed',
  controls: [
    {
      key: 'elA', label: 'Reactant A', min: 0, max: ELEMENTS.length - 1, step: 1, value: 0, unit: '',
      options: ELEMENTS.map((e, i) => ({ value: i, label: e.label })),
    },
    {
      key: 'elB', label: 'Reactant B', min: 0, max: ELEMENTS.length - 1, step: 1, value: 1, unit: '',
      options: ELEMENTS.map((e, i) => ({ value: i, label: e.label })),
    },
    { key: 'temp', label: 'Temperature', min: 100, max: 1000, step: 10, value: 300, unit: 'K (scaled)' },
    { key: 'ea', label: 'Activation energy', min: 0, max: 120, step: 1, value: 30, unit: 'units' },
    { key: 'n', label: 'Particles of each reactant', min: 10, max: 80, step: 5, value: 40, unit: 'each' },
  ],
  create: (p) => {
    const ps: Particle[] = []
    const speed = Math.sqrt(p.temp) / 20
    const rnd = () => (Math.random() - 0.5) * 2
    const A = ELEMENTS[p.elA] ?? ELEMENTS[0]
    const B = ELEMENTS[p.elB] ?? ELEMENTS[1]
    for (let i = 0; i < p.n; i++) {
      ps.push({ x: Math.random(), y: Math.random(), vx: rnd() * speed, vy: rnd() * speed, kind: 'A', color: A.colour })
      ps.push({ x: Math.random(), y: Math.random(), vx: rnd() * speed, vy: rnd() * speed, kind: 'B', color: B.colour })
    }
    return { ps, puffs: [], heat: 0, reactions: 0, released: 0, absorbed: 0 }
  },
  step(s, p, dt) {
    const sc = dt * 60
    const rad = 0.025
    const rxn = findReaction(p.elA, p.elB)
    for (const q of s.ps) {
      q.x += q.vx * sc * 0.01
      q.y += q.vy * sc * 0.01
      if (q.x < rad) { q.x = rad; q.vx = Math.abs(q.vx) }
      if (q.x > 1 - rad) { q.x = 1 - rad; q.vx = -Math.abs(q.vx) }
      if (q.y < rad) { q.y = rad; q.vy = Math.abs(q.vy) }
      if (q.y > 1 - rad) { q.y = 1 - rad; q.vy = -Math.abs(q.vy) }
    }
    const next: Particle[] = []
    const used = new Set<number>()
    for (let i = 0; i < s.ps.length; i++) {
      if (used.has(i)) continue
      const a = s.ps[i]
      for (let j = i + 1; j < s.ps.length; j++) {
        if (used.has(j)) continue
        const b = s.ps[j]
        const dx = b.x - a.x
        const dy = b.y - a.y
        if (dx * dx + dy * dy > 4 * rad * rad) continue
        const vrx = a.vx - b.vx
        const vry = a.vy - b.vy
        if (vrx * dx + vry * dy <= 0) continue
        const pair = rxn !== null && ((a.kind === 'A' && b.kind === 'B') || (a.kind === 'B' && b.kind === 'A'))
        const eColl = 25 * (vrx * vrx + vry * vry)
        if (rxn && pair && eColl >= p.ea) {
          used.add(i)
          used.add(j)
          const mx = (a.x + b.x) / 2
          const my = (a.y + b.y) / 2
          next.push({ x: mx, y: my, vx: (a.vx + b.vx) / 2, vy: (a.vy + b.vy) / 2, kind: 'C', color: rxn.colour })
          s.reactions += 1
          if (rxn.dH < 0) {
            s.heat += -rxn.dH / 100
            s.released += -rxn.dH / 100
            for (let k = 0; k < 4; k++) s.puffs.push({ x: mx + (Math.random() - 0.5) * 0.1, y: my, age: 0, kind: 'heat' })
          } else {
            s.heat -= rxn.dH / 100
            s.absorbed += rxn.dH / 100
            for (let k = 0; k < 3; k++) s.puffs.push({ x: mx + (Math.random() - 0.5) * 0.1, y: my, age: 0, kind: 'absorb' })
          }
          break
        }
        // elastic bounce along the line of centres
        const d2 = dx * dx + dy * dy || 1e-9
        const dot = ((a.vx - b.vx) * dx + (a.vy - b.vy) * dy) / d2
        a.vx -= dot * dx
        a.vy -= dot * dy
        b.vx += dot * dx
        b.vy += dot * dy
        break
      }
      if (!used.has(i)) next.push(a)
    }
    s.ps = next
    // mist rises and fades; snowflakes drift down and fade
    for (const pf of s.puffs) {
      pf.age += dt
      pf.y += pf.kind === 'heat' ? -dt * 0.12 : dt * 0.06
    }
    s.puffs = s.puffs.filter((pf) => pf.age < 2.5)
  },
  draw(ctx, s, p, w, h) {
    const X = (x: number) => 10 + x * (w - 20)
    const Y = (y: number) => 10 + y * (h - 20)
    ctx.strokeStyle = 'rgba(31,35,48,0.25)'
    ctx.strokeRect(10, 10, w - 20, h - 20)
    for (const q of s.ps) {
      ctx.fillStyle = q.color
      ctx.beginPath()
      ctx.arc(X(q.x), Y(q.y), 5, 0, Math.PI * 2)
      ctx.fill()
      ctx.strokeStyle = 'rgba(31,35,48,0.35)'
      ctx.stroke()
    }
    for (const pf of s.puffs) {
      const fade = 1 - pf.age / 2.5
      if (pf.kind === 'heat') {
        ctx.fillStyle = `rgba(239,68,68,${0.35 * fade})`
        ctx.beginPath()
        ctx.arc(X(pf.x), Y(pf.y), 10 + pf.age * 14, 0, Math.PI * 2)
        ctx.fill()
      } else {
        drawSnowflake(ctx, X(pf.x), Y(pf.y), 7, `rgba(56,189,248,${fade})`)
      }
    }
    void p
  },
  readouts(s, p) {
    const rxn = findReaction(p.elA, p.elB)
    const a = ELEMENTS[p.elA] ?? ELEMENTS[0]
    const b = ELEMENTS[p.elB] ?? ELEMENTS[1]
    const count = (k: string) => s.ps.filter((q) => q.kind === k).length
    const T = p.temp + s.heat * 10
    const kind = !rxn ? 'no known reaction' : rxn.dH < 0 ? 'exothermic (heat released)' : 'endothermic (heat absorbed)'
    return [
      { label: 'Reaction', value: rxn ? rxn.equation : `${a.label} + ${b.label}: no reaction` },
      { label: 'Type', value: kind },
      { label: 'Enthalpy change ΔH', value: rxn ? `${rxn.dH > 0 ? '+' : ''}${rxn.dH} kJ/mol` : '—' },
      { label: 'Reactant A left', value: String(count('A')) },
      { label: 'Reactant B left', value: String(count('B')) },
      { label: `Product ${rxn ? rxn.product : ''}`, value: String(count('C')) },
      { label: 'Heat released', value: fmt(s.released, 1) },
      { label: 'Heat absorbed', value: fmt(s.absorbed, 1) },
      { label: 'Temperature now', value: `${fmt(T, 0)} K` },
    ]
  },
}

/** Six-armed snowflake, drawn with lines so it does not depend on a font. */
function drawSnowflake(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, colour: string) {
  ctx.strokeStyle = colour
  ctx.lineWidth = 1.5
  for (let i = 0; i < 3; i++) {
    const a = (i * Math.PI) / 3
    ctx.beginPath()
    ctx.moveTo(x - Math.cos(a) * r, y - Math.sin(a) * r)
    ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r)
    ctx.stroke()
  }
  ctx.lineWidth = 1
}

/* ------------------------------- Waves -------------------------------- */

interface WaveState {
  t: number
}

const waves: Scene<WaveState> = {
  id: 'waves',
  title: 'Waves and interference',
  topic: 'Waves',
  blurb: 'Two sources send out circular waves. Where crests meet crests the wave is strongest; where a crest meets a trough they cancel.',
  formula: 'λ = v / f     y = A₁ sin(kr₁ − ωt) + A₂ sin(kr₂ − ωt)',
  controls: [
    { key: 'freq', label: 'Frequency', min: 0.5, max: 4, step: 0.1, value: 1.5, unit: 'Hz' },
    { key: 'gap', label: 'Distance between sources', min: 40, max: 260, step: 5, value: 140, unit: 'px' },
    { key: 'amp', label: 'Amplitude', min: 0.2, max: 1, step: 0.05, value: 0.8, unit: '' },
  ],
  create: () => ({ t: 0 }),
  step(s, _p, dt) {
    s.t += dt
  },
  draw(ctx, s, p, w, h) {
    const cell = 4
    const speed = 110 // px per second
    const lambda = speed / p.freq
    const k = (2 * Math.PI) / lambda
    const omega = 2 * Math.PI * p.freq
    const x1 = w / 2 - p.gap / 2
    const x2 = w / 2 + p.gap / 2
    const y0 = h / 2
    for (let gy = 0; gy < h; gy += cell) {
      for (let gx = 0; gx < w; gx += cell) {
        const r1 = Math.hypot(gx - x1, gy - y0)
        const r2 = Math.hypot(gx - x2, gy - y0)
        const v = p.amp * (Math.sin(k * r1 - omega * s.t) + Math.sin(k * r2 - omega * s.t)) / 2
        const c = Math.round(127 + 127 * v)
        ctx.fillStyle = `rgb(${c},${Math.round(60 + 60 * Math.abs(v))},${255 - c})`
        ctx.fillRect(gx, gy, cell, cell)
      }
    }
    ctx.fillStyle = '#ffffff'
    ctx.beginPath()
    ctx.arc(x1, y0, 5, 0, Math.PI * 2)
    ctx.arc(x2, y0, 5, 0, Math.PI * 2)
    ctx.fill()
  },
  readouts(_s, p) {
    const speed = 110
    const lambda = speed / p.freq
    return [
      { label: 'Frequency', value: `${fmt(p.freq, 2)} Hz` },
      { label: 'Wavelength (px)', value: fmt(lambda, 1) },
      { label: 'Wave speed (px/s)', value: String(speed) },
      { label: 'Path difference at centre', value: `${fmt(0, 0)} λ` },
    ]
  },
}

/* --------------------------- Electric field --------------------------- */

interface FieldState {
  t: number
}

const electricField: Scene<FieldState> = {
  id: 'field',
  title: 'Electric field',
  topic: 'Electricity',
  blurb: 'Arrows show the direction a positive test charge would be pushed. They start at positive charges and end at negative ones.',
  formula: 'E = k·q / r²     F = k·q₁·q₂ / r²',
  controls: [
    { key: 'q1', label: 'Charge 1', min: -3, max: 3, step: 0.1, value: 2, unit: 'μC' },
    { key: 'q2', label: 'Charge 2', min: -3, max: 3, step: 0.1, value: -2, unit: 'μC' },
    { key: 'sep', label: 'Separation', min: 60, max: 300, step: 5, value: 180, unit: 'px' },
  ],
  create: () => ({ t: 0 }),
  step(s, _p, dt) {
    s.t += dt
  },
  draw(ctx, _s, p, w, h) {
    const x1 = w / 2 - p.sep / 2
    const x2 = w / 2 + p.sep / 2
    const y0 = h / 2
    const field = (x: number, y: number) => {
      let ex = 0
      let ey = 0
      for (const [qx, q] of [[x1, p.q1], [x2, p.q2]] as const) {
        const dx = x - qx
        const dy = y - y0
        const r2 = Math.max(100, dx * dx + dy * dy)
        const r = Math.sqrt(r2)
        ex += (q * dx) / (r2 * r)
        ey += (q * dy) / (r2 * r)
      }
      return [ex, ey] as const
    }
    ctx.strokeStyle = 'rgba(91,91,240,0.55)'
    ctx.lineWidth = 1.2
    for (let gy = 24; gy < h; gy += 36) {
      for (let gx = 24; gx < w; gx += 36) {
        const [ex, ey] = field(gx, gy)
        const m = Math.hypot(ex, ey)
        if (m === 0) continue
        const len = Math.min(16, 4 + 900 * Math.sqrt(m))
        const ux = (ex / m) * len
        const uy = (ey / m) * len
        ctx.beginPath()
        ctx.moveTo(gx - ux / 2, gy - uy / 2)
        ctx.lineTo(gx + ux / 2, gy + uy / 2)
        ctx.stroke()
      }
    }
    const drawCharge = (x: number, q: number) => {
      ctx.fillStyle = q >= 0 ? '#ef4444' : '#3b82f6'
      ctx.beginPath()
      ctx.arc(x, y0, 12, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = '#ffffff'
      ctx.font = 'bold 14px Inter, sans-serif'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(q >= 0 ? '+' : '−', x, y0)
    }
    drawCharge(x1, p.q1)
    drawCharge(x2, p.q2)
  },
  readouts(_s, p) {
    const sepM = p.sep / 100 // 100 px = 1 m
    const force = (9e9 * Math.abs(p.q1 * 1e-6) * Math.abs(p.q2 * 1e-6)) / (sepM * sepM)
    const kind = p.q1 * p.q2 < 0 ? 'attract' : 'repel'
    return [
      { label: 'Distance (1 px = 0.01 m)', value: `${fmt(sepM, 2)} m` },
      { label: 'Force between charges', value: `${fmt(force, 3)} N (${kind})` },
      { label: 'Charge 1', value: `${fmt(p.q1, 1)} μC` },
      { label: 'Charge 2', value: `${fmt(p.q2, 1)} μC` },
    ]
  },
}

/* ----------------------------- Gas pressure --------------------------- */

interface GasState {
  ps: { x: number; y: number; vx: number; vy: number }[]
  impulse: number // momentum given to the right wall (N·s, scaled)
  time: number
}

const gas: Scene<GasState> = {
  id: 'gas',
  title: 'Gas pressure (kinetic theory)',
  topic: 'Thermodynamics',
  blurb: 'Gas particles bounce off the walls. Each bounce pushes the wall, and the total push per second is the pressure. Hotter gas moves faster and pushes harder.',
  formula: 'P·V = N·k·T     P = F / A  (F from momentum change of collisions)',
  controls: [
    { key: 'temp', label: 'Temperature', min: 100, max: 1000, step: 10, value: 400, unit: 'K' },
    { key: 'n', label: 'Number of particles', min: 10, max: 120, step: 5, value: 60, unit: '' },
    { key: 'width', label: 'Box width', min: 150, max: 380, step: 5, value: 300, unit: 'px' },
  ],
  create: (p) => {
    const speed = Math.sqrt(p.temp) / 12
    const ps = []
    for (let i = 0; i < p.n; i++) {
      const a = Math.random() * Math.PI * 2
      ps.push({ x: 20 + Math.random() * (p.width - 40), y: 40 + Math.random() * 280, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed })
    }
    return { ps, impulse: 0, time: 0 }
  },
  step(s, p, dt) {
    s.time += dt
    const left = 20
    const right = 20 + p.width - 40
    const top = 40
    const bottom = 320
    for (const q of s.ps) {
      q.x += q.vx * dt * 60
      q.y += q.vy * dt * 60
      if (q.x < left) { q.x = left; s.impulse += 2 * Math.abs(q.vx); q.vx = Math.abs(q.vx) }
      if (q.x > right) { q.x = right; s.impulse += 2 * Math.abs(q.vx); q.vx = -Math.abs(q.vx) }
      if (q.y < top) { q.y = top; q.vy = Math.abs(q.vy) }
      if (q.y > bottom) { q.y = bottom; q.vy = -Math.abs(q.vy) }
    }
  },
  draw(ctx, s, p, w) {
    const left = 20
    const right = 20 + p.width - 40
    ctx.strokeStyle = '#2a2b2f'
    ctx.lineWidth = 3
    ctx.strokeRect(left, 40, right - left, 280)
    ctx.lineWidth = 1
    ctx.fillStyle = '#5b5bf0'
    for (const q of s.ps) {
      ctx.beginPath()
      ctx.arc(q.x, q.y, 4, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.fillStyle = '#1f2330'
    ctx.font = '12px Inter, sans-serif'
    ctx.fillText('Box', 10, 30)
    void w
  },
  readouts(s, p) {
    const elapsed = Math.max(0.001, s.time)
    const measured = s.impulse / elapsed
    const ideal = (p.n * p.temp) / Math.max(1, p.width - 40)
    return [
      { label: 'Temperature', value: `${fmt(p.temp, 0)} K` },
      { label: 'Particles', value: String(p.n) },
      { label: 'Measured pressure (scaled)', value: fmt(measured, 1) },
      { label: 'Ideal pressure ∝ NT/V', value: fmt(ideal, 1) },
    ]
  },
}

/* -------------------------------- Orbit ------------------------------- */

interface OrbitState {
  x: number
  y: number
  vx: number
  vy: number
  trail: [number, number][]
  rMin: number
  rMax: number
}

const orbit: Scene<OrbitState> = {
  id: 'orbit',
  title: 'Orbits and gravity',
  topic: 'Gravitation',
  blurb: 'A planet is pulled toward a star. Its speed changes along the orbit, but its angular momentum stays the same. A speed below the circular value gives an ellipse.',
  formula: 'a = −GM·r̂ / r²     v_circ = √(GM / r)     L = r × v (conserved)',
  controls: [
    { key: 'r0', label: 'Start distance', min: 80, max: 220, step: 5, value: 150, unit: 'px' },
    { key: 'vf', label: 'Speed factor (1 = circular)', min: 0.5, max: 1.5, step: 0.01, value: 1.1, unit: '×' },
  ],
  create: (p) => {
    const GM = 1e5
    const r = p.r0
    const v = Math.sqrt(GM / r) * p.vf
    return { x: r, y: 0, vx: 0, vy: v, trail: [], rMin: r, rMax: r }
  },
  step(s, _p, dt) {
    const GM = 1e5
    const sub = 4
    const h = dt / sub
    for (let i = 0; i < sub; i++) {
      const r2 = s.x * s.x + s.y * s.y
      const r = Math.sqrt(r2)
      const ax = (-GM * s.x) / (r2 * r)
      const ay = (-GM * s.y) / (r2 * r)
      s.vx += ax * h
      s.vy += ay * h
      s.x += s.vx * h
      s.y += s.vy * h
    }
    const r = Math.hypot(s.x, s.y)
    s.rMin = Math.min(s.rMin, r)
    s.rMax = Math.max(s.rMax, r)
    if (s.trail.length === 0 || Math.hypot(s.x - s.trail[s.trail.length - 1][0], s.y - s.trail[s.trail.length - 1][1]) > 2) {
      s.trail.push([s.x, s.y])
      if (s.trail.length > 1500) s.trail.shift()
    }
  },
  draw(ctx, s, _p, w, h) {
    const cx = w / 2
    const cy = h / 2
    ctx.fillStyle = '#f59e0b'
    ctx.beginPath()
    ctx.arc(cx, cy, 14, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = 'rgba(91,91,240,0.5)'
    ctx.beginPath()
    s.trail.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(cx + x, cy + y) : ctx.lineTo(cx + x, cy + y)))
    ctx.stroke()
    ctx.fillStyle = '#5b5bf0'
    ctx.beginPath()
    ctx.arc(cx + s.x, cy + s.y, 6, 0, Math.PI * 2)
    ctx.fill()
  },
  readouts(s, p) {
    const GM = 1e5
    const r = Math.hypot(s.x, s.y)
    const v = Math.hypot(s.vx, s.vy)
    const L = s.x * s.vy - s.y * s.vx
    const energy = 0.5 * v * v - GM / r
    const ecc = (s.rMax - s.rMin) / (s.rMax + s.rMin)
    void p
    return [
      { label: 'Distance from star', value: fmt(r, 1) },
      { label: 'Speed', value: fmt(v, 1) },
      { label: 'Angular momentum L (constant)', value: fmt(L, 0) },
      { label: 'Energy per unit mass', value: fmt(energy, 0) },
      { label: 'Eccentricity (so far)', value: fmt(ecc, 2) },
    ]
  },
}

/* ------------------------------ Refraction ---------------------------- */

interface RefractState {
  t: number
}

const refraction: Scene<RefractState> = {
  id: 'refraction',
  title: 'Refraction (Snell’s law)',
  topic: 'Optics',
  blurb: 'A light ray crosses from air into a denser medium and bends toward the normal. Past a critical angle, the ray is totally reflected inside the denser medium.',
  formula: 'n₁ sin θ₁ = n₂ sin θ₂     critical angle: sin θc = n₂ / n₁',
  controls: [
    { key: 'inc', label: 'Incident angle', min: 0, max: 85, step: 1, value: 40, unit: '°' },
    { key: 'n2', label: 'Refractive index of medium', min: 1, max: 2.2, step: 0.01, value: 1.5, unit: '' },
  ],
  create: () => ({ t: 0 }),
  step(s, _p, dt) {
    s.t = Math.min(1, s.t + dt * 0.6)
    if (s.t >= 1) s.t = 0
  },
  draw(ctx, s, p, w, h) {
    const cx = w / 2
    const cy = h / 2
    ctx.fillStyle = 'rgba(96,165,250,0.25)'
    ctx.fillRect(0, cy, w, h / 2)
    ctx.strokeStyle = '#1f2330'
    ctx.beginPath()
    ctx.moveTo(0, cy)
    ctx.lineTo(w, cy)
    ctx.stroke()
    ctx.setLineDash([6, 6])
    ctx.beginPath()
    ctx.moveTo(cx, 20)
    ctx.lineTo(cx, h - 20)
    ctx.stroke()
    ctx.setLineDash([])
    const th1 = (p.inc * Math.PI) / 180
    const ratio = Math.sin(th1) / p.n2
    const L = 150
    const inX = cx - L * Math.sin(th1)
    const inY = cy - L * Math.cos(th1)
    ctx.strokeStyle = '#f59e0b'
    ctx.lineWidth = 3
    ctx.beginPath()
    ctx.moveTo(inX, inY)
    ctx.lineTo(cx, cy)
    ctx.stroke()
    if (Math.abs(ratio) <= 1) {
      const th2 = Math.asin(ratio)
      const outX = cx + L * Math.sin(th2)
      const outY = cy + L * Math.cos(th2)
      const prog = s.t
      ctx.strokeStyle = '#5b5bf0'
      ctx.beginPath()
      ctx.moveTo(cx, cy)
      ctx.lineTo(cx + (outX - cx) * prog, cy + (outY - cy) * prog)
      ctx.stroke()
    } else {
      const outX = cx + L * Math.sin(th1)
      const outY = cy - L * Math.cos(th1)
      ctx.strokeStyle = '#ef4444'
      ctx.beginPath()
      ctx.moveTo(cx, cy)
      ctx.lineTo(outX * 0 + cx + (outX - cx), outY)
      ctx.stroke()
    }
    ctx.lineWidth = 1
  },
  readouts(_s, p) {
    const th1 = (p.inc * Math.PI) / 180
    const ratio = Math.sin(th1) / p.n2
    const crit = p.n2 > 1 ? (Math.asin(1 / p.n2) * 180) / Math.PI : 90
    const tir = Math.abs(ratio) > 1
    const th2 = tir ? NaN : (Math.asin(ratio) * 180) / Math.PI
    return [
      { label: 'Incident angle θ₁', value: `${fmt(p.inc, 0)}°` },
      { label: 'Refracted angle θ₂', value: tir ? 'none (total reflection)' : `${fmt(th2, 1)}°` },
      { label: 'Critical angle (air → medium)', value: p.n2 > 1 ? `${fmt(crit, 1)}°` : '—' },
      { label: 'Speed of light in medium', value: `${fmt(3e8 / p.n2 / 1e8, 2)} × 10⁸ m/s` },
    ]
  },
}

import { HISTORY_SCENES } from './history'
import { EXTRA_SCENES } from './scenes-extra'

export const SCENES: Scene<any>[] = [buoyancy, viscosity, pendulum, projectile, reactions, waves, electricField, gas, orbit, refraction, ...HISTORY_SCENES, ...EXTRA_SCENES]
