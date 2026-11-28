/**
 * Topic-based interactive exercises. Each unit topic has its own question
 * makers, so a Maths unit asks about graphs of functions, a Physics unit asks
 * about motion and forces, and so on. Levels change the numbers and the
 * tolerance; everything is generated from a seed so a set can be rebuilt.
 */
import type { Level } from '@shared/levels'
import { BANK } from './interactiveBank'

export type Task =
  | {
      kind: 'drag'
      prompt: string
      x0: number
      target: number
      tol: number
      reveal: string
    }
  | {
      kind: 'plot'
      prompt: string
      label: string
      fn: (x: number) => number
      xs: number[]
      step: number
      tol: number
      reveal: string
    }
  | {
      kind: 'slider'
      prompt: string
      unit: string
      min: number
      max: number
      stepSize: number
      tol: number
      target: number
      reveal: string
      /** Motion to animate after Run: start speed u (m/s), time t (s). */
      motion?: { u: number; t: number }
    }

export type TopicId =
  | 'physics-motion'
  | 'physics-dynamics'
  | 'physics-vectors'
  | 'physics-heat'
  | 'physics-electricity'
  | 'physics-nuclear'
  | 'math-functions'
  | 'math-rational'
  | 'math-matrices'
  | 'math-determinants'
  | 'math-transformations'
  | 'math-statistics'
  | 'math-probability'
  | 'math-vectors'
  | 'chem-kinetics'
  | 'chem-gases'
  | 'chem-atomic'
  | 'chem-bonding'
  | 'chem-organic'
  | 'chem-equilibrium'
  | 'bio-enzymes'
  | 'bio-genetics'
  | 'bio-population'
  | 'bio-human'

export const TOPIC_LABEL: Record<TopicId, string> = {
  'physics-motion': 'Motion',
  'physics-dynamics': 'Dynamics',
  'physics-vectors': 'Vectors',
  'physics-heat': 'Heat and energy',
  'physics-electricity': 'Electric circuits',
  'physics-nuclear': 'Radioactive decay',
  'math-functions': 'Functions and graphs',
  'math-rational': 'Rational functions',
  'math-matrices': 'Matrices',
  'math-determinants': 'Determinants',
  'math-transformations': 'Transformations',
  'math-statistics': 'Statistics',
  'math-probability': 'Probability',
  'math-vectors': 'Vectors (2D)',
  'chem-kinetics': 'Reaction rates',
  'chem-gases': 'Gas laws',
  'chem-atomic': 'Atomic structure',
  'chem-bonding': 'Chemical bonding',
  'chem-organic': 'Organic compounds',
  'chem-equilibrium': 'Equilibrium',
  'bio-enzymes': 'Enzyme kinetics',
  'bio-genetics': 'Inheritance',
  'bio-population': 'Population growth',
  'bio-human': 'Human body',
}

/**
 * The topic a unit belongs to, or null when no interactive exercises exist for it yet.
 * The subject is needed because some unit names ("Vectors") appear in more than one subject.
 */
export function topicFor(unitName: string, subject = ''): TopicId | null {
  const n = unitName.toLowerCase()
  const sub = subject.toLowerCase()
  if (/physic/.test(sub)) {
    if (/motion/.test(n)) return 'physics-motion'
    if (/dynamics/.test(n)) return 'physics-dynamics'
    if (/vector/.test(n)) return 'physics-vectors'
    if (/heat|calorimetry/.test(n)) return 'physics-heat'
    if (/electr/.test(n)) return 'physics-electricity'
    if (/nuclear/.test(n)) return 'physics-nuclear'
    return null
  }
  if (/math/.test(sub)) {
    if (/rational/.test(n)) return 'math-rational'
    if (/relations|functions/.test(n)) return 'math-functions'
    if (/matri/.test(n)) return 'math-matrices'
    if (/determinant/.test(n)) return 'math-determinants'
    if (/transformation/.test(n)) return 'math-transformations'
    if (/statistic/.test(n)) return 'math-statistics'
    if (/probab/.test(n)) return 'math-probability'
    if (/vector/.test(n)) return 'math-vectors'
    return null
  }
  if (/chem/.test(sub)) {
    if (/kinetic/.test(n)) return 'chem-kinetics'
    if (/physical states|gas/.test(n)) return 'chem-gases'
    if (/atomic/.test(n)) return 'chem-atomic'
    if (/bonding/.test(n)) return 'chem-bonding'
    if (/organic/.test(n)) return 'chem-organic'
    if (/equilibrium/.test(n)) return 'chem-equilibrium'
    return null
  }
  if (/bio/.test(sub)) {
    if (/enzyme/.test(n)) return 'bio-enzymes'
    if (/genetic/.test(n)) return 'bio-genetics'
    if (/population/.test(n)) return 'bio-population'
    if (/human/.test(n)) return 'bio-human'
    return null
  }
  return null
}

/* ----------------------------- small helpers ----------------------------- */

/** Seeded PRNG so a set of tasks can be regenerated the same way. */
function mulberry32(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

type Rnd = () => number

function int(rnd: Rnd, lo: number, hi: number) {
  return lo + Math.floor(rnd() * (hi - lo + 1))
}
function pick<T>(rnd: Rnd, arr: T[]): T {
  return arr[Math.floor(rnd() * arr.length)]
}
function stepped(rnd: Rnd, lo: number, hi: number, step: number) {
  return round(lo + int(rnd, 0, Math.round((hi - lo) / step)) * step, 3)
}
function round(v: number, digits = 2) {
  const f = 10 ** digits
  return Math.round(v * f) / f
}
/** Number as text without floating-point noise. */
function num(v: number) {
  return String(round(v, 3))
}
function signed(c: number) {
  return c < 0 ? `− ${Math.abs(c)}` : `+ ${c}`
}
/** "x + 2" or "x − 2". */
function xPlus(c: number) {
  return c < 0 ? `x − ${Math.abs(c)}` : `x + ${c}`
}
function table(xs: number[], fn: (x: number) => number) {
  return xs.map((x) => `(${num(x)}, ${num(fn(x))})`).join('  ')
}

type Maker = (level: Level, rnd: Rnd) => Task

/* ------------------------------ physics: motion -------------------------- */

const dragMotion: Maker = (level, rnd) => {
  if (level === 'easy') {
    const x0 = int(rnd, 0, 2)
    const v = int(rnd, 1, 3)
    const t = int(rnd, 1, 3)
    const target = x0 + v * t
    return {
      kind: 'drag',
      x0,
      target,
      tol: 0.5,
      prompt: `A car is at x = ${x0} m and moves at a constant ${v} m/s for ${t} s. Drag the car to where it is after ${t} s.`,
      reveal: `Displacement = v·t = ${v} × ${t} = ${v * t} m, so x = ${x0} + ${v * t} = ${target} m`,
    }
  }
  if (level === 'medium') {
    const x0 = stepped(rnd, 0, 3, 0.5)
    const v = stepped(rnd, 0.5, 2.5, 0.5)
    const t = int(rnd, 2, 4)
    const target = round(x0 + v * t)
    return {
      kind: 'drag',
      x0,
      target,
      tol: 0.25,
      prompt: `A trolley is at x = ${num(x0)} m and moves at a constant ${num(v)} m/s for ${t} s. Drag it to its final position.`,
      reveal: `x = x₀ + v·t = ${num(x0)} + ${num(v)} × ${t} = ${num(target)} m`,
    }
  }
  const x0 = stepped(rnd, 0, 2, 0.5)
  const u = stepped(rnd, 0, 1.5, 0.5)
  const a = pick(rnd, [-0.5, 0.5, 1, -1])
  const t = int(rnd, 2, 4)
  const target = round(x0 + u * t + 0.5 * a * t * t)
  return {
    kind: 'drag',
    x0,
    target,
    tol: 0.2,
    prompt: `A cart starts at x = ${num(x0)} m with speed ${num(u)} m/s and accelerates at ${a} m/s² for ${t} s. Drag it to its final position.`,
    reveal: `x = x₀ + u·t + ½·a·t² = ${num(x0)} + ${num(u)}×${t} + ½×(${a})×${t}² = ${num(target)} m`,
  }
}

/** Acceleration from distance: s = u·t + ½·a·t², so a = 2(s − u·t)/t². */
const sliderAcceleration: Maker = (level, rnd) => {
  if (level === 'easy') {
    const t = 2
    const a = int(rnd, 1, 4)
    const s = a * 2
    return {
      kind: 'slider',
      unit: 'm/s²',
      min: 0,
      max: 5,
      stepSize: 0.5,
      tol: 0.25,
      target: a,
      motion: { u: 0, t },
      prompt: `A trolley starts from rest and covers ${s} m in ${t} s. Set the acceleration on the slider.`,
      reveal: `a = 2s / t² = 2×${s} / ${t}² = ${a} m/s²`,
    }
  }
  if (level === 'medium') {
    const t = 3
    const a = pick(rnd, [0.5, 1, 1.5, 2, 2.5, 3])
    const s = round(a * 4.5)
    return {
      kind: 'slider',
      unit: 'm/s²',
      min: 0,
      max: 4,
      stepSize: 0.1,
      tol: 0.15,
      target: a,
      motion: { u: 0, t },
      prompt: `A trolley starts from rest and covers ${num(s)} m in ${t} s. Set the acceleration on the slider.`,
      reveal: `a = 2s / t² = 2×${num(s)} / ${t}² = ${num(a)} m/s²`,
    }
  }
  const u = pick(rnd, [0, 2, 4])
  const t = int(rnd, 2, 3)
  const a = pick(rnd, [-2, -1, 1, 2, 3])
  const s = round(u * t + 0.5 * a * t * t)
  return {
    kind: 'slider',
    unit: 'm/s²',
    min: -4,
    max: 4,
    stepSize: 0.1,
    tol: 0.15,
    target: a,
    motion: { u, t },
    prompt: `A trolley moving at ${u} m/s covers ${num(s)} m in ${t} s while speeding up steadily. Find its acceleration (negative if it slows down).`,
    reveal: `a = 2(s − u·t) / t² = 2(${num(s)} − ${u}×${t}) / ${t}² = ${num(a)} m/s²`,
  }
}

/* ----------------------------- physics: dynamics ------------------------ */

const sliderNewton: Maker = (level, rnd) => {
  if (level === 'easy') {
    const m = int(rnd, 2, 5)
    const a = int(rnd, 1, 5)
    const F = m * a
    return {
      kind: 'slider',
      unit: 'm/s²',
      min: 0,
      max: 10,
      stepSize: 0.5,
      tol: 0.25,
      target: a,
      prompt: `A ${m} kg trolley has a net force of ${F} N acting on it. Set its acceleration (a = F / m).`,
      reveal: `a = F / m = ${F} / ${m} = ${a} m/s²`,
    }
  }
  if (level === 'medium') {
    const m = int(rnd, 2, 6)
    const a = stepped(rnd, 0.5, 4, 0.5)
    const F = round(m * a)
    return {
      kind: 'slider',
      unit: 'm/s²',
      min: 0,
      max: 10,
      stepSize: 0.1,
      tol: 0.15,
      target: a,
      prompt: `A ${m} kg block is pushed with a net force of ${num(F)} N. Set its acceleration.`,
      reveal: `a = F / m = ${num(F)} / ${m} = ${num(a)} m/s²`,
    }
  }
  // Pick the acceleration first so the answer always fits the slider.
  const m = int(rnd, 2, 6)
  const a = stepped(rnd, 0.5, 8, 0.5)
  const f = int(rnd, 2, 10)
  const F = round(m * a + f)
  return {
    kind: 'slider',
    unit: 'm/s²',
    min: 0,
    max: 10,
    stepSize: 0.1,
    tol: 0.15,
    target: a,
    prompt: `A ${m} kg box is pulled with ${num(F)} N while friction opposes it with ${f} N. Find its acceleration (Newton's second law: a = (F − f) / m).`,
    reveal: `a = (F − f) / m = (${num(F)} − ${f}) / ${m} = ${num(a)} m/s²`,
  }
}

/* ------------------------------ math: functions ------------------------- */

const plotLinear: Maker = (level, rnd) => {
  if (level === 'easy') {
    const m = pick(rnd, [1, 2, -1])
    const c = int(rnd, -1, 2)
    const fn = (x: number) => m * x + c
    const xs = [-1, 0, 1, 2]
    return {
      kind: 'plot',
      label: `y = ${m}x ${signed(c)}`,
      fn,
      xs,
      step: 1,
      tol: 0.5,
      prompt: `Plot the line y = ${m}x ${signed(c)} at x = ${xs.join(', ')}. Click a grid point to place it; click it again to remove it.`,
      reveal: `Correct points: ${table(xs, fn)}`,
    }
  }
  if (level === 'medium') {
    const m = pick(rnd, [-1.5, -0.5, 0.5, 1.5])
    const c = stepped(rnd, -3, 3, 0.5)
    const fn = (x: number) => m * x + c
    const xs = [-2, -1, 0, 1, 2]
    return {
      kind: 'plot',
      label: `y = ${num(m)}x ${signed(c)}`,
      fn,
      xs,
      step: 0.5,
      tol: 0.25,
      prompt: `Plot y = ${num(m)}x ${signed(c)} at x = ${xs.join(', ')}. Points snap to half units.`,
      reveal: `Correct points: ${table(xs, fn)}`,
    }
  }
  const m = pick(rnd, [-2, -1, 1, 2])
  const c = stepped(rnd, -2, 2, 0.5)
  const fn = (x: number) => m * x + c
  const xs = [-2, -1, 0, 1, 2]
  return {
    kind: 'plot',
    label: `y = ${m}x ${signed(c)}`,
    fn,
    xs,
    step: 0.5,
    tol: 0.25,
    prompt: `Find the line y = ${m}x ${signed(c)} and plot it at x = ${xs.join(', ')}.`,
    reveal: `Correct points: ${table(xs, fn)}`,
  }
}

const plotQuadratic: Maker = (level, rnd) => {
  if (level === 'easy') {
    const c = int(rnd, -1, 2)
    const fn = (x: number) => x * x + c
    const xs = [-2, -1, 0, 1, 2]
    return {
      kind: 'plot',
      label: `y = x² ${signed(c)}`,
      fn,
      xs,
      step: 1,
      tol: 0.5,
      prompt: `Plot y = x² ${signed(c)} at x = ${xs.join(', ')}.`,
      reveal: `Correct points: ${table(xs, fn)}`,
    }
  }
  const a = pick(rnd, level === 'medium' ? [0.5, 1] : [-0.5, -1])
  const c = int(rnd, -2, 2)
  const fn = (x: number) => a * x * x + c
  const xs = [-2, -1, 0, 1, 2]
  return {
    kind: 'plot',
    label: `y = ${a}x² ${signed(c)}`,
    fn,
    xs,
    step: 0.5,
    tol: 0.25,
    prompt: `Plot y = ${a}x² ${signed(c)} at x = ${xs.join(', ')}. Points snap to half units.`,
    reveal: `Correct points: ${table(xs, fn)}`,
  }
}

/* ------------------------------ math: rational -------------------------- */

const plotReciprocal: Maker = (level, rnd) => {
  if (level === 'easy') {
    const k = pick(rnd, [1, 2])
    const fn = (x: number) => k / x
    const xs = [-2, -1, 1, 2]
    return {
      kind: 'plot',
      label: `y = ${k}/x`,
      fn,
      xs,
      step: 1,
      tol: 0.5,
      prompt: `Plot y = ${k}/x at x = ${xs.join(', ')}. The graph never touches x = 0, so do not plot there.`,
      reveal: `Correct points: ${table(xs, fn)}. The vertical asymptote is x = 0.`,
    }
  }
  const h = pick(rnd, [1, -1])
  const k = pick(rnd, level === 'medium' ? [2] : [2, 4])
  const fn = (x: number) => k / (x - h)
  const xs = [h - 2, h - 1, h + 1, h + 2]
  const denom = `(x ${h < 0 ? '+' : '−'} ${Math.abs(h)})`
  return {
    kind: 'plot',
    label: `y = ${k}/${denom}`,
    fn,
    xs,
    step: 1,
    tol: 0.5,
    prompt: `Plot y = ${k}/${denom} at x = ${xs.join(', ')}. The graph has a vertical asymptote at x = ${h}, so leave out x = ${h}.`,
    reveal: `Correct points: ${table(xs, fn)}. The vertical asymptote is x = ${h}.`,
  }
}

/** A removable discontinuity: (x² − a²)/(x − a) simplifies to x + a for x ≠ a. */
const plotHole: Maker = (_level, rnd) => {
  const a = pick(rnd, [2, -2])
  const fn = (x: number) => (x * x - 4) / (x - a)
  const xs = [-1, 0, 1, 3]
  const denom = `(x ${a < 0 ? '+' : '−'} ${Math.abs(a)})`
  return {
    kind: 'plot',
    label: `y = (x² − 4)/${denom}`,
    fn,
    xs,
    step: 0.5,
    tol: 0.25,
    prompt: `Plot y = (x² − 4)/${denom} at x = ${xs.join(', ')}. The point x = ${a} is not defined, so leave it out.`,
    reveal: `Factor the top: (x² − 4) = (x − 2)(x + 2), so the function equals ${xPlus(a)} for x ≠ ${a}. ${table(xs, fn)}`,
  }
}

/* ------------------------------ chemistry: kinetics --------------------- */

const plotHalfLife: Maker = (level) => {
  const A0 = 4
  const T = level === 'easy' ? 1 : 2
  const fn = (t: number) => A0 * Math.pow(0.5, t / T)
  const xs = [0, T, 2 * T, 3 * T]
  return {
    kind: 'plot',
    label: `[A] = 4 × (½)^(t / ${T})`,
    fn,
    xs,
    step: 0.5,
    tol: 0.25,
    prompt: `A first-order reaction starts with [A] = 4 mol/L and has a half-life of ${T} s. Plot [A] (y, mol/L) against time (x, s) at t = ${xs.join(', ')} s.`,
    reveal: `Each half-life halves [A]: ${table(xs, fn)}`,
  }
}

/** Fraction remaining after n half-lives is (½)^n. */
const sliderHalfLives: Maker = (level, rnd) => {
  const n = level === 'easy' ? int(rnd, 1, 2) : level === 'medium' ? 3 : 4
  const target = Math.pow(0.5, n)
  return {
    kind: 'slider',
    unit: 'of the start',
    min: 0,
    max: 1,
    stepSize: level === 'easy' ? 0.05 : 0.0125,
    tol: level === 'easy' ? 0.025 : 0.01,
    target,
    prompt: `A first-order reactant decays. What fraction of its starting amount remains after ${n} half-lives? Set the slider between 0 and 1.`,
    reveal: `Fraction left = (½)^${n} = ${num(target)}`,
  }
}

/* ------------------------------ chemistry: gases ------------------------ */

const plotBoyle: Maker = (level, _rnd) => {
  const k = level === 'easy' ? 6 : 4
  const fn = (x: number) => k / x
  const xs = level === 'easy' ? [1, 2, 3, 6] : [1, 2, 4]
  return {
    kind: 'plot',
    label: `P = ${k}/V`,
    fn,
    xs,
    step: level === 'easy' ? 1 : 0.5,
    tol: 0.25,
    prompt: `Boyle's law at constant temperature: P·V = ${k} atm·L. Plot pressure (y, atm) against volume (x, L) at V = ${xs.join(', ')} L.`,
    reveal: `P = ${k}/V: ${table(xs, fn)}`,
  }
}

const sliderBoyle: Maker = (level, rnd) => {
  const P1 = level === 'easy' ? int(rnd, 1, 3) * 2 : pick(rnd, [2, 3, 4, 6])
  const V1 = level === 'easy' ? 2 : pick(rnd, [2, 3, 4])
  const V2 = pick(rnd, level === 'easy' ? [4] : [3, 5, 6, 8])
  const P2 = round((P1 * V1) / V2, 3)
  return {
    kind: 'slider',
    unit: 'atm',
    min: 0,
    max: 10,
    stepSize: 0.1,
    tol: 0.1,
    target: P2,
    prompt: `A gas has pressure ${P1} atm at volume ${V1} L. At constant temperature the volume changes to ${V2} L. Set the new pressure (Boyle's law: P₁V₁ = P₂V₂).`,
    reveal: `P₂ = P₁V₁ / V₂ = ${P1}×${V1} / ${V2} = ${num(P2)} atm`,
  }
}

/* ------------------------------ biology: enzymes ------------------------ */

/** Michaelis–Menten: v = Vmax·S / (Km + S). */
const plotMichaelis: Maker = (level, _rnd) => {
  const Vmax = level === 'easy' ? 4 : level === 'medium' ? 6 : 8
  const Km = level === 'easy' ? 1 : 2
  const fn = (S: number) => (Vmax * S) / (Km + S)
  const xs = level === 'easy' ? [0, 1, 3] : [0, 2, 6]
  return {
    kind: 'plot',
    label: `v = ${Vmax}S / (${Km} + S)`,
    fn,
    xs,
    step: level === 'easy' ? 1 : 0.5,
    tol: 0.25,
    prompt: `Reaction rate (y) against substrate concentration (x) follows v = Vmax·S / (Km + S), with Vmax = ${Vmax} and Km = ${Km}. Plot the rate at S = ${xs.join(', ')}.`,
    reveal: `Rate at each S: ${table(xs, fn)}`,
  }
}

/** Fraction of Vmax reached when [S] = k·Km is k / (1 + k). */
const sliderMichaelis: Maker = (level, rnd) => {
  const k = level === 'easy' ? 1 : level === 'medium' ? pick(rnd, [2, 3]) : pick(rnd, [3, 4, 9])
  const target = round(k / (1 + k), 4)
  return {
    kind: 'slider',
    unit: 'of Vmax',
    min: 0,
    max: 1,
    stepSize: 0.01,
    tol: 0.03,
    target,
    prompt: `An enzyme has [S] = ${k} × Km. What fraction of Vmax is the reaction rate? Use v = Vmax·S / (Km + S). Set the slider between 0 and 1.`,
    reveal: `v / Vmax = ${k} / (1 + ${k}) = ${num(target)}`,
  }
}

/* ------------------------------ biology: genetics ----------------------- */

const crossesMonohybrid = [
  { cross: 'Aa × Aa', want: 'aa', p: 0.25 },
  { cross: 'Aa × Aa', want: 'Aa', p: 0.5 },
  { cross: 'Aa × aa', want: 'Aa', p: 0.5 },
  { cross: 'Aa × Aa', want: 'A_ (dominant phenotype)', p: 0.75 },
]
const crossesDihybrid = [
  { cross: 'AaBb × AaBb', want: 'aabb', p: 0.0625 },
  { cross: 'AaBb × AaBb', want: 'A_B_ (both dominant)', p: 0.5625 },
]

/** Punnett square probability, set on a slider from 0 to 1. */
const sliderPunnett: Maker = (level, rnd) => {
  const pool = level === 'hard' ? crossesDihybrid : crossesMonohybrid
  const c = pick(rnd, level === 'easy' ? crossesMonohybrid.slice(0, 2) : pool)
  return {
    kind: 'slider',
    unit: 'probability',
    min: 0,
    max: 1,
    stepSize: 0.0125,
    tol: 0.01,
    target: c.p,
    prompt: `Parents: ${c.cross}. What is the probability that an offspring is ${c.want}? Set the slider between 0 and 1 (use a Punnett square).`,
    reveal: `Punnett square for ${c.cross}: probability = ${num(c.p)}`,
  }
}

/* ------------------------------ more topics (added) --------------------- */

function sliderOf(o: {
  prompt: string
  reveal: string
  target: number
  unit: string
  min: number
  max: number
  stepSize: number
  tol: number
  motion?: { u: number; t: number }
}): Task {
  return { kind: 'slider', ...o }
}

const m2 = (a: number, b: number, c: number, d: number) => `[[${a}, ${b}], [${c}, ${d}]]`
const det3 = (r: number[][]) =>
  r[0][0] * (r[1][1] * r[2][2] - r[1][2] * r[2][1]) -
  r[0][1] * (r[1][0] * r[2][2] - r[1][2] * r[2][0]) +
  r[0][2] * (r[1][0] * r[2][1] - r[1][1] * r[2][0])

/* physics: vectors */
const dragVectors: Maker = (level, rnd) => {
  const a = level === 'easy' ? int(rnd, 2, 5) : stepped(rnd, 1, 6, 0.5)
  const b = level === 'easy' ? int(rnd, 1, 4) : stepped(rnd, 1, 6, 0.5)
  if (level !== 'hard') {
    const target = round(a - b)
    return {
      kind: 'drag',
      x0: 0,
      target,
      tol: level === 'easy' ? 0.5 : 0.25,
      prompt: `A walker moves ${num(a)} m east, then ${num(b)} m west. Drag the walker to the final position (east is positive).`,
      reveal: `Displacement = ${num(a)} − ${num(b)} = ${num(target)} m`,
    }
  }
  const c = stepped(rnd, 1, 4, 0.5)
  const target = round(a + b - c)
  return {
    kind: 'drag',
    x0: 0,
    target,
    tol: 0.25,
    prompt: `A walker moves ${num(a)} m east, then ${num(b)} m east, then ${num(c)} m west. Drag the walker to the final position.`,
    reveal: `Displacement = ${num(a)} + ${num(b)} − ${num(c)} = ${num(target)} m`,
  }
}

const sliderResultant: Maker = (level, rnd) => {
  if (level === 'easy') {
    const [p, q, r] = pick(rnd, [[3, 4, 5], [5, 12, 13], [6, 8, 10]])
    return sliderOf({
      prompt: `Two perpendicular displacements of ${p} m and ${q} m are added as vectors. Find the resultant length (use the slider).`,
      reveal: `R = √(${p}² + ${q}²) = ${r} m`,
      target: r,
      unit: 'm',
      min: 0,
      max: 20,
      stepSize: 0.1,
      tol: 0.1,
    })
  }
  if (level === 'medium') {
    const a = int(rnd, 1, 9)
    const b = int(rnd, 1, 9)
    const R = round(Math.sqrt(a * a + b * b), 2)
    return sliderOf({
      prompt: `Two perpendicular forces of ${a} N and ${b} N act on a point. Find the magnitude of the resultant force.`,
      reveal: `R = √(${a}² + ${b}²) = √${a * a + b * b} ≈ ${num(R)} N`,
      target: R,
      unit: 'N',
      min: 0,
      max: 20,
      stepSize: 0.1,
      tol: 0.1,
    })
  }
  const a = int(rnd, 1, 8)
  const b = int(rnd, 1, 8)
  const [deg, cos] = pick(rnd, [[60, 0.5], [90, 0], [120, -0.5]] as [number, number][])
  const R = round(Math.sqrt(a * a + b * b + 2 * a * b * cos), 2)
  return sliderOf({
    prompt: `Two forces of ${a} N and ${b} N act at an angle of ${deg}° to each other. Find the magnitude of the resultant (R² = a² + b² + 2ab·cos θ).`,
    reveal: `R² = ${a}² + ${b}² + 2×${a}×${b}×cos ${deg}° = ${num(R * R)}, so R ≈ ${num(R)} N`,
    target: R,
    unit: 'N',
    min: 0,
    max: 20,
    stepSize: 0.1,
    tol: 0.15,
  })
}

/* physics: heat */
const sliderHeat: Maker = (level, rnd) => {
  if (level === 'easy') {
    const m = int(rnd, 1, 5)
    const dT = pick(rnd, [10, 20, 30, 40])
    const Q = round(m * 4.2 * dT)
    return sliderOf({
      prompt: `${m} kg of water is heated by ${dT} °C. Find the heat energy needed in kJ (c = 4.2 kJ/kg·°C).`,
      reveal: `Q = m·c·ΔT = ${m} × 4.2 × ${dT} = ${num(Q)} kJ`,
      target: Q,
      unit: 'kJ',
      min: 0,
      max: 1000,
      stepSize: 1,
      tol: 1,
    })
  }
  if (level === 'medium') {
    const m = int(rnd, 1, 5)
    const dT = int(rnd, 5, 40)
    const Q = round(4.2 * m * dT, 2)
    return sliderOf({
      prompt: `${m} kg of water absorbs ${num(Q)} kJ of heat. Find its temperature rise in °C (c = 4.2 kJ/kg·°C).`,
      reveal: `ΔT = Q / (m·c) = ${num(Q)} / (${m} × 4.2) = ${dT} °C`,
      target: dT,
      unit: '°C',
      min: 0,
      max: 100,
      stepSize: 0.5,
      tol: 0.5,
    })
  }
  const m1 = int(rnd, 1, 4)
  const m2 = int(rnd, 1, 4)
  const [T1, T2] = pick(rnd, [[80, 20], [90, 10], [60, 30]] as [number, number][])
  const T = round((m1 * T1 + m2 * T2) / (m1 + m2), 1)
  return sliderOf({
    prompt: `${m1} kg of water at ${T1} °C is mixed with ${m2} kg of water at ${T2} °C. Find the final temperature (no heat is lost).`,
    reveal: `T = (m₁T₁ + m₂T₂) / (m₁ + m₂) = (${m1}×${T1} + ${m2}×${T2}) / ${m1 + m2} = ${num(T)} °C`,
    target: T,
    unit: '°C',
    min: 0,
    max: 100,
    stepSize: 0.5,
    tol: 0.5,
  })
}

/* physics: electricity */
const sliderOhm: Maker = (level, rnd) => {
  if (level === 'easy') {
    const I = int(rnd, 1, 5)
    const R = int(rnd, 2, 8)
    return sliderOf({
      prompt: `A ${R} Ω resistor carries a current of ${I} A. Find the potential difference across it (V = IR).`,
      reveal: `V = I·R = ${I} × ${R} = ${I * R} V`,
      target: I * R,
      unit: 'V',
      min: 0,
      max: 60,
      stepSize: 1,
      tol: 0.5,
    })
  }
  if (level === 'medium') {
    const I = int(rnd, 1, 5)
    const R = int(rnd, 2, 6)
    return sliderOf({
      prompt: `A ${R} Ω resistor has ${I * R} V across it. Find the current through it (I = V / R).`,
      reveal: `I = V / R = ${I * R} / ${R} = ${I} A`,
      target: I,
      unit: 'A',
      min: 0,
      max: 10,
      stepSize: 0.1,
      tol: 0.1,
    })
  }
  const R1 = int(rnd, 2, 12)
  const R2 = int(rnd, 2, 12)
  const Rp = round((R1 * R2) / (R1 + R2), 2)
  return sliderOf({
    prompt: `Resistors of ${R1} Ω and ${R2} Ω are connected in parallel. Find the equivalent resistance (1/R = 1/R₁ + 1/R₂).`,
    reveal: `R = R₁R₂ / (R₁ + R₂) = ${R1 * R2} / ${R1 + R2} = ${num(Rp)} Ω`,
    target: Rp,
    unit: 'Ω',
    min: 0,
    max: 12,
    stepSize: 0.05,
    tol: 0.1,
  })
}

/* physics: nuclear decay (graph) */
const plotNuclear: Maker = (level) => {
  const N0 = 4
  const T = level === 'hard' ? 2 : 3
  const fn = (t: number) => N0 * Math.pow(0.5, t / T)
  const xs = [0, T, 2 * T]
  return {
    kind: 'plot',
    label: `N = 4 × (½)^(t / ${T})`,
    fn,
    xs,
    step: 0.5,
    tol: 0.25,
    prompt: `A radioactive sample starts with 4 counts/s and has a half-life of ${T} years. Plot the count rate (y) against time (x, years) at t = ${xs.join(', ')} years.`,
    reveal: `Each half-life halves the count rate: ${table(xs, fn)}`,
  }
}

/* math: matrices */
const sliderMatrix: Maker = (level, rnd) => {
  const r = () => (level === 'easy' ? int(rnd, 0, 5) : int(rnd, -4, 6))
  const [a, b, c, d, e, f, g, h] = [r(), r(), r(), r(), r(), r(), r(), r()]
  const A = m2(a, b, c, d)
  const B = m2(e, f, g, h)
  if (level === 'easy') {
    const target = a + e
    return sliderOf({
      prompt: `A = ${A} and B = ${B}. Find the entry in row 1, column 1 of A + B.`,
      reveal: `(A + B)₁₁ = ${a} + ${e} = ${target}`,
      target,
      unit: '',
      min: 0,
      max: 20,
      stepSize: 1,
      tol: 0.5,
    })
  }
  if (level === 'medium') {
    const target = c + g
    return sliderOf({
      prompt: `A = ${A} and B = ${B}. Find the entry in row 2, column 1 of A + B.`,
      reveal: `(A + B)₂₁ = ${c} + ${g} = ${target}`,
      target,
      unit: '',
      min: -10,
      max: 20,
      stepSize: 1,
      tol: 0.5,
    })
  }
  const target = a * f + b * h
  return sliderOf({
    prompt: `A = ${A} and B = ${B}. Find the entry in row 1, column 2 of the product AB.`,
    reveal: `(AB)₁₂ = a·f + b·h = ${a}×${f} + ${b}×${h} = ${target}`,
    target,
    unit: '',
    min: -170,
    max: 170,
    stepSize: 1,
    tol: 0.5,
  })
}

/* math: determinants */
const sliderDeterminant: Maker = (level, rnd) => {
  if (level !== 'hard') {
    const lo = level === 'easy' ? 1 : -5
    const hi = level === 'easy' ? 6 : 5
    const a = int(rnd, lo, hi)
    const b = int(rnd, lo, hi)
    const c = int(rnd, lo, hi)
    const d = int(rnd, lo, hi)
    const target = a * d - b * c
    return sliderOf({
      prompt: `Find the determinant of the matrix ${m2(a, b, c, d)}.`,
      reveal: `det = ad − bc = ${a}×${d} − ${b}×${c} = ${target}`,
      target,
      unit: '',
      min: -60,
      max: 60,
      stepSize: 1,
      tol: 0.5,
    })
  }
  const rows = [0, 1, 2].map(() => [0, 1, 2].map(() => int(rnd, -3, 3)))
  const target = det3(rows)
  return sliderOf({
    prompt: `Find the determinant of the 3 × 3 matrix [[${rows[0].join(', ')}], [${rows[1].join(', ')}], [${rows[2].join(', ')}]] by expansion along the first row.`,
    reveal: `det = a(ei − fh) − b(di − fg) + c(dh − eg) = ${target}`,
    target,
    unit: '',
    min: -170,
    max: 170,
    stepSize: 1,
    tol: 0.5,
  })
}

/* math: vectors (2D) */
const sliderVectors: Maker = (level, rnd) => {
  const r = () => (level === 'easy' ? int(rnd, 0, 5) : int(rnd, -5, 5))
  const [a, b, c, d] = [r(), r(), r(), r()]
  if (level !== 'hard') {
    const target = a * c + b * d
    return sliderOf({
      prompt: `u = (${a}, ${b}) and v = (${c}, ${d}). Find the dot product u·v = u₁v₁ + u₂v₂.`,
      reveal: `u·v = ${a}×${c} + ${b}×${d} = ${target}`,
      target,
      unit: '',
      min: -60,
      max: 60,
      stepSize: 1,
      tol: 0.5,
    })
  }
  const target = round(Math.sqrt((a + c) ** 2 + (b + d) ** 2), 2)
  return sliderOf({
    prompt: `u = (${a}, ${b}) and v = (${c}, ${d}). Find the length of the vector u + v.`,
    reveal: `u + v = (${a + c}, ${b + d}), length = √(${(a + c) ** 2} + ${(b + d) ** 2}) ≈ ${num(target)}`,
    target,
    unit: '',
    min: 0,
    max: 20,
    stepSize: 0.1,
    tol: 0.1,
  })
}

/* math: statistics */
const sliderStatistics: Maker = (level, rnd) => {
  const n = level === 'easy' ? 5 : level === 'medium' ? 6 : 7
  const data = Array.from({ length: n }, () => int(rnd, 1, 20))
  const sorted = [...data].sort((x, y) => x - y)
  const listed = data.join(', ')
  if (level === 'easy') {
    const mean = round(data.reduce((s, v) => s + v, 0) / n, 2)
    return sliderOf({
      prompt: `Data: ${listed}. Find the mean (use the slider).`,
      reveal: `Mean = sum / n = ${data.reduce((s, v) => s + v, 0)} / ${n} = ${num(mean)}`,
      target: mean,
      unit: '',
      min: 0,
      max: 25,
      stepSize: 0.1,
      tol: 0.05,
    })
  }
  if (level === 'medium') {
    const mid = Math.floor(n / 2)
    const median = n % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2
    return sliderOf({
      prompt: `Data: ${listed}. Find the median.`,
      reveal: `Sorted: ${sorted.join(', ')}. Median = ${num(median)}`,
      target: median,
      unit: '',
      min: 0,
      max: 25,
      stepSize: 0.5,
      tol: 0.25,
    })
  }
  const mean = data.reduce((s, v) => s + v, 0) / n
  const sd = round(Math.sqrt(data.reduce((s, v) => s + (v - mean) ** 2, 0) / n), 2)
  return sliderOf({
    prompt: `Data: ${listed}. Find the population standard deviation (σ = √(Σ(x − mean)² / n)).`,
    reveal: `Mean = ${num(round(mean, 2))}, σ ≈ ${num(sd)}`,
    target: sd,
    unit: '',
    min: 0,
    max: 15,
    stepSize: 0.1,
    tol: 0.1,
  })
}

/* math: probability */
const sliderProbability: Maker = (level, rnd) => {
  if (level === 'easy') {
    const [label, p] = pick(rnd, [
      ['an even number on a fair six-sided die', 1 / 2],
      ['a number greater than 4 on a fair six-sided die', 1 / 3],
      ['a head on a fair coin', 1 / 2],
    ] as [string, number][])
    return sliderOf({
      prompt: `Find the probability of ${label}. Set the slider between 0 and 1.`,
      reveal: `P = favourable outcomes / total outcomes = ${num(round(p, 3))}`,
      target: round(p, 3),
      unit: '',
      min: 0,
      max: 1,
      stepSize: 0.01,
      tol: 0.01,
    })
  }
  if (level === 'medium') {
    const [label, p] = pick(rnd, [
      ['a total of 7 when two fair dice are rolled', 6 / 36],
      ['a total of 10 or more when two fair dice are rolled', 6 / 36],
      ['both dice even when two fair dice are rolled', 9 / 36],
    ] as [string, number][])
    return sliderOf({
      prompt: `Find the probability of ${label}. Set the slider between 0 and 1.`,
      reveal: `P = favourable / 36 = ${num(round(p, 3))}`,
      target: round(p, 3),
      unit: '',
      min: 0,
      max: 1,
      stepSize: 0.01,
      tol: 0.01,
    })
  }
  const red = int(rnd, 2, 6)
  const blue = int(rnd, 2, 6)
  const n = red + blue
  const target = round((red / n) * ((red - 1) / (n - 1)), 4)
  return sliderOf({
    prompt: `A bag has ${red} red and ${blue} blue balls. Two balls are drawn without replacement. Find the probability that both are red.`,
    reveal: `P = (${red}/${n}) × (${red - 1}/${n - 1}) = ${num(target)}`,
    target,
    unit: '',
    min: 0,
    max: 1,
    stepSize: 0.01,
    tol: 0.01,
  })
}

/* math: transformations (graphs) */
const plotTransform: Maker = (level, rnd) => {
  const h = pick(rnd, [0, 1, -1])
  const k = int(rnd, -2, 2)
  const hs = `(x ${h < 0 ? '+' : '−'} ${Math.abs(h)})`
  const xs = [h - 2, h - 1, h, h + 1, h + 2]
  if (level === 'easy') {
    const fn = (x: number) => (x - h) ** 2 + k
    return {
      kind: 'plot',
      label: `y = ${hs}² ${signed(k)}`,
      fn,
      xs,
      step: 1,
      tol: 0.5,
      prompt: `Plot the parabola y = ${hs}² ${signed(k)} at x = ${xs.join(', ')}. Its vertex is at x = ${h}.`,
      reveal: `Correct points: ${table(xs, fn)}`,
    }
  }
  if (level === 'medium') {
    const fn = (x: number) => Math.abs(x - h) + k
    return {
      kind: 'plot',
      label: `y = |${hs}| ${signed(k)}`,
      fn,
      xs,
      step: 1,
      tol: 0.5,
      prompt: `Plot y = |${hs}| ${signed(k)} at x = ${xs.join(', ')}.`,
      reveal: `Correct points: ${table(xs, fn)}`,
    }
  }
  const fn = (x: number) => -((x - h) ** 2) + k
  return {
    kind: 'plot',
    label: `y = −${hs}² ${signed(k)}`,
    fn,
    xs,
    step: 0.5,
    tol: 0.25,
    prompt: `Reflect the parabola in the x-axis: plot y = −${hs}² ${signed(k)} at x = ${xs.join(', ')}.`,
    reveal: `Correct points: ${table(xs, fn)}`,
  }
}

/* biology: population */
const plotPopulation: Maker = (level) => {
  if (level !== 'hard') {
    const T = level === 'easy' ? 2 : 1
    const xs = level === 'easy' ? [0, 2, 4] : [0, 1, 2]
    const fn = (t: number) => Math.pow(2, t / T)
    return {
      kind: 'plot',
      label: `N = 2^(t / ${T})`,
      fn,
      xs,
      step: 0.5,
      tol: 0.25,
      prompt: `A population starts at 1 and doubles every ${T} ${T === 1 ? 'generation' : 'generations'}. Plot the population (y) against generations (x) at x = ${xs.join(', ')}.`,
      reveal: `N = 2^(t / ${T}): ${table(xs, fn)}`,
    }
  }
  return {
    kind: 'plot',
    label: 'N = 2^(t / 1)',
    fn: (t: number) => Math.pow(2, t),
    xs: [0, 1, 2],
    step: 0.5,
    tol: 0.25,
    prompt: 'A bacterial colony doubles every generation and starts at 1. Plot the population (y) against generations (x) at x = 0, 1, 2.',
    reveal: `N = 2^t: ${table([0, 1, 2], (t) => Math.pow(2, t))}`,
  }
}

const sliderPopulationDoubling: Maker = (level, rnd) => {
  const N0 = pick(rnd, [25, 50])
  const n = level === 'easy' ? 1 : level === 'medium' ? 2 : 3
  const target = N0 * 2 ** n
  return sliderOf({
    prompt: `A population of ${N0} doubles every generation. What is the population after ${n} generation${n > 1 ? 's' : ''}?`,
    reveal: `N = N₀ × 2ⁿ = ${N0} × 2^${n} = ${target}`,
    target,
    unit: 'individuals',
    min: 0,
    max: 500,
    stepSize: 5,
    tol: 5,
  })
}

/* biology: human body */
const sliderCardiac: Maker = (level, rnd) => {
  if (level === 'easy') {
    const HR = int(rnd, 60, 80)
    const SV = 70
    const out = round((HR * SV) / 1000, 2)
    return sliderOf({
      prompt: `The heart beats ${HR} times per minute and pumps ${SV} mL of blood per beat. Find the cardiac output in L/min (output = heart rate × stroke volume).`,
      reveal: `Output = ${HR} × ${SV} mL = ${num(out)} L/min`,
      target: out,
      unit: 'L/min',
      min: 0,
      max: 10,
      stepSize: 0.1,
      tol: 0.1,
    })
  }
  if (level === 'medium') {
    const HR = int(rnd, 60, 80)
    const SV = int(rnd, 50, 90)
    const out = round((HR * SV) / 1000, 2)
    const target = round((out * 1000) / HR, 1)
    return sliderOf({
      prompt: `Cardiac output is ${num(out)} L/min at ${HR} beats per minute. Find the stroke volume in mL per beat.`,
      reveal: `Stroke volume = output / heart rate = ${num(out)} × 1000 / ${HR} ≈ ${num(target)} mL`,
      target,
      unit: 'mL',
      min: 0,
      max: 150,
      stepSize: 1,
      tol: 1,
    })
  }
  const sbp = int(rnd, 110, 140)
  const dbp = int(rnd, 70, 90)
  const map = round(dbp + (sbp - dbp) / 3, 1)
  return sliderOf({
    prompt: `Blood pressure is ${sbp}/${dbp} mmHg. Find the mean arterial pressure (MAP = DBP + (SBP − DBP) / 3).`,
    reveal: `MAP = ${dbp} + (${sbp} − ${dbp}) / 3 = ${num(map)} mmHg`,
    target: map,
    unit: 'mmHg',
    min: 0,
    max: 200,
    stepSize: 0.5,
    tol: 0.5,
  })
}

/* chemistry: atomic structure */
const sliderAtomic: Maker = (level, rnd) => {
  if (level === 'easy') {
    const A = int(rnd, 12, 40)
    const Z = int(rnd, 6, Math.min(20, A - 2))
    return sliderOf({
      prompt: `An atom has mass number ${A} and atomic number ${Z}. How many neutrons does it have?`,
      reveal: `Neutrons = mass number − atomic number = ${A} − ${Z} = ${A - Z}`,
      target: A - Z,
      unit: 'neutrons',
      min: 0,
      max: 60,
      stepSize: 1,
      tol: 0.5,
    })
  }
  if (level === 'medium') {
    const Z = int(rnd, 8, 20)
    const q = pick(rnd, [2, 1, -1, -2])
    const e = Z - q
    return sliderOf({
      prompt: `An element with atomic number ${Z} forms an ion with charge ${q > 0 ? '+' : ''}${q}. How many electrons does the ion have?`,
      reveal: `Electrons = Z − charge = ${Z} − (${q}) = ${e}`,
      target: e,
      unit: 'electrons',
      min: 0,
      max: 30,
      stepSize: 1,
      tol: 0.5,
    })
  }
  const m1 = pick(rnd, [35, 37])
  const m2 = m1 + 2
  const f1 = pick(rnd, [0.75, 0.25])
  const avg = round(m1 * f1 + m2 * (1 - f1), 2)
  return sliderOf({
    prompt: `Chlorine-type isotopes: ${m1} u with abundance ${f1 * 100}% and ${m2} u with abundance ${(1 - f1) * 100}%. Find the average atomic mass.`,
    reveal: `Average = ${m1}×${f1} + ${m2}×${num(1 - f1)} = ${num(avg)} u`,
    target: avg,
    unit: 'u',
    min: 30,
    max: 40,
    stepSize: 0.1,
    tol: 0.1,
  })
}

/* chemistry: bonding */
const sliderBonding: Maker = (level, rnd) => {
  if (level !== 'hard') {
    if (level === 'easy') {
      const V = pick(rnd, [4, 5, 6, 7])
      const b = pick(rnd, [V % 2 === 0 ? [0, 2, 4] : [1, 3, 5]][0].filter((x) => x <= V))
      const target = (V - b) / 2
      return sliderOf({
        prompt: `A central atom has ${V} valence electrons and forms ${b} single bonds. How many lone pairs does it have? (lone pairs = (valence − bonds) / 2)`,
        reveal: `Lone pairs = (${V} − ${b}) / 2 = ${target}`,
        target,
        unit: 'lone pairs',
        min: 0,
        max: 5,
        stepSize: 1,
        tol: 0.5,
      })
    }
    const bonding = int(rnd, 2, 8)
    const antibonding = int(rnd, 0, bonding - 1)
    const target = (bonding - antibonding) / 2
    return sliderOf({
      prompt: `A diatomic species has ${bonding} bonding and ${antibonding} antibonding electrons. Find its bond order (BO = (bonding − antibonding) / 2).`,
      reveal: `BO = (${bonding} − ${antibonding}) / 2 = ${target}`,
      target,
      unit: '',
      min: 0,
      max: 5,
      stepSize: 0.5,
      tol: 0.25,
    })
  }
  const V = pick(rnd, [4, 5, 6])
  const bonds = pick(rnd, [2, 3, 4].filter((b) => b <= V))
  const target = Math.max(0, (V - bonds) / 2)
  return sliderOf({
    prompt: `A central atom with ${V} valence electrons forms ${bonds} bonds, and the molecule has no formal charge. Find the number of lone pairs on the central atom.`,
    reveal: `Lone pairs = (${V} − ${bonds}) / 2 = ${num(target)}`,
    target,
    unit: 'lone pairs',
    min: 0,
    max: 5,
    stepSize: 0.5,
    tol: 0.25,
  })
}

/* chemistry: organic compounds */
const sliderHydrogens: Maker = (level, rnd) => {
  const n = int(rnd, 3, 10)
  if (level === 'easy') {
    const target = 2 * n + 2
    return sliderOf({
      prompt: `How many hydrogen atoms are in one molecule of an alkane with ${n} carbon atoms (CₙH₂ₙ₊₂)?`,
      reveal: `H = 2n + 2 = 2×${n} + 2 = ${target}`,
      target,
      unit: 'H atoms',
      min: 0,
      max: 30,
      stepSize: 1,
      tol: 0.5,
    })
  }
  if (level === 'medium') {
    const target = 2 * n
    return sliderOf({
      prompt: `How many hydrogen atoms are in one molecule of an alkene with ${n} carbon atoms (CₙH₂ₙ)?`,
      reveal: `H = 2n = 2×${n} = ${target}`,
      target,
      unit: 'H atoms',
      min: 0,
      max: 30,
      stepSize: 1,
      tol: 0.5,
    })
  }
  const target = 2 * n - 2
  return sliderOf({
    prompt: `How many hydrogen atoms are in one molecule of an alkyne with ${n} carbon atoms (CₙH₂ₙ₋₂)?`,
    reveal: `H = 2n − 2 = 2×${n} − 2 = ${target}`,
    target,
    unit: 'H atoms',
    min: 0,
    max: 30,
    stepSize: 1,
    tol: 0.5,
  })
}

/* chemistry: equilibrium */
const sliderKc: Maker = (level, rnd) => {
  if (level === 'easy') {
    const a = 2
    const b = int(rnd, 1, 8)
    const Kc = round(b / a, 2)
    return sliderOf({
      prompt: `For A ⇌ B at equilibrium, [A] = ${a} mol/L and [B] = ${b} mol/L. Find Kc = [B] / [A].`,
      reveal: `Kc = ${b} / ${a} = ${num(Kc)}`,
      target: Kc,
      unit: '',
      min: 0,
      max: 10,
      stepSize: 0.1,
      tol: 0.1,
    })
  }
  if (level === 'medium') {
    const A = int(rnd, 1, 4)
    const B = int(rnd, 1, 8)
    const Kc = round(B / (A * A), 2)
    return sliderOf({
      prompt: `For 2A ⇌ B at equilibrium, [A] = ${A} mol/L and [B] = ${B} mol/L. Find Kc = [B] / [A]².`,
      reveal: `Kc = ${B} / ${A}² = ${num(Kc)}`,
      target: Kc,
      unit: '',
      min: 0,
      max: 10,
      stepSize: 0.05,
      tol: 0.05,
    })
  }
  const B = int(rnd, 2, 6)
  const Kc = pick(rnd, [1, 2, 4])
  const A = round((B * B) / Kc, 2)
  return sliderOf({
    prompt: `For A ⇌ 2B, Kc = ${Kc} and [B] = ${B} mol/L at equilibrium. Find [A] (Kc = [B]² / [A]).`,
    reveal: `[A] = [B]² / Kc = ${B}² / ${Kc} = ${num(A)} mol/L`,
    target: A,
    unit: 'mol/L',
    min: 0,
    max: 40,
    stepSize: 0.1,
    tol: 0.1,
  })
}

/* -------------------------------- topics -------------------------------- */

const MAKERS: Record<TopicId, Maker[]> = {
  'physics-motion': [dragMotion, sliderAcceleration],
  'physics-dynamics': [sliderNewton],
  'physics-vectors': [dragVectors, sliderResultant],
  'physics-heat': [sliderHeat],
  'physics-electricity': [sliderOhm],
  'physics-nuclear': [plotNuclear, sliderHalfLives],
  'math-functions': [plotLinear, plotQuadratic],
  'math-rational': [plotReciprocal, plotHole],
  'math-matrices': [sliderMatrix],
  'math-determinants': [sliderDeterminant],
  'math-transformations': [plotTransform],
  'math-statistics': [sliderStatistics],
  'math-probability': [sliderProbability],
  'math-vectors': [sliderVectors],
  'chem-kinetics': [plotHalfLife, sliderHalfLives],
  'chem-gases': [plotBoyle, sliderBoyle],
  'chem-atomic': [sliderAtomic],
  'chem-bonding': [sliderBonding],
  'chem-organic': [sliderHydrogens],
  'chem-equilibrium': [sliderKc],
  'bio-enzymes': [plotMichaelis, sliderMichaelis],
  'bio-genetics': [sliderPunnett],
  'bio-population': [plotPopulation, sliderPopulationDoubling],
  'bio-human': [sliderCardiac],
}

/** Older template set, kept for reference. The app uses buildTasks below. */
export function buildLegacyTasks(topic: TopicId, level: Level, seed: number, count: number): Task[] {
  const rnd = mulberry32(seed)
  const makers = MAKERS[topic]
  return Array.from({ length: count }, (_, i) => makers[i % makers.length](level, rnd))
}

/**
 * Build a set of distinct interactive questions for one topic at one level,
 * taken from the question bank. Repeated questions are skipped.
 */
export function buildTasks(topic: TopicId, level: Level, seed: number, count: number): Task[] {
  const rnd = mulberry32(seed)
  const out: Task[] = []
  const seen = new Set<string>()
  for (let guard = 0; out.length < count && guard < count * 200; guard++) {
    const task = BANK[topic](level, rnd)
    const key = task.kind + '|' + task.prompt
    if (seen.has(key)) continue
    seen.add(key)
    out.push(task)
  }
  return out
}
