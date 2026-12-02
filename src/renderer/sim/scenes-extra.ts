/**
 * Additional important student simulations (scenes) — spread across
 * mathematics, physics, chemistry, nuclear physics and biology.
 * Same Scene<S> contract as scenes.ts. Units are SI unless a control says otherwise.
 */

import type { Scene } from './scenes'

const G = 9.8
const R_GAS = 8.314 // J/(mol·K)
const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x))
const fmt = (x: number, d = 2) => (Number.isFinite(x) ? x.toFixed(d) : '—')

/* ------------------------- 1. Spring–mass (SHM) ------------------------- */

interface ShmState { x: number; v: number; t: number }

const shmSpring: Scene<ShmState> = {
  id: 'shm-spring',
  title: 'Spring–Mass Oscillator (SHM)',
  topic: 'Oscillations · physics',
  blurb: 'A mass on a spring swings back and forth in simple harmonic motion. The restoring force pulls toward equilibrium: F = −k·x. Damping bleeds energy out.',
  formula: 'F = −k·x − c·v     T = 2π√(m/k)',
  controls: [
    { key: 'k', label: 'Spring constant', min: 1, max: 200, step: 1, value: 50, unit: 'N/m' },
    { key: 'm', label: 'Mass', min: 0.1, max: 5, step: 0.1, value: 1, unit: 'kg' },
    { key: 'c', label: 'Damping', min: 0, max: 1, step: 0.05, value: 0.05, unit: 'N·s/m' },
    { key: 'amp', label: 'Amplitude', min: 0.05, max: 1, step: 0.05, value: 0.4, unit: 'm' },
  ],
  create: (p) => ({ x: p.amp, v: 0, t: 0 }),
  step(s, p, dt) {
    const a = (-p.k * s.x - p.c * s.v) / p.m
    s.v += a * dt
    s.x += s.v * dt
    s.t += dt
  },
  draw(ctx, s, _p, w, h) {
    const midY = h / 2
    const eqX = w * 0.55
    const scale = (w * 0.3) / Math.max(0.5, Math.abs(s.x) + 0.5)
    // wall
    ctx.fillStyle = '#1f2330'
    ctx.fillRect(18, midY - 50, 8, 100)
    // equilibrium
    ctx.strokeStyle = 'rgba(91,91,240,0.5)'
    ctx.setLineDash([4, 4])
    ctx.beginPath(); ctx.moveTo(eqX, midY - 60); ctx.lineTo(eqX, midY + 60); ctx.stroke()
    ctx.setLineDash([])
    // spring (zigzag) from wall to mass
    const massX = eqX + s.x * scale
    const left = 26
    const n = 14
    ctx.strokeStyle = '#6b7080'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.moveTo(left, midY)
    for (let i = 1; i < n; i++) {
      const x = left + ((massX - 8 - left) * i) / n
      const y = midY + (i % 2 === 0 ? -10 : 10)
      ctx.lineTo(x, y)
    }
    ctx.lineTo(massX - 8, midY)
    ctx.stroke()
    ctx.lineWidth = 1
    // mass
    ctx.fillStyle = '#5b5bf0'
    ctx.fillRect(massX - 14, midY - 22, 28, 44)
    ctx.strokeStyle = '#1f2330'; ctx.strokeRect(massX - 14, midY - 22, 28, 44)
  },
  readouts(s, p) {
    const a = (-p.k * s.x - p.c * s.v) / p.m
    const ke = 0.5 * p.m * s.v * s.v
    const pe = 0.5 * p.k * s.x * s.x
    const T = 2 * Math.PI * Math.sqrt(p.m / p.k)
    return [
      { label: 'Displacement x', value: `${fmt(s.x, 3)} m` },
      { label: 'Velocity v', value: `${fmt(s.v, 3)} m/s` },
      { label: 'Acceleration a', value: `${fmt(a, 3)} m/s²` },
      { label: 'Kinetic energy', value: `${fmt(ke, 3)} J` },
      { label: 'Potential energy', value: `${fmt(pe, 3)} J` },
      { label: 'Total energy', value: `${fmt(ke + pe, 3)} J` },
      { label: 'Period T (undamped)', value: `${fmt(T, 3)} s` },
    ]
  },
}

/* ------------------------- 2. Collisions (1D) --------------------------- */

interface CollState { x1: number; x2: number; v1: number; v2: number; hit: boolean }

const collision: Scene<CollState> = {
  id: 'collision',
  title: 'Collisions (Momentum)',
  topic: 'Momentum · physics',
  blurb: 'Two carts collide on a frictionless track. Momentum is always conserved; kinetic energy is conserved only for elastic collisions. Restitution e sets elastic (1) → inelastic (0).',
  formula: "m₁u₁ + m₂u₂ = m₁v₁ + m₂v₂     KE loss when e < 1",
  controls: [
    { key: 'm1', label: 'Mass 1', min: 0.1, max: 5, step: 0.1, value: 1, unit: 'kg' },
    { key: 'm2', label: 'Mass 2', min: 0.1, max: 5, step: 0.1, value: 1, unit: 'kg' },
    { key: 'u1', label: 'Speed 1', min: -5, max: 5, step: 0.1, value: 2, unit: 'm/s' },
    { key: 'u2', label: 'Speed 2', min: -5, max: 5, step: 0.1, value: 0, unit: 'm/s' },
    { key: 'e', label: 'Restitution e', min: 0, max: 1, step: 0.05, value: 1, unit: '' },
  ],
  create: (p) => ({ x1: 1, x2: 3.2, v1: p.u1, v2: p.u2, hit: false }),
  step(s, p, dt) {
    const wdt = 0.7 // cart width (m)
    s.x1 += s.v1 * dt
    s.x2 += s.v2 * dt
    const overlap = s.x2 - s.x1 <= wdt
    if (overlap && !s.hit) {
      const { m1, m2, e } = p
      const u1 = s.v1, u2 = s.v2
      s.v1 = ((m1 - e * m2) * u1 + (1 + e) * m2 * u2) / (m1 + m2)
      s.v2 = ((m2 - e * m1) * u2 + (1 + e) * m1 * u1) / (m1 + m2)
      // nudge apart
      const sep = (wdt - (s.x2 - s.x1)) / 2 + 1e-3
      s.x1 -= sep; s.x2 += sep
      s.hit = true
    } else if (!overlap) {
      s.hit = false
    }
    // keep on track
    if (s.x1 < 0.2) { s.x1 = 0.2; s.v1 = Math.abs(s.v1) }
    if (s.x2 > 9) { s.x2 = 9; s.v2 = -Math.abs(s.v2) }
    if (s.x1 > 9 - wdt) { s.x1 = 9 - wdt; s.v1 = -Math.abs(s.v1) }
    if (s.x2 < wdt + 0.2) { s.x2 = wdt + 0.2; s.v2 = Math.abs(s.v2) }
  },
  draw(ctx, s, _p, w, h) {
    const scale = (w - 60) / 9
    const y = h * 0.55
    const cw = 0.7 * scale
    // track
    ctx.strokeStyle = '#1f2330'; ctx.lineWidth = 2
    ctx.beginPath(); ctx.moveTo(20, y + 24); ctx.lineTo(w - 20, y + 24); ctx.stroke(); ctx.lineWidth = 1
    const px1 = 30 + s.x1 * scale
    const px2 = 30 + s.x2 * scale
    ctx.fillStyle = '#5b5bf0'; ctx.fillRect(px1, y - 20, cw, 44); ctx.strokeStyle = '#1f2330'; ctx.strokeRect(px1, y - 20, cw, 44)
    ctx.fillStyle = '#c46f6f'; ctx.fillRect(px2, y - 20, cw, 44); ctx.strokeStyle = '#1f2330'; ctx.strokeRect(px2, y - 20, cw, 44)
  },
  readouts(s, p) {
    const p1 = p.m1 * s.v1, p2 = p.m2 * s.v2
    const ke1 = 0.5 * p.m1 * s.v1 * s.v1, ke2 = 0.5 * p.m2 * s.v2 * s.v2
    return [
      { label: 'v₁', value: `${fmt(s.v1)} m/s` },
      { label: 'v₂', value: `${fmt(s.v2)} m/s` },
      { label: 'Total momentum', value: `${fmt(p1 + p2)} kg·m/s` },
      { label: 'Total kinetic energy', value: `${fmt(ke1 + ke2)} J` },
      { label: 'Restitution e', value: fmt(p.e) },
      { label: 'Type', value: p.e >= 0.999 ? 'elastic' : p.e <= 0.001 ? 'perfectly inelastic' : 'inelastic' },
    ]
  },
}

/* --------------------------- 3. Inclined plane -------------------------- */

interface InclineState { s: number; v: number }

const incline: Scene<InclineState> = {
  id: 'incline',
  title: 'Inclined Plane',
  topic: 'Forces · physics',
  blurb: 'A block on a slope. It slides down only when the downhill pull mg·sinθ beats the maximum static friction μ·N. Once sliding, acceleration is g(sinθ − μ·cosθ).',
  formula: 'N = mg·cosθ     a = g(sinθ − μ·cosθ)     slide if tanθ > μ',
  controls: [
    { key: 'theta', label: 'Slope angle', min: 0, max: 60, step: 1, value: 25, unit: '°' },
    { key: 'mu', label: 'Friction μ', min: 0, max: 1, step: 0.05, value: 0.3, unit: '' },
    { key: 'm', label: 'Mass', min: 0.5, max: 10, step: 0.5, value: 2, unit: 'kg' },
  ],
  create: () => ({ s: 0, v: 0 }),
  step(s, p, dt) {
    const th = (p.theta * Math.PI) / 180
    const slide = Math.sin(th) > p.mu * Math.cos(th)
    if (slide) {
      const a = G * (Math.sin(th) - p.mu * Math.cos(th))
      s.v += a * dt
      s.s += s.v * dt
      if (s.v < 0) s.v = 0
    } else {
      s.v = 0
    }
    if (s.s < 0) s.s = 0
  },
  draw(ctx, s, p, w, h) {
    const th = (p.theta * Math.PI) / 180
    const baseX = 40, baseY = h - 40
    const len = w * 0.7
    const topX = baseX + len * Math.cos(th)
    const topY = baseY - len * Math.sin(th)
    // ground + slope
    ctx.strokeStyle = '#1f2330'; ctx.lineWidth = 2
    ctx.beginPath(); ctx.moveTo(20, baseY); ctx.lineTo(w - 20, baseY); ctx.stroke()
    ctx.beginPath(); ctx.moveTo(baseX, baseY); ctx.lineTo(topX, topY); ctx.stroke(); ctx.lineWidth = 1
    // block on slope
    const scl = 60
    const dist = clamp(s.s * scl, 0, len - 30)
    const bx = topX - dist * Math.cos(th)
    const by = topY + dist * Math.sin(th)
    const nx = -Math.sin(th), ny = -Math.cos(th)
    ctx.save()
    ctx.translate(bx + nx * 16, by + ny * 16)
    ctx.rotate(-th)
    ctx.fillStyle = '#5b5bf0'; ctx.fillRect(-14, -14, 28, 28); ctx.strokeStyle = '#1f2330'; ctx.strokeRect(-14, -14, 28, 28)
    ctx.restore()
  },
  readouts(s, p) {
    const th = (p.theta * Math.PI) / 180
    const N = p.m * G * Math.cos(th)
    const downhill = p.m * G * Math.sin(th)
    const maxFric = p.mu * N
    const sliding = downhill > maxFric + 1e-6
    const a = sliding ? G * (Math.sin(th) - p.mu * Math.cos(th)) : 0
    const friction = sliding ? maxFric : Math.min(downhill, maxFric)
    return [
      { label: 'Acceleration a', value: `${fmt(a)} m/s²` },
      { label: 'Speed v', value: `${fmt(s.v)} m/s` },
      { label: 'Normal N', value: `${fmt(N)} N` },
      { label: 'Downhill mg·sinθ', value: `${fmt(downhill)} N` },
      { label: 'Friction', value: `${fmt(friction)} N` },
      { label: 'State', value: sliding ? 'sliding' : 'static' },
    ]
  },
}

/* --------------------------- 4. Ohm's-law circuit ----------------------- */

interface CircuitState { flow: number }

const circuit: Scene<CircuitState> = {
  id: 'circuit-ohm',
  title: "Ohm's-Law Circuit",
  topic: 'Electricity · physics',
  blurb: 'A battery drives current through a resistor in a closed loop. Current I = V/R; power dissipated P = V·I = V²/R = I²R. Moving dots show conventional current.',
  formula: 'V = I·R     P = V·I = V²/R = I²R',
  controls: [
    { key: 'V', label: 'Voltage', min: 0, max: 24, step: 0.5, value: 6, unit: 'V' },
    { key: 'R', label: 'Resistance', min: 1, max: 200, step: 1, value: 20, unit: 'Ω' },
  ],
  create: () => ({ flow: 0 }),
  step(s, p, dt) {
    const I = p.V / p.R
    s.flow = (s.flow + I * dt * 0.25) % 1
  },
  draw(ctx, s, _p, w, h) {
    const x0 = 60, y0 = 60, x1 = w - 60, y1 = h - 60
    ctx.strokeStyle = '#1f2330'; ctx.lineWidth = 2
    // rectangular loop
    const per = 2 * (x1 - x0) + 2 * (y1 - y0)
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y0); ctx.lineTo(x1, y1); ctx.lineTo(x0, y1); ctx.closePath(); ctx.stroke()
    // battery on left side
    ctx.fillStyle = '#fff'; ctx.fillRect(x0 - 8, (y0 + y1) / 2 - 18, 16, 36)
    ctx.strokeStyle = '#1f2330'; ctx.strokeRect(x0 - 8, (y0 + y1) / 2 - 18, 16, 36)
    ctx.beginPath(); ctx.moveTo(x0 - 10, (y0 + y1) / 2 - 8); ctx.lineTo(x0 + 10, (y0 + y1) / 2 - 8); ctx.moveTo(x0 - 5, (y0 + y1) / 2 + 8); ctx.lineTo(x0 + 5, (y0 + y1) / 2 + 8); ctx.stroke()
    // resistor on top side
    ctx.fillStyle = '#fff'; ctx.fillRect((x0 + x1) / 2 - 24, y0 - 8, 48, 16); ctx.strokeRect((x0 + x1) / 2 - 24, y0 - 8, 48, 16)
    // current dots
    const N = 24
    const total = per
    const off = (s.flow * total) % (total / N)
    ctx.fillStyle = '#c46f6f'
    for (let i = 0; i < N; i++) {
      const d = (i * (total / N) + off) % total
      let px = x0, py = y0
      let rem = d
      if (rem <= x1 - x0) { px = x0 + rem; py = y0 }
      else if (rem <= (x1 - x0) + (y1 - y0)) { px = x1; py = y0 + (rem - (x1 - x0)) }
      else if (rem <= 2 * (x1 - x0) + (y1 - y0)) { px = x1 - (rem - (x1 - x0) - (y1 - y0)); py = y1 }
      else { px = x0; py = y1 - (rem - 2 * (x1 - x0) - (y1 - y0)) }
      ctx.beginPath(); ctx.arc(px, py, 3, 0, Math.PI * 2); ctx.fill()
    }
  },
  readouts(_s, p) {
    const I = p.V / p.R
    return [
      { label: 'Voltage V', value: `${fmt(p.V)} V` },
      { label: 'Resistance R', value: `${fmt(p.R, 0)} Ω` },
      { label: 'Current I = V/R', value: `${fmt(I, 3)} A` },
      { label: 'Power P = V·I', value: `${fmt(p.V * I)} W` },
      { label: 'Power P = I²R', value: `${fmt(I * I * p.R)} W` },
    ]
  },
}

/* ---------------------- 5. Radioactive decay --------------------------- */

interface DecayState { t: number }

const decay: Scene<DecayState> = {
  id: 'radioactive-decay',
  title: 'Radioactive Decay (Half-Life)',
  topic: 'Nuclear physics',
  blurb: 'Unstable nuclei decay randomly, but the number left falls exponentially. After each half-life, half of what remains has decayed. N = N₀·e^(−λt).',
  formula: 'N = N₀ e^(−λt)     λ = ln2 / T½',
  controls: [
    { key: 'halflife', label: 'Half-life T½', min: 0.1, max: 20, step: 0.1, value: 2, unit: 's' },
    { key: 'N0', label: 'Initial nuclei', min: 10, max: 1000, step: 10, value: 100, unit: '' },
  ],
  create: () => ({ t: 0 }),
  step(s, _p, dt) { s.t += dt },
  draw(ctx, s, p, w, h) {
    const lambda = Math.LN2 / p.halflife
    const N = (t: number) => p.N0 * Math.exp(-lambda * t)
    const tMax = p.halflife * 5
    // axes
    const ox = 50, oy = h - 40, pw = w - 70, ph = h - 70
    ctx.strokeStyle = '#1f2330'
    ctx.beginPath(); ctx.moveTo(ox, 20); ctx.lineTo(ox, oy); ctx.lineTo(ox + pw, oy); ctx.stroke()
    // curve
    ctx.strokeStyle = '#5b5bf0'; ctx.lineWidth = 2; ctx.beginPath()
    for (let i = 0; i <= 100; i++) {
      const t = (i / 100) * tMax
      const x = ox + (t / tMax) * pw
      const y = oy - (N(t) / p.N0) * ph
      i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)
    }
    ctx.stroke(); ctx.lineWidth = 1
    // half-life gridlines
    ctx.strokeStyle = 'rgba(107,112,128,0.4)'; ctx.setLineDash([3, 3])
    for (let k = 1; k <= 4; k++) {
      const x = ox + (k * p.halflife / tMax) * pw
      ctx.beginPath(); ctx.moveTo(x, 20); ctx.lineTo(x, oy); ctx.stroke()
      const y = oy - (1 / 2 ** k) * ph
      ctx.beginPath(); ctx.moveTo(ox, y); ctx.lineTo(ox + pw, y); ctx.stroke()
    }
    ctx.setLineDash([])
    // current point
    const t = clamp(s.t, 0, tMax)
    const cx = ox + (t / tMax) * pw
    const cy = oy - (N(s.t) / p.N0) * ph
    ctx.fillStyle = '#c46f6f'; ctx.beginPath(); ctx.arc(cx, cy, 5, 0, Math.PI * 2); ctx.fill()
    // remaining bar
    const rem = N(s.t) / p.N0
    ctx.fillStyle = '#c9f26b'; ctx.fillRect(ox + pw - 24, oy - rem * ph, 20, rem * ph); ctx.strokeStyle = '#1f2330'; ctx.strokeRect(ox + pw - 24, oy - ph, 20, ph)
  },
  readouts(s, p) {
    const lambda = Math.LN2 / p.halflife
    const N = p.N0 * Math.exp(-lambda * s.t)
    const decayed = p.N0 - N
    return [
      { label: 'Time', value: `${fmt(s.t)} s` },
      { label: 'Half-life T½', value: `${fmt(p.halflife)} s` },
      { label: 'Decay constant λ', value: `${fmt(lambda, 4)} s⁻¹` },
      { label: 'Nuclei remaining', value: fmt(N, 1) },
      { label: 'Nuclei decayed', value: fmt(decayed, 1) },
      { label: 'Remaining', value: `${fmt((N / p.N0) * 100, 1)} %` },
    ]
  },
}

/* ----------------------- 6. Acid–base titration ------------------------ */

interface TitrState { vb: number }

function titrationPH(vb: number, Ca: number, Va: number, Cb: number): number {
  const molesA = Ca * Va
  const molesB = Cb * vb
  const totalV = Va + vb
  const Veq = molesA / Cb
  if (Math.abs(vb - Veq) < 1e-6) return 7
  if (vb < Veq) {
    const h = (molesA - molesB) / totalV // strong acid + strong base
    return clamp(-Math.log10(Math.max(h, 1e-12)), 0, 14)
  }
  const oh = (molesB - molesA) / totalV
  return clamp(14 + Math.log10(Math.max(oh, 1e-12)), 0, 14)
}

const titration: Scene<TitrState> = {
  id: 'titration',
  title: 'Acid–Base Titration (pH Curve)',
  topic: 'Acids & bases · chemistry',
  blurb: 'Titrate a strong acid with a strong base. pH stays flat, then jumps steeply through equivalence (pH 7), then rises in the base region.',
  formula: 'at equivalence: moles acid = moles base     Veq = Ca·Va / Cb',
  controls: [
    { key: 'Ca', label: 'Acid concentration', min: 0.01, max: 1, step: 0.01, value: 0.1, unit: 'M' },
    { key: 'Va', label: 'Acid volume', min: 1, max: 50, step: 1, value: 25, unit: 'mL' },
    { key: 'Cb', label: 'Base concentration', min: 0.01, max: 1, step: 0.01, value: 0.1, unit: 'M' },
  ],
  create: () => ({ vb: 0 }),
  step(s, p, dt) {
    const Veq = (p.Ca * p.Va) / p.Cb
    const maxVb = Math.max(50, Veq * 2)
    s.vb = clamp(s.vb + dt * (maxVb / 12), 0, maxVb)
  },
  draw(ctx, s, p, w, h) {
    const Veq = (p.Ca * p.Va) / p.Cb
    const maxVb = Math.max(50, Veq * 2)
    const ox = 50, oy = h - 40, pw = w - 70, ph = h - 70
    ctx.strokeStyle = '#1f2330'
    ctx.beginPath(); ctx.moveTo(ox, 20); ctx.lineTo(ox, oy); ctx.lineTo(ox + pw, oy); ctx.stroke()
    // pH=7 line
    ctx.strokeStyle = 'rgba(107,112,128,0.5)'; ctx.setLineDash([4, 4])
    const y7 = oy - (7 / 14) * ph
    ctx.beginPath(); ctx.moveTo(ox, y7); ctx.lineTo(ox + pw, y7); ctx.stroke()
    // equivalence line
    const xe = ox + (Veq / maxVb) * pw
    ctx.beginPath(); ctx.moveTo(xe, 20); ctx.lineTo(xe, oy); ctx.stroke(); ctx.setLineDash([])
    // curve
    ctx.strokeStyle = '#5b5bf0'; ctx.lineWidth = 2; ctx.beginPath()
    for (let i = 0; i <= 160; i++) {
      const vb = (i / 160) * maxVb
      const x = ox + (vb / maxVb) * pw
      const y = oy - (titrationPH(vb, p.Ca, p.Va, p.Cb) / 14) * ph
      i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)
    }
    ctx.stroke(); ctx.lineWidth = 1
    // current
    const cx = ox + (clamp(s.vb, 0, maxVb) / maxVb) * pw
    const cy = oy - (titrationPH(s.vb, p.Ca, p.Va, p.Cb) / 14) * ph
    ctx.fillStyle = '#c46f6f'; ctx.beginPath(); ctx.arc(cx, cy, 5, 0, Math.PI * 2); ctx.fill()
  },
  readouts(s, p) {
    const Veq = (p.Ca * p.Va) / p.Cb
    const pH = titrationPH(s.vb, p.Ca, p.Va, p.Cb)
    const phase = s.vb < Veq - 1e-3 ? 'acid region' : s.vb > Veq + 1e-3 ? 'base region' : 'equivalence'
    return [
      { label: 'Base added', value: `${fmt(s.vb, 1)} mL` },
      { label: 'pH', value: fmt(pH, 2) },
      { label: 'Equivalence Veq', value: `${fmt(Veq, 1)} mL` },
      { label: 'Region', value: phase },
    ]
  },
}

/* -------------------- 7. Reaction kinetics (Arrhenius) ----------------- */

interface KinState { a: number; t: number }

const kinetics: Scene<KinState> = {
  id: 'kinetics',
  title: 'Reaction Rate (Arrhenius)',
  topic: 'Chemical kinetics · chemistry',
  blurb: 'A reactant A is consumed in a first-order reaction. Rate = k[A]; k grows with temperature and falls with activation energy.',
  formula: 'k = A·e^(−Ea/RT)     rate = k[A]     d[A]/dt = −k[A]',
  controls: [
    { key: 'T', label: 'Temperature', min: 250, max: 500, step: 1, value: 300, unit: 'K' },
    { key: 'Ea', label: 'Activation energy', min: 10, max: 100, step: 1, value: 50, unit: 'kJ/mol' },
    { key: 'A', label: 'Pre-exponential A', min: 1e8, max: 1e13, step: 1e8, value: 1e10, unit: 's⁻¹' },
  ],
  create: () => ({ a: 1, t: 0 }),
  step(s, p, dt) {
    const k = p.A * Math.exp(-(p.Ea * 1000) / (R_GAS * p.T))
    s.a = clamp(s.a * Math.exp(-k * dt), 0, 1)
    s.t += dt
  },
  draw(ctx, s, p, w, h) {
    const k = p.A * Math.exp(-(p.Ea * 1000) / (R_GAS * p.T))
    const ox = 50, oy = h - 40, pw = w - 70, ph = h - 70
    ctx.strokeStyle = '#1f2330'
    ctx.beginPath(); ctx.moveTo(ox, 20); ctx.lineTo(ox, oy); ctx.lineTo(ox + pw, oy); ctx.stroke()
    // concentration curve [A](t)=e^{-kt}
    ctx.strokeStyle = '#5b5bf0'; ctx.lineWidth = 2; ctx.beginPath()
    const tMax = k > 1e-9 ? 5 / k : 10
    for (let i = 0; i <= 120; i++) {
      const t = (i / 120) * tMax
      const x = ox + (t / tMax) * pw
      const y = oy - Math.exp(-k * t) * ph
      i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)
    }
    ctx.stroke(); ctx.lineWidth = 1
    const cx = ox + (clamp(s.t, 0, tMax) / tMax) * pw
    const cy = oy - s.a * ph
    ctx.fillStyle = '#c46f6f'; ctx.beginPath(); ctx.arc(cx, cy, 5, 0, Math.PI * 2); ctx.fill()
  },
  readouts(s, p) {
    const k = p.A * Math.exp(-(p.Ea * 1000) / (R_GAS * p.T))
    return [
      { label: 'Reactant [A]', value: `${fmt(s.a * 100, 1)} %` },
      { label: 'Rate k[A]', value: `${fmt(k * s.a, 4)} s⁻¹` },
      { label: 'Rate constant k', value: `${fmt(k, 4)} s⁻¹` },
      { label: 'Temperature', value: `${fmt(p.T, 0)} K` },
    ]
  },
}

/* ---------------------- 8. Population growth --------------------------- */

interface PopState { n: number; t: number }

const population: Scene<PopState> = {
  id: 'population',
  title: 'Population Growth (Logistic)',
  topic: 'Ecology · biology',
  blurb: 'A population grows exponentially at first, then slows as it approaches the carrying capacity K. dN/dt = r·N·(1 − N/K).',
  formula: 'exponential: N = N₀e^(rt)     logistic: dN/dt = rN(1 − N/K)',
  controls: [
    { key: 'r', label: 'Growth rate r', min: 0.01, max: 2, step: 0.01, value: 0.5, unit: '1/s' },
    { key: 'K', label: 'Carrying capacity K', min: 10, max: 10000, step: 10, value: 500, unit: '' },
    { key: 'N0', label: 'Initial population', min: 1, max: 1000, step: 1, value: 10, unit: '' },
  ],
  create: (p) => ({ n: p.N0, t: 0 }),
  step(s, p, dt) {
    const dN = p.r * s.n * (1 - s.n / p.K) * dt
    s.n = clamp(s.n + dN, 0, p.K * 1.5)
    s.t += dt
  },
  draw(ctx, s, p, w, h) {
    const ox = 50, oy = h - 40, pw = w - 70, ph = h - 70
    ctx.strokeStyle = '#1f2330'
    ctx.beginPath(); ctx.moveTo(ox, 20); ctx.lineTo(ox, oy); ctx.lineTo(ox + pw, oy); ctx.stroke()
    // K line
    const yK = oy - ph
    ctx.strokeStyle = 'rgba(107,112,128,0.5)'; ctx.setLineDash([4, 4])
    ctx.beginPath(); ctx.moveTo(ox, yK); ctx.lineTo(ox + pw, yK); ctx.stroke(); ctx.setLineDash([])
    // simulate curve fresh
    ctx.strokeStyle = '#5b5bf0'; ctx.lineWidth = 2; ctx.beginPath()
    let n = p.N0
    const tMax = 20
    for (let i = 0; i <= 160; i++) {
      const t = (i / 160) * tMax
      const x = ox + (t / tMax) * pw
      const y = oy - (n / p.K) * ph
      i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)
      // advance
      const steps = 4
      for (let j = 0; j < steps; j++) n = clamp(n + p.r * n * (1 - n / p.K) * (tMax / 160 / steps), 0, p.K * 1.5)
    }
    ctx.stroke(); ctx.lineWidth = 1
    // current
    const cx = ox + (clamp(s.t, 0, tMax) / tMax) * pw
    const cy = oy - (s.n / p.K) * ph
    ctx.fillStyle = '#c46f6f'; ctx.beginPath(); ctx.arc(cx, cy, 5, 0, Math.PI * 2); ctx.fill()
  },
  readouts(s, p) {
    const dN = p.r * s.n * (1 - s.n / p.K)
    return [
      { label: 'Population N', value: fmt(s.n, 1) },
      { label: 'dN/dt', value: fmt(dN, 2) },
      { label: 'Carrying capacity K', value: fmt(p.K, 0) },
      { label: '% of K', value: `${fmt((s.n / p.K) * 100, 1)} %` },
    ]
  },
}

/* ---------------------- 9. Enzyme kinetics (MM) ------------------------ */

interface EnzState { s: number; prod: number; t: number }

const enzyme: Scene<EnzState> = {
  id: 'enzyme',
  title: 'Enzyme Kinetics (Michaelis–Menten)',
  topic: 'Enzymes · biology',
  blurb: 'An enzyme speeds a reaction without being used up. Reaction rate rises with substrate, then saturates at Vmax. v = Vmax·[S] / (Km + [S]).',
  formula: 'v = Vmax·[S] / (Km + [S])',
  controls: [
    { key: 'Vmax', label: 'Vmax', min: 0.1, max: 10, step: 0.1, value: 1, unit: 'µM/s' },
    { key: 'Km', label: 'Km', min: 0.01, max: 5, step: 0.01, value: 0.5, unit: 'µM' },
    { key: 'S0', label: 'Initial substrate', min: 0.1, max: 10, step: 0.1, value: 5, unit: 'µM' },
  ],
  create: (p) => ({ s: p.S0, prod: 0, t: 0 }),
  step(s, p, dt) {
    const v = (p.Vmax * s.s) / (p.Km + s.s)
    const ds = Math.min(s.s, v * dt)
    s.s -= ds
    s.prod += ds
    s.t += dt
  },
  draw(ctx, s, p, w, h) {
    const ox = 50, oy = h - 40, pw = w - 70, ph = h - 70
    ctx.strokeStyle = '#1f2330'
    ctx.beginPath(); ctx.moveTo(ox, 20); ctx.lineTo(ox, oy); ctx.lineTo(ox + pw, oy); ctx.stroke()
    const sMax = Math.max(p.S0, p.Km * 3, 1)
    const vMaxScale = p.Vmax
    // Vmax line
    ctx.strokeStyle = 'rgba(107,112,128,0.5)'; ctx.setLineDash([4, 4])
    const yV = oy - ph
    ctx.beginPath(); ctx.moveTo(ox, yV); ctx.lineTo(ox + pw, yV); ctx.stroke(); ctx.setLineDash([])
    // v vs [S] curve
    ctx.strokeStyle = '#5b5bf0'; ctx.lineWidth = 2; ctx.beginPath()
    for (let i = 0; i <= 140; i++) {
      const sub = (i / 140) * sMax
      const v = (p.Vmax * sub) / (p.Km + sub)
      const x = ox + (sub / sMax) * pw
      const y = oy - (v / vMaxScale) * ph
      i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)
    }
    ctx.stroke(); ctx.lineWidth = 1
    // Km vertical
    const xKm = ox + (p.Km / sMax) * pw
    ctx.strokeStyle = 'rgba(196,111,111,0.6)'; ctx.setLineDash([3, 3]); ctx.beginPath(); ctx.moveTo(xKm, 20); ctx.lineTo(xKm, oy); ctx.stroke(); ctx.setLineDash([])
    // current
    const cur = (p.Vmax * s.s) / (p.Km + s.s)
    const cx = ox + (clamp(s.s, 0, sMax) / sMax) * pw
    const cy = oy - (cur / vMaxScale) * ph
    ctx.fillStyle = '#c46f6f'; ctx.beginPath(); ctx.arc(cx, cy, 5, 0, Math.PI * 2); ctx.fill()
  },
  readouts(s, p) {
    const v = (p.Vmax * s.s) / (p.Km + s.s)
    return [
      { label: 'Substrate [S]', value: `${fmt(s.s, 3)} µM` },
      { label: 'Product', value: `${fmt(s.prod, 3)} µM` },
      { label: 'Rate v', value: `${fmt(v, 3)} µM/s` },
      { label: 'Vmax', value: `${fmt(p.Vmax)} µM/s` },
      { label: 'Km', value: `${fmt(p.Km)} µM` },
      { label: 'v/Vmax', value: `${fmt((v / p.Vmax) * 100, 1)} %` },
    ]
  },
}

/* --------------------- 10. Unit circle & sine -------------------------- */

interface UCState { theta: number }

const unitCircle: Scene<UCState> = {
  id: 'unit-circle',
  title: 'Unit Circle & Sine Wave',
  topic: 'Trigonometry · mathematics',
  blurb: 'A point spins around the unit circle. Its height is sinθ, its horizontal position is cosθ. Unrolling the height traces a sine wave.',
  formula: 'sin²θ + cos²θ = 1     sin(θ) = y, cos(θ) = x',
  controls: [
    { key: 'speed', label: 'Angular speed', min: 0.1, max: 3, step: 0.1, value: 1, unit: 'rad/s' },
  ],
  create: () => ({ theta: 0 }),
  step(s, p, dt) { s.theta = (s.theta + dt * p.speed) % (Math.PI * 2) },
  draw(ctx, s, _p, w, h) {
    const th = s.theta
    // left: unit circle
    const cx = w * 0.28, cy = h / 2, R = Math.min(w * 0.22, h * 0.4)
    ctx.strokeStyle = '#c9c9d6'
    ctx.beginPath(); ctx.moveTo(cx - R - 10, cy); ctx.lineTo(cx + R + 10, cy); ctx.moveTo(cx, cy - R - 10); ctx.lineTo(cx, cy + R + 10); ctx.stroke()
    ctx.strokeStyle = '#1f2330'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.stroke(); ctx.lineWidth = 1
    const px = cx + R * Math.cos(th), py = cy - R * Math.sin(th)
    // radius + projections
    ctx.strokeStyle = '#5b5bf0'; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(px, py); ctx.stroke()
    ctx.strokeStyle = 'rgba(91,91,240,0.5)'; ctx.setLineDash([3, 3])
    ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px, cy); ctx.moveTo(px, py); ctx.lineTo(cx, py); ctx.stroke(); ctx.setLineDash([])
    ctx.fillStyle = '#c46f6f'; ctx.beginPath(); ctx.arc(px, py, 5, 0, Math.PI * 2); ctx.fill()
    // right: sine wave unrolled
    const ox = w * 0.52, wW = w * 0.44, midY = cy
    ctx.strokeStyle = '#c9c9d6'; ctx.beginPath(); ctx.moveTo(ox, midY); ctx.lineTo(ox + wW, midY); ctx.stroke()
    ctx.strokeStyle = '#c46f6f'; ctx.lineWidth = 2; ctx.beginPath()
    for (let i = 0; i <= 160; i++) {
      const a = (i / 160) * Math.PI * 2
      const x = ox + (a / (Math.PI * 2)) * wW
      const y = midY - R * Math.sin(a)
      i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)
    }
    ctx.stroke(); ctx.lineWidth = 1
    // current x on wave
    const wx = ox + (th / (Math.PI * 2)) * wW
    ctx.fillStyle = '#5b5bf0'; ctx.beginPath(); ctx.arc(wx, midY - R * Math.sin(th), 5, 0, Math.PI * 2); ctx.fill()
  },
  readouts(s, _p) {
    const th = s.theta
    const sin = Math.sin(th), cos = Math.cos(th)
    const tan = Math.abs(cos) < 1e-6 ? NaN : sin / cos
    return [
      { label: 'θ', value: `${fmt((th * 180) / Math.PI, 1)}° (${fmt(th, 3)} rad)` },
      { label: 'sin θ', value: fmt(sin, 4) },
      { label: 'cos θ', value: fmt(cos, 4) },
      { label: 'tan θ', value: Number.isFinite(tan) ? fmt(tan, 4) : 'undefined' },
      { label: 'sin²θ + cos²θ', value: fmt(sin * sin + cos * cos, 4) },
    ]
  },
}

export const EXTRA_SCENES: Scene<any>[] = [
  shmSpring,
  collision,
  incline,
  circuit,
  decay,
  titration,
  kinetics,
  population,
  enzyme,
  unitCircle,
]
