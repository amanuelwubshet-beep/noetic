/**
 * Question bank for interactive practice. Every generator draws from wide number
 * ranges and several phrasings, so one topic at one level gives well over 50
 * different questions. Each task is checked by a widget (drag, graph or slider).
 */
import type { Level } from '@shared/levels'
import type { Task, TopicId } from './interactiveTasks'

type Rnd = () => number

const int = (r: Rnd, lo: number, hi: number) => lo + Math.floor(r() * (hi - lo + 1))
const pick = <T,>(r: Rnd, arr: T[]): T => arr[Math.floor(r() * arr.length)]
const r2 = (v: number) => Math.round(v * 100) / 100
const r3 = (v: number) => Math.round(v * 1000) / 1000
const num = (v: number) => String(r3(v))
const sgn = (c: number) => (c < 0 ? `− ${Math.abs(c)}` : `+ ${c}`)

/** k distinct values from a pool, sorted. */
function subset(r: Rnd, pool: number[], k: number): number[] {
  const copy = [...pool]
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1))
    ;[copy[i], copy[j]] = [copy[j], copy[i]]
  }
  return copy.slice(0, k).sort((a, b) => a - b)
}

function table(xs: number[], fn: (x: number) => number) {
  return xs.map((x) => `(${num(x)}, ${num(fn(x))})`).join('  ')
}

/** A plot task is only valid when every point lies on the graph and on the snap grid. */
function validPlot(xs: number[], fn: (x: number) => number, step: number, tol: number) {
  return xs.every((x) => {
    const y = fn(x)
    return Number.isFinite(y) && Math.abs(y) <= 6 && Math.abs(Math.round(y / step) * step - y) <= tol
  })
}

function plot(o: { label: string; fn: (x: number) => number; xs: number[]; step: number; prompt: string }): Task | null {
  const tol = o.step / 2
  if (!validPlot(o.xs, o.fn, o.step, tol)) return null
  return {
    kind: 'plot',
    label: o.label,
    fn: o.fn,
    xs: o.xs,
    step: o.step,
    tol,
    prompt: o.prompt,
    reveal: `Correct points: ${table(o.xs, o.fn)}`,
  }
}

function slider(o: {
  prompt: string
  reveal: string
  target: number
  unit: string
  min: number
  max: number
  stepSize: number
  tol?: number
  motion?: { u: number; t: number }
}): Task | null {
  const tol = o.tol ?? Math.max(o.stepSize / 2, Math.abs(o.target) * 0.01)
  if (o.target < o.min || o.target > o.max) return null
  const snapped = Math.round((o.target - o.min) / o.stepSize) * o.stepSize + o.min
  if (Math.abs(snapped - o.target) > tol) return null
  return { kind: 'slider', ...o, tol }
}

function drag(o: { prompt: string; reveal: string; x0: number; target: number; tol: number }): Task | null {
  if (o.target < -10 || o.target > 20) return null
  return { kind: 'drag', ...o }
}

/** Retry until a valid task comes out. */
function retry(make: () => Task | null): Task {
  for (let i = 0; i < 500; i++) {
    const t = make()
    if (t) return t
  }
  // Last resort: a simple, always-valid slider.
  return { kind: 'slider', prompt: 'Set the value to 2.', unit: '', min: 0, max: 5, stepSize: 1, tol: 0.5, target: 2, reveal: 'Answer: 2' }
}

/* ------------------------------------------------------------------------- */
/*                                 Physics                                    */
/* ------------------------------------------------------------------------- */

const CAR = ['A car', 'A trolley', 'A cart', 'A bus', 'A runner', 'A cyclist']

function motion(level: Level, r: Rnd): Task {
  return retry(() => {
    const who = pick(r, CAR)
    if (r() < 0.5) {
      // Position after constant velocity or constant acceleration.
      if (level === 'easy') {
        const x0 = int(r, 0, 4)
        const v = int(r, 1, 4)
        const t = int(r, 1, 4)
        const target = x0 + v * t
        return drag({
          prompt: pick(r, [
            `${who} is at x = ${x0} m and moves at a steady ${v} m/s for ${t} s. Drag it to where it ends.`,
            `${who} starts at ${x0} m and travels at ${v} m/s for ${t} s. Drag it to its final position.`,
          ]),
          reveal: `x = x₀ + v·t = ${x0} + ${v}×${t} = ${target} m`,
          x0,
          target,
          tol: 0.5,
        })
      }
      if (level === 'medium') {
        const x0 = int(r, -3, 3) * 0.5
        const v = int(r, 1, 5) * 0.5
        const t = int(r, 1, 5)
        const target = r2(x0 + v * t)
        return drag({
          prompt: `${who} is at x = ${num(x0)} m and moves at ${num(v)} m/s for ${t} s. Drag it to its final position.`,
          reveal: `x = x₀ + v·t = ${num(x0)} + ${num(v)}×${t} = ${num(target)} m`,
          x0,
          target,
          tol: 0.25,
        })
      }
      const x0 = pick(r, [-2, -1, -0.5, 0.5, 1, 2])
      const u = int(r, 0, 4) * 0.5
      const a = pick(r, [-1, -0.5, 0.5, 1])
      const t = int(r, 2, 4)
      const target = r2(x0 + u * t + 0.5 * a * t * t)
      return drag({
        prompt: `${who} starts at x = ${num(x0)} m with speed ${num(u)} m/s and accelerates at ${a} m/s² for ${t} s. Drag it to its final position.`,
        reveal: `x = x₀ + u·t + ½·a·t² = ${num(x0)} + ${num(u)}×${t} + ½×(${a})×${t}² = ${num(target)} m`,
        x0,
        target,
        tol: 0.2,
      })
    }
    // Acceleration from distance: s = u·t + ½·a·t²
    if (level === 'easy') {
      const t = int(r, 1, 4)
      const a = int(r, 0, 6) * 0.5
      const u = int(r, 0, 3)
      const s = r2(u * t + 0.5 * a * t * t)
      return slider({
        prompt: `${who} starts at ${u} m/s and covers ${num(s)} m in ${t} s while speeding up steadily. Find its acceleration.`,
        reveal: `a = 2(s − u·t) / t² = 2(${num(s)} − ${u}×${t}) / ${t}² = ${num(a)} m/s²`,
        target: a,
        unit: 'm/s²',
        min: -2,
        max: 6,
        stepSize: 0.1,
        tol: 0.15,
        motion: { u, t },
      })
    }
    if (level === 'medium') {
      const t = int(r, 2, 6)
      const a = int(r, -10, 30) * 0.1
      const u = int(r, 0, 5)
      const s = r2(u * t + 0.5 * a * t * t)
      return slider({
        prompt: `${who} moves at ${u} m/s and covers ${num(s)} m in ${t} s, accelerating steadily. Find the acceleration.`,
        reveal: `a = 2(s − u·t) / t² = ${num(a)} m/s²`,
        target: r2(a),
        unit: 'm/s²',
        min: -3,
        max: 3,
        stepSize: 0.1,
        tol: 0.15,
        motion: { u, t },
      })
    }
    const u = pick(r, [0, 2, 3, 4, 6])
    const t = int(r, 2, 4)
    const a = pick(r, [-3, -2, -1, 1, 2, 3, 4])
    const s = r2(u * t + 0.5 * a * t * t)
    return slider({
      prompt: `${who} moving at ${u} m/s covers ${num(s)} m in ${t} s while accelerating. Find its acceleration (negative if it slows down).`,
      reveal: `a = 2(s − u·t) / t² = 2(${num(s)} − ${u}×${t}) / ${t}² = ${num(a)} m/s²`,
      target: a,
      unit: 'm/s²',
      min: -5,
      max: 5,
      stepSize: 0.1,
      tol: 0.15,
      motion: { u, t },
    })
  })
}

function dynamics(level: Level, r: Rnd): Task {
  return retry(() => {
    if (level === 'easy') {
      const m = int(r, 1, 9)
      const a = int(r, 1, 8)
      const F = m * a
      return slider({
        prompt: pick(r, [
          `A ${m} kg trolley has a net force of ${F} N acting on it. Find its acceleration (a = F / m).`,
          `A net force of ${F} N acts on a ${m} kg block. Set its acceleration.`,
        ]),
        reveal: `a = F / m = ${F} / ${m} = ${a} m/s²`,
        target: a,
        unit: 'm/s²',
        min: 0,
        max: 10,
        stepSize: 0.5,
        tol: 0.25,
      })
    }
    if (level === 'medium') {
      const m = int(r, 1, 10)
      const a = int(r, 1, 16) * 0.5
      const F = r2(m * a)
      return slider({
        prompt: `A ${m} kg block is pushed with a net force of ${num(F)} N. Set its acceleration.`,
        reveal: `a = F / m = ${num(F)} / ${m} = ${num(a)} m/s²`,
        target: a,
        unit: 'm/s²',
        min: 0,
        max: 10,
        stepSize: 0.1,
        tol: 0.15,
      })
    }
    const m = int(r, 1, 10)
    const a = int(r, 1, 16) * 0.5
    const f = int(r, 1, 12)
    const F = r2(m * a + f)
    return slider({
      prompt: `A ${m} kg box is pulled with ${num(F)} N while friction opposes it with ${f} N. Find its acceleration (a = (F − f) / m).`,
      reveal: `a = (F − f) / m = (${num(F)} − ${f}) / ${m} = ${num(a)} m/s²`,
      target: a,
      unit: 'm/s²',
      min: 0,
      max: 10,
      stepSize: 0.1,
      tol: 0.15,
    })
  })
}

function vectors(level: Level, r: Rnd): Task {
  return retry(() => {
    if (r() < 0.5) {
      const k = level === 'hard' ? 3 : 2
      const parts = Array.from({ length: k }, () => int(r, 1, 6) * (r() < 0.5 ? -1 : 1))
      const target = parts.reduce((s, v) => s + v, 0)
      const text = parts.map((p, i) => (i === 0 ? `${Math.abs(p)} m ${p >= 0 ? 'east' : 'west'}` : `${Math.abs(p)} m ${p >= 0 ? 'east' : 'west'}`)).join(', then ')
      return drag({
        prompt: `A walker goes ${text}. Drag the walker to the final position (east is positive).`,
        reveal: `Displacement = ${parts.join(' + ')} = ${target} m`,
        x0: 0,
        target,
        tol: 0.5,
      })
    }
    if (level === 'easy') {
      const [p, q, rr] = pick(r, [[3, 4, 5], [5, 12, 13], [6, 8, 10], [9, 12, 15], [8, 15, 17]])
      return slider({
        prompt: `Two perpendicular displacements of ${p} m and ${q} m are added as vectors. Find the resultant length.`,
        reveal: `R = √(${p}² + ${q}²) = ${rr} m`,
        target: rr,
        unit: 'm',
        min: 0,
        max: 20,
        stepSize: 0.1,
        tol: 0.1,
      })
    }
    if (level === 'medium') {
      const a = int(r, 1, 12)
      const b = int(r, 1, 12)
      const R = r2(Math.sqrt(a * a + b * b))
      return slider({
        prompt: `Two perpendicular forces of ${a} N and ${b} N act on a point. Find the magnitude of the resultant.`,
        reveal: `R = √(${a}² + ${b}²) ≈ ${num(R)} N`,
        target: R,
        unit: 'N',
        min: 0,
        max: 20,
        stepSize: 0.1,
        tol: 0.1,
      })
    }
    const a = int(r, 1, 9)
    const b = int(r, 1, 9)
    const [deg, cos] = pick(r, [
      [30, Math.cos(Math.PI / 6)],
      [45, Math.SQRT1_2],
      [60, 0.5],
      [90, 0],
      [120, -0.5],
      [150, -Math.cos(Math.PI / 6)],
    ] as [number, number][])
    const R = r2(Math.sqrt(a * a + b * b + 2 * a * b * cos))
    return slider({
      prompt: `Two forces of ${a} N and ${b} N act at ${deg}° to each other. Find the magnitude of the resultant (R² = a² + b² + 2ab·cos θ).`,
      reveal: `R ≈ ${num(R)} N`,
      target: R,
      unit: 'N',
      min: 0,
      max: 20,
      stepSize: 0.1,
      tol: 0.15,
    })
  })
}

function heat(level: Level, r: Rnd): Task {
  return retry(() => {
    if (level === 'easy') {
      const m = int(r, 1, 10)
      const dT = int(r, 1, 16) * 5
      const Q = r2(m * 4.2 * dT)
      return slider({
        prompt: `${m} kg of water is heated by ${dT} °C. Find the heat energy needed in kJ (c = 4.2 kJ/kg·°C).`,
        reveal: `Q = m·c·ΔT = ${m} × 4.2 × ${dT} = ${num(Q)} kJ`,
        target: Q,
        unit: 'kJ',
        min: 0,
        max: 4000,
        stepSize: 1,
        tol: 1,
      })
    }
    if (level === 'medium') {
      const m = int(r, 1, 5)
      const dT = int(r, 1, 12) * 5
      const Q = r2(4.2 * m * dT)
      return slider({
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
    const m1 = int(r, 1, 6)
    const m2 = int(r, 1, 6)
    const T1 = int(r, 12, 19) * 5
    const T2 = int(r, 1, 8) * 5
    const T = r2((m1 * T1 + m2 * T2) / (m1 + m2))
    return slider({
      prompt: `${m1} kg of water at ${T1} °C is mixed with ${m2} kg of water at ${T2} °C. Find the final temperature (no heat is lost).`,
      reveal: `T = (m₁T₁ + m₂T₂) / (m₁ + m₂) = (${m1}×${T1} + ${m2}×${T2}) / ${m1 + m2} = ${num(T)} °C`,
      target: T,
      unit: '°C',
      min: 0,
      max: 100,
      stepSize: 0.1,
      tol: 0.5,
    })
  })
}

function electricity(level: Level, r: Rnd): Task {
  return retry(() => {
    if (level === 'easy') {
      const I = int(r, 1, 10)
      const R = int(r, 1, 12)
      return slider({
        prompt: pick(r, [
          `A ${R} Ω resistor carries a current of ${I} A. Find the potential difference across it (V = IR).`,
          `A current of ${I} A flows through a ${R} Ω resistor. Find the voltage across it.`,
        ]),
        reveal: `V = I·R = ${I} × ${R} = ${I * R} V`,
        target: I * R,
        unit: 'V',
        min: 0,
        max: 120,
        stepSize: 1,
        tol: 0.5,
      })
    }
    if (level === 'medium') {
      const I = int(r, 1, 9)
      const R = int(r, 1, 9)
      return slider({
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
    const R1 = int(r, 2, 20)
    const R2 = int(r, 2, 20)
    const Rp = r2((R1 * R2) / (R1 + R2))
    return slider({
      prompt: `Resistors of ${R1} Ω and ${R2} Ω are connected in parallel. Find the equivalent resistance (1/R = 1/R₁ + 1/R₂).`,
      reveal: `R = R₁R₂ / (R₁ + R₂) = ${R1 * R2} / ${R1 + R2} = ${num(Rp)} Ω`,
      target: Rp,
      unit: 'Ω',
      min: 0,
      max: 20,
      stepSize: 0.05,
      tol: 0.1,
    })
  })
}

function nuclear(_level: Level, r: Rnd): Task {
  return retry(() => {
    const k = r()
    if (k < 0.4) {
      const N0 = pick(r, [2, 3, 4, 5, 6])
      const T = pick(r, [1, 1.5, 2, 2.5, 3])
      const xs = [0, T, 2 * T, 3 * T]
      const fn = (t: number) => N0 * Math.pow(0.5, t / T)
      return plot({
        label: `N = ${N0} × (½)^(t / ${T})`,
        fn,
        xs,
        step: 0.25,
        prompt: `A radioactive sample starts with ${N0} counts/s and has a half-life of ${T} years. Plot the count rate (y) against time (x, years) at t = ${xs.join(', ')}.`,
      })
    }
    if (k < 0.7) {
      const n = int(r, 1, 8)
      const target = Math.pow(0.5, n)
      return slider({
        prompt: `A radioactive sample decays. What fraction of its nuclei remain after ${n} half-lives? Set the slider between 0 and 1.`,
        reveal: `Fraction left = (½)^${n} = ${num(target)}`,
        target,
        unit: 'of the start',
        min: 0,
        max: 1,
        stepSize: 0.0125,
        tol: 0.01,
      })
    }
    const T = int(r, 1, 10) * 0.5
    const n = int(r, 1, 6)
    return slider({
      prompt: `A sample has a half-life of ${num(T)} years. How long does it take to fall to 1/${2 ** n} of its starting amount?`,
      reveal: `Time = ${n} half-lives = ${n} × ${num(T)} = ${num(n * T)} years`,
      target: r2(n * T),
      unit: 'years',
      min: 0,
      max: 30,
      stepSize: 0.5,
      tol: 0.25,
    })
  })
}

/* ------------------------------------------------------------------------- */
/*                                   Maths                                    */
/* ------------------------------------------------------------------------- */

function functions(level: Level, r: Rnd): Task {
  return retry(() => {
    const kind = r()
    if (kind < 0.5) {
      const m = level === 'easy' ? pick(r, [1, 2, -1, -2]) : pick(r, [-2.5, -2, -1.5, -1, -0.5, 0.5, 1, 1.5, 2, 2.5])
      const c = level === 'hard' ? int(r, -4, 4) * 0.5 : int(r, -3, 3)
      const fn = (x: number) => m * x + c
      const xs = subset(r, [-3, -2, -1, 0, 1, 2, 3], 4)
      return plot({
        label: `y = ${num(m)}x ${sgn(c)}`,
        fn,
        xs,
        step: level === 'hard' ? 0.5 : 1,
        prompt: pick(r, [
          `Plot y = ${num(m)}x ${sgn(c)} at x = ${xs.join(', ')}.`,
          `Plot the line y = ${num(m)}x ${sgn(c)} at the x-values ${xs.join(', ')}.`,
        ]),
      })
    }
    if (kind < 0.8) {
      const a = pick(r, [-1, -0.5, 0.5, 1, 2])
      const b = int(r, -2, 2)
      const c = int(r, -3, 3)
      const fn = (x: number) => a * x * x + b * x + c
      const xs = subset(r, [-2, -1, 0, 1, 2], 4)
      return plot({
        label: `y = ${a}x² ${sgn(b)}x ${sgn(c)}`,
        fn,
        xs,
        step: 0.5,
        prompt: `Plot y = ${a}x² ${sgn(b)}x ${sgn(c)} at x = ${xs.join(', ')}. Points snap to half units.`,
      })
    }
    const h = int(r, -2, 2)
    const k = int(r, -2, 2)
    const fn = (x: number) => Math.abs(x - h) + k
    const xs = subset(r, [h - 2, h - 1, h, h + 1, h + 2], 4)
    return plot({
      label: `y = |x ${h < 0 ? '+' : '−'} ${Math.abs(h)}| ${sgn(k)}`,
      fn,
      xs,
      step: 1,
      prompt: `Plot y = |x ${h < 0 ? '+' : '−'} ${Math.abs(h)}| ${sgn(k)} at x = ${xs.join(', ')}.`,
    })
  })
}

function rational(_level: Level, r: Rnd): Task {
  return retry(() => {
    if (r() < 0.6) {
      const k = pick(r, [1, 2, 3, 4, 6])
      const h = int(r, -3, 3)
      const denom = `(x ${h < 0 ? '+' : '−'} ${Math.abs(h)})`
      const fn = (x: number) => k / (x - h)
      const pool = [-6, -5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 5, 6].filter((x) => x !== h)
      const xs = subset(r, pool, 4)
      return plot({
        label: `y = ${k}/${denom}`,
        fn,
        xs,
        step: 0.5,
        prompt: `Plot y = ${k}/${denom} at x = ${xs.join(', ')}. The graph has a vertical asymptote at x = ${h}, so do not plot there.`,
      })
    }
    const a = pick(r, [1, 2, 3])
    const fn = (x: number) => (x * x - a * a) / (x - a)
    const xs = subset(r, [-3, -2, -1, 0, 1, 2, 3].filter((x) => x !== a), 4)
    const denom = `(x ${a < 0 ? '+' : '−'} ${Math.abs(a)})`
    return plot({
      label: `y = (x² − ${a * a})/${denom}`,
      fn,
      xs,
      step: 0.5,
      prompt: `Plot y = (x² − ${a * a})/${denom} at x = ${xs.join(', ')}. The point x = ${a} is not defined, so leave it out.`,
    })
  })
}

function matrices(level: Level, r: Rnd): Task {
  return retry(() => {
    const lo = level === 'easy' ? 0 : -6
    const hi = level === 'easy' ? 6 : 8
    const v = () => int(r, lo, hi)
    const [a, b, c, d, e, f, g, h] = [v(), v(), v(), v(), v(), v(), v(), v()]
    const A = `[[${a}, ${b}], [${c}, ${d}]]`
    const B = `[[${e}, ${f}], [${g}, ${h}]]`
    if (level === 'easy') {
      const choice = pick(r, [
        { q: `row 1, column 1 of A + B`, t: a + e },
        { q: `row 2, column 2 of A + B`, t: d + h },
        { q: `row 1, column 2 of A − B`, t: b - f },
      ])
      return slider({
        prompt: `A = ${A} and B = ${B}. Find the entry in ${choice.q}.`,
        reveal: `Entry = ${choice.t}`,
        target: choice.t,
        unit: '',
        min: -15,
        max: 20,
        stepSize: 1,
        tol: 0.5,
      })
    }
    const target = level === 'medium' ? c + g : a * f + b * h
    return slider({
      prompt: level === 'medium'
        ? `A = ${A} and B = ${B}. Find the entry in row 2, column 1 of A + B.`
        : `A = ${A} and B = ${B}. Find the entry in row 1, column 2 of the product AB.`,
      reveal: level === 'medium' ? `(A + B)₂₁ = ${c} + ${g} = ${target}` : `(AB)₁₂ = a·f + b·h = ${a}×${f} + ${b}×${h} = ${target}`,
      target,
      unit: '',
      min: -120,
      max: 120,
      stepSize: 1,
      tol: 0.5,
    })
  })
}

function determinants(level: Level, r: Rnd): Task {
  return retry(() => {
    if (level !== 'hard') {
      const lo = level === 'easy' ? 1 : -6
      const hi = level === 'easy' ? 8 : 6
      const a = int(r, lo, hi), b = int(r, lo, hi), c = int(r, lo, hi), d = int(r, lo, hi)
      const target = a * d - b * c
      return slider({
        prompt: `Find the determinant of the matrix [[${a}, ${b}], [${c}, ${d}]].`,
        reveal: `det = ad − bc = ${a}×${d} − ${b}×${c} = ${target}`,
        target,
        unit: '',
        min: -80,
        max: 80,
        stepSize: 1,
        tol: 0.5,
      })
    }
    const rows = [0, 1, 2].map(() => [0, 1, 2].map(() => int(r, -4, 4)))
    const [p, q, s] = rows
    const target = p[0] * (q[1] * s[2] - q[2] * s[1]) - p[1] * (q[0] * s[2] - q[2] * s[0]) + p[2] * (q[0] * s[1] - q[1] * s[0])
    return slider({
      prompt: `Find the determinant of the 3 × 3 matrix [[${p.join(', ')}], [${q.join(', ')}], [${s.join(', ')}]] by expansion along the first row.`,
      reveal: `det = ${target}`,
      target,
      unit: '',
      min: -300,
      max: 300,
      stepSize: 1,
      tol: 0.5,
    })
  })
}

function transformations(level: Level, r: Rnd): Task {
  return retry(() => {
    const h = int(r, -3, 3)
    const k = int(r, -3, 3)
    const a = pick(r, [1, -1, 2, -2, 0.5, -0.5])
    const hs = `(x ${h < 0 ? '+' : '−'} ${Math.abs(h)})`
    const xs = subset(r, [h - 3, h - 2, h - 1, h, h + 1, h + 2, h + 3], 5)
    if (level === 'easy') {
      const fn = (x: number) => a * (x - h) ** 2 + k
      return plot({ label: `y = ${a}${hs}² ${sgn(k)}`, fn, xs, step: 0.5, prompt: `Plot y = ${a}${hs}² ${sgn(k)} at x = ${xs.join(', ')}. Its vertex is at x = ${h}.` })
    }
    if (level === 'medium') {
      const fn = (x: number) => a * Math.abs(x - h) + k
      return plot({ label: `y = ${a}|${hs}| ${sgn(k)}`, fn, xs, step: 0.5, prompt: `Plot y = ${a}|${hs}| ${sgn(k)} at x = ${xs.join(', ')}.` })
    }
    const fn = (x: number) => -a * (x - h) ** 2 + k
    return plot({ label: `y = −${a}${hs}² ${sgn(k)}`, fn, xs, step: 0.5, prompt: `Reflect the parabola in the x-axis: plot y = −${a}${hs}² ${sgn(k)} at x = ${xs.join(', ')}.` })
  })
}

function statistics(level: Level, r: Rnd): Task {
  return retry(() => {
    const n = level === 'easy' ? 5 : level === 'medium' ? 6 : 7
    const data = Array.from({ length: n }, () => int(r, 1, 30))
    const sorted = [...data].sort((x, y) => x - y)
    const listed = data.join(', ')
    if (level === 'easy') {
      const mean = r2(data.reduce((s, v) => s + v, 0) / n)
      return slider({
        prompt: `Data: ${listed}. Find the mean.`,
        reveal: `Mean = sum / n = ${data.reduce((s, v) => s + v, 0)} / ${n} = ${num(mean)}`,
        target: mean,
        unit: '',
        min: 0,
        max: 30,
        stepSize: 0.1,
        tol: 0.05,
      })
    }
    if (level === 'medium') {
      const mid = Math.floor(n / 2)
      const median = n % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2
      return slider({
        prompt: `Data: ${listed}. Find the median.`,
        reveal: `Sorted: ${sorted.join(', ')}. Median = ${num(median)}`,
        target: median,
        unit: '',
        min: 0,
        max: 30,
        stepSize: 0.5,
        tol: 0.25,
      })
    }
    const mean = data.reduce((s, v) => s + v, 0) / n
    const sd = r2(Math.sqrt(data.reduce((s, v) => s + (v - mean) ** 2, 0) / n))
    return slider({
      prompt: `Data: ${listed}. Find the population standard deviation.`,
      reveal: `Mean = ${num(r2(mean))}, σ ≈ ${num(sd)}`,
      target: sd,
      unit: '',
      min: 0,
      max: 20,
      stepSize: 0.1,
      tol: 0.1,
    })
  })
}

function probability(_level: Level, r: Rnd): Task {
  return retry(() => {
    const kind = r()
    if (kind < 0.4) {
      const n = int(r, 4, 20)
      const m = int(r, 1, n - 1)
      const p = r3(m / n)
      return slider({
        prompt: `A bag has ${n} counters, ${m} of them red. One counter is picked at random. Find the probability that it is red.`,
        reveal: `P = ${m}/${n} = ${num(p)}`,
        target: p,
        unit: '',
        min: 0,
        max: 1,
        stepSize: 0.01,
        tol: 0.01,
      })
    }
    if (kind < 0.7) {
      const k = int(r, 2, 12)
      const ways = 6 - Math.abs(7 - k)
      const p = r3(ways / 36)
      return slider({
        prompt: `Two fair dice are rolled. Find the probability that the total is ${k}.`,
        reveal: `P = ${ways}/36 = ${num(p)}`,
        target: p,
        unit: '',
        min: 0,
        max: 1,
        stepSize: 0.01,
        tol: 0.01,
      })
    }
    const red = int(r, 2, 9)
    const blue = int(r, 2, 9)
    const n = red + blue
    const p = r3((red / n) ** 2)
    return slider({
      prompt: `A bag has ${red} red and ${blue} blue balls. A ball is taken out, put back, and then another is taken. Find the probability that both are red.`,
      reveal: `P = (${red}/${n})² = ${num(p)}`,
      target: p,
      unit: '',
      min: 0,
      max: 1,
      stepSize: 0.01,
      tol: 0.01,
    })
  })
}

function vectors2d(level: Level, r: Rnd): Task {
  return retry(() => {
    const lo = level === 'easy' ? 0 : -6
    const hi = level === 'easy' ? 6 : 6
    const [a, b, c, d] = [int(r, lo, hi), int(r, lo, hi), int(r, lo, hi), int(r, lo, hi)]
    if (level !== 'hard') {
      const target = a * c + b * d
      return slider({
        prompt: `u = (${a}, ${b}) and v = (${c}, ${d}). Find the dot product u·v.`,
        reveal: `u·v = ${a}×${c} + ${b}×${d} = ${target}`,
        target,
        unit: '',
        min: -80,
        max: 80,
        stepSize: 1,
        tol: 0.5,
      })
    }
    const target = r2(Math.sqrt((a + c) ** 2 + (b + d) ** 2))
    return slider({
      prompt: `u = (${a}, ${b}) and v = (${c}, ${d}). Find the length of u + v.`,
      reveal: `u + v = (${a + c}, ${b + d}), length ≈ ${num(target)}`,
      target,
      unit: '',
      min: 0,
      max: 20,
      stepSize: 0.1,
      tol: 0.1,
    })
  })
}

/* ------------------------------------------------------------------------- */
/*                                Chemistry                                   */
/* ------------------------------------------------------------------------- */

function kinetics(_level: Level, r: Rnd): Task {
  return retry(() => {
    const k = r()
    if (k < 0.4) {
      const A0 = pick(r, [2, 4, 6])
      const T = pick(r, [1, 2, 3])
      const xs = pick(r, [[0, T, 2 * T], [0, T, 2 * T, 3 * T], [T, 2 * T, 3 * T]])
      const fn = (t: number) => A0 * Math.pow(0.5, t / T)
      return plot({
        label: `[A] = ${A0} × (½)^(t / ${T})`,
        fn,
        xs,
        step: 0.25,
        prompt: `A first-order reaction starts with [A] = ${A0} mol/L and has a half-life of ${T} s. Plot [A] (y, mol/L) against time (x, s) at t = ${xs.join(', ')} s.`,
      })
    }
    if (k < 0.7) {
      const t = int(r, 1, 12)
      const T = int(r, 1, 6)
      const target = r3(Math.pow(0.5, t / T))
      return slider({
        prompt: `A first-order reactant has a half-life of ${T} s. What fraction of it remains after ${t} s? Set the slider between 0 and 1.`,
        reveal: `Fraction = (½)^(${t}/${T}) = ${num(target)}`,
        target,
        unit: 'of the start',
        min: 0,
        max: 1,
        stepSize: 0.0125,
        tol: 0.01,
      })
    }
    const T = int(r, 1, 20) * 0.5
    const kk = r3(0.693 / T)
    return slider({
      prompt: `A first-order reaction has rate constant k = ${num(kk)} s⁻¹. Find its half-life (t½ = 0.693 / k).`,
      reveal: `t½ = 0.693 / ${num(kk)} ≈ ${num(T)} s`,
      target: T,
      unit: 's',
      min: 0,
      max: 20,
      stepSize: 0.1,
      tol: 0.1,
    })
  })
}

function gases(_level: Level, r: Rnd): Task {
  return retry(() => {
    if (r() < 0.5) {
      const k = pick(r, [2, 3, 4, 6, 8, 12])
      const xs = subset(r, [1, 2, 3, 4, 6], 4)
      const fn = (x: number) => k / x
      return plot({
        label: `P = ${k}/V`,
        fn,
        xs,
        step: 0.5,
        prompt: `Boyle's law at constant temperature: P·V = ${k} atm·L. Plot pressure (y, atm) against volume (x, L) at V = ${xs.join(', ')} L.`,
      })
    }
    const kind = pick(r, ['boyle', 'charles', 'gay'])
    if (kind === 'boyle') {
      const P1 = int(r, 1, 8), V1 = int(r, 1, 8), V2 = int(r, 1, 16)
      const P2 = r2((P1 * V1) / V2)
      return slider({
        prompt: `A gas has pressure ${P1} atm at volume ${V1} L. At constant temperature the volume changes to ${V2} L. Find the new pressure (P₁V₁ = P₂V₂).`,
        reveal: `P₂ = ${P1}×${V1} / ${V2} = ${num(P2)} atm`,
        target: P2,
        unit: 'atm',
        min: 0,
        max: 20,
        stepSize: 0.1,
        tol: 0.1,
      })
    }
    if (kind === 'charles') {
      const V1 = int(r, 1, 10), T1 = int(r, 1, 6) * 50
      const T2 = int(r, 1, 8) * 50
      const V2 = r2((V1 * T2) / T1)
      return slider({
        prompt: `A gas occupies ${V1} L at ${T1} K. At constant pressure it is heated to ${T2} K. Find its new volume (V₁/T₁ = V₂/T₂).`,
        reveal: `V₂ = ${V1}×${T2} / ${T1} = ${num(V2)} L`,
        target: V2,
        unit: 'L',
        min: 0,
        max: 50,
        stepSize: 0.1,
        tol: 0.1,
      })
    }
    const P1 = int(r, 1, 8), T1 = int(r, 1, 6) * 50, T2 = int(r, 1, 8) * 50
    const P2 = r2((P1 * T2) / T1)
    return slider({
      prompt: `A gas at ${P1} atm and ${T1} K is heated at constant volume to ${T2} K. Find the new pressure (P₁/T₁ = P₂/T₂).`,
      reveal: `P₂ = ${P1}×${T2} / ${T1} = ${num(P2)} atm`,
      target: P2,
      unit: 'atm',
      min: 0,
      max: 50,
      stepSize: 0.1,
      tol: 0.1,
    })
  })
}

function atomic(level: Level, r: Rnd): Task {
  return retry(() => {
    if (level === 'easy') {
      const A = int(r, 2, 250)
      const Z = int(r, 1, A - 1)
      return slider({
        prompt: `An atom has mass number ${A} and atomic number ${Z}. How many neutrons does it have?`,
        reveal: `Neutrons = ${A} − ${Z} = ${A - Z}`,
        target: A - Z,
        unit: 'neutrons',
        min: 0,
        max: 200,
        stepSize: 1,
        tol: 0.5,
      })
    }
    if (level === 'medium') {
      const Z = int(r, 1, 36)
      const q = pick(r, [1, 2, 3, -1, -2])
      const e = Z - q
      return slider({
        prompt: `An element with atomic number ${Z} forms an ion with charge ${q > 0 ? '+' : ''}${q}. How many electrons does it have?`,
        reveal: `Electrons = ${Z} − (${q}) = ${e}`,
        target: e,
        unit: 'electrons',
        min: 0,
        max: 40,
        stepSize: 1,
        tol: 0.5,
      })
    }
    const m1 = int(r, 10, 60)
    const m2 = m1 + int(r, 1, 4)
    const f1 = pick(r, [0.1, 0.2, 0.25, 0.3, 0.5, 0.6, 0.75, 0.8])
    const avg = r2(m1 * f1 + m2 * (1 - f1))
    return slider({
      prompt: `Two isotopes: ${m1} u with abundance ${Math.round(f1 * 100)}% and ${m2} u with abundance ${Math.round((1 - f1) * 100)}%. Find the average atomic mass.`,
      reveal: `Average = ${m1}×${f1} + ${m2}×${num(1 - f1)} = ${num(avg)} u`,
      target: avg,
      unit: 'u',
      min: 0,
      max: 70,
      stepSize: 0.01,
      tol: 0.05,
    })
  })
}

function bonding(level: Level, r: Rnd): Task {
  return retry(() => {
    if (r() < 0.5) {
      const V = int(r, 1, 8)
      const bonds = int(r, 0, V)
      const target = r2((V - bonds) / 2)
      return slider({
        prompt: `A central atom has ${V} valence electrons and forms ${bonds} single bonds. How many lone pairs does it have? (lone pairs = (valence − bonds) / 2)`,
        reveal: `Lone pairs = (${V} − ${bonds}) / 2 = ${num(target)}`,
        target,
        unit: 'lone pairs',
        min: 0,
        max: 5,
        stepSize: 0.5,
        tol: 0.25,
      })
    }
    if (level === 'easy') {
      const bonding = int(r, 2, 10)
      const anti = int(r, 0, bonding - 1)
      const target = r2((bonding - anti) / 2)
      return slider({
        prompt: `A species has ${bonding} bonding and ${anti} antibonding electrons. Find its bond order (BO = (bonding − antibonding) / 2).`,
        reveal: `BO = (${bonding} − ${anti}) / 2 = ${num(target)}`,
        target,
        unit: '',
        min: 0,
        max: 5,
        stepSize: 0.5,
        tol: 0.25,
      })
    }
    // Formal charge = valence − nonbonding − bonds
    const V = int(r, 4, 7)
    const nonbonding = int(r, 0, 6)
    const bonds = int(r, 1, 4)
    const fc = V - nonbonding - bonds
    return slider({
      prompt: `An atom has ${V} valence electrons, ${nonbonding} non-bonding electrons and forms ${bonds} bonds. Find its formal charge (FC = valence − non-bonding − bonds).`,
      reveal: `FC = ${V} − ${nonbonding} − ${bonds} = ${fc}`,
      target: fc,
      unit: '',
      min: -6,
      max: 6,
      stepSize: 1,
      tol: 0.5,
    })
  })
}

function organic(level: Level, r: Rnd): Task {
  return retry(() => {
    const n = int(r, 1, 30)
    const k = r()
    if (level === 'easy') {
      if (k < 0.4) {
        const target = 2 * n + 2
        return slider({
          prompt: `How many hydrogen atoms are in one molecule of an alkane with ${n} carbon atoms (CₙH₂ₙ₊₂)?`,
          reveal: `H = 2n + 2 = ${target}`,
          target,
          unit: 'H atoms',
          min: 0,
          max: 70,
          stepSize: 1,
          tol: 0.5,
        })
      }
      const target = 14 * n + 2
      return slider({
        prompt: `Find the relative molecular mass of an alkane with ${n} carbon atoms (CₙH₂ₙ₊₂). Use C = 12 and H = 1.`,
        reveal: `M = 12n + (2n + 2) = ${target}`,
        target,
        unit: '',
        min: 0,
        max: 500,
        stepSize: 1,
        tol: 0.5,
      })
    }
    if (level === 'medium') {
      if (k < 0.4) {
        const target = 2 * n
        return slider({
          prompt: `How many hydrogen atoms are in one molecule of an alkene with ${n} carbon atoms (CₙH₂ₙ)?`,
          reveal: `H = 2n = ${target}`,
          target,
          unit: 'H atoms',
          min: 0,
          max: 70,
          stepSize: 1,
          tol: 0.5,
        })
      }
      const target = 14 * n
      return slider({
        prompt: `Find the relative molecular mass of an alkene with ${n} carbon atoms (CₙH₂ₙ). Use C = 12 and H = 1.`,
        reveal: `M = 12n + 2n = ${target}`,
        target,
        unit: '',
        min: 0,
        max: 500,
        stepSize: 1,
        tol: 0.5,
      })
    }
    if (k < 0.4) {
      const target = 2 * n - 2
      return slider({
        prompt: `How many hydrogen atoms are in one molecule of an alkyne with ${n} carbon atoms (CₙH₂ₙ₋₂)?`,
        reveal: `H = 2n − 2 = ${target}`,
        target,
        unit: 'H atoms',
        min: 0,
        max: 70,
        stepSize: 1,
        tol: 0.5,
      })
    }
    const C = int(r, 2, 15)
    const H = int(r, 2, 2 * C + 2)
    const dou = r2((2 * C + 2 - H) / 2)
    return slider({
      prompt: `A hydrocarbon has ${C} carbon and ${H} hydrogen atoms. Find its degree of unsaturation (DoU = (2C + 2 − H) / 2).`,
      reveal: `DoU = (2×${C} + 2 − ${H}) / 2 = ${num(dou)}`,
      target: dou,
      unit: '',
      min: -2,
      max: 20,
      stepSize: 0.5,
      tol: 0.25,
    })
  })
}

function equilibrium(level: Level, r: Rnd): Task {
  return retry(() => {
    if (level === 'easy') {
      const a = int(r, 1, 5)
      const b = int(r, 1, 12)
      const Kc = r2(b / a)
      return slider({
        prompt: `For A ⇌ B at equilibrium, [A] = ${a} mol/L and [B] = ${b} mol/L. Find Kc = [B] / [A].`,
        reveal: `Kc = ${b} / ${a} = ${num(Kc)}`,
        target: Kc,
        unit: '',
        min: 0,
        max: 12,
        stepSize: 0.1,
        tol: 0.1,
      })
    }
    if (level === 'medium') {
      const A = int(r, 1, 5)
      const B = int(r, 1, 12)
      const Kc = r2(B / (A * A))
      return slider({
        prompt: `For 2A ⇌ B at equilibrium, [A] = ${A} mol/L and [B] = ${B} mol/L. Find Kc = [B] / [A]².`,
        reveal: `Kc = ${B} / ${A}² = ${num(Kc)}`,
        target: Kc,
        unit: '',
        min: 0,
        max: 12,
        stepSize: 0.05,
        tol: 0.05,
      })
    }
    if (r() < 0.5) {
      const B = int(r, 2, 10)
      const Kc = pick(r, [1, 2, 4, 8])
      const A = r2((B * B) / Kc)
      return slider({
        prompt: `For A ⇌ 2B, Kc = ${Kc} and [B] = ${B} mol/L at equilibrium. Find [A] (Kc = [B]² / [A]).`,
        reveal: `[A] = [B]² / Kc = ${B}² / ${Kc} = ${num(A)} mol/L`,
        target: A,
        unit: 'mol/L',
        min: 0,
        max: 100,
        stepSize: 0.1,
        tol: 0.1,
      })
    }
    const A = int(r, 1, 5)
    const Kc = pick(r, [1, 2, 4, 8])
    const B = r2(Kc * A * A)
    return slider({
      prompt: `For 2A ⇌ B, Kc = ${Kc} and [A] = ${A} mol/L at equilibrium. Find [B] (Kc = [B] / [A]²).`,
      reveal: `[B] = Kc·[A]² = ${Kc} × ${A}² = ${num(B)} mol/L`,
      target: B,
      unit: 'mol/L',
      min: 0,
      max: 200,
      stepSize: 0.1,
      tol: 0.1,
    })
  })
}

/* ------------------------------------------------------------------------- */
/*                                  Biology                                   */
/* ------------------------------------------------------------------------- */

function enzymes(level: Level, r: Rnd): Task {
  return retry(() => {
    if (r() < 0.6) {
      const Vmax = pick(r, [2, 4, 6, 8, 10])
      const Km = pick(r, [1, 2, 3])
      const fn = (S: number) => (Vmax * S) / (Km + S)
      const xs = subset(r, [0, 1, 2, 3, 4, 6, 8], 3)
      return plot({
        label: `v = ${Vmax}S / (${Km} + S)`,
        fn,
        xs,
        step: 0.25,
        prompt: `Reaction rate (y) against substrate concentration (x) follows v = Vmax·S / (Km + S), with Vmax = ${Vmax} and Km = ${Km}. Plot the rate at S = ${xs.join(', ')}.`,
      })
    }
    const k = level === 'easy' ? int(r, 1, 3) : level === 'medium' ? int(r, 2, 6) : int(r, 3, 9)
    const target = r2(k / (1 + k))
    return slider({
      prompt: `An enzyme has [S] = ${k} × Km. What fraction of Vmax is the reaction rate? Use v = Vmax·S / (Km + S). Set the slider between 0 and 1.`,
      reveal: `v / Vmax = ${k} / (1 + ${k}) = ${num(target)}`,
      target,
      unit: 'of Vmax',
      min: 0,
      max: 1,
      stepSize: 0.01,
      tol: 0.01,
    })
  })
}

function genetics(level: Level, r: Rnd): Task {
  return retry(() => {
    if (r() < 0.5) {
      // Offspring count in a cross: expected number from a ratio.
      const crosses = [
        { cross: 'Aa × Aa', ratio: 4, label: 'aa' },
        { cross: 'Aa × Aa', ratio: 2, label: 'Aa' },
        { cross: 'Aa × aa', ratio: 2, label: 'Aa' },
        { cross: 'Aa × Aa', ratio: 4, label: 'AA' },
      ]
      const c = pick(r, crosses)
      const total = c.ratio * int(r, 2, 25)
      const target = total / 4
      return slider({
        prompt: `In the cross ${c.cross}, there are ${total} offspring. How many are expected to be ${c.label}?`,
        reveal: `Expected ${c.label} = ${total} × probability = ${total} × ${num(c.ratio / 4)} = ${num(target)}`,
        target,
        unit: 'offspring',
        min: 0,
        max: 100,
        stepSize: 1,
        tol: 0.5,
      })
    }
    const pool = level === 'hard'
      ? [
          { cross: 'AaBb × AaBb', want: 'aabb', p: 1 / 16 },
          { cross: 'AaBb × AaBb', want: 'A_B_ (both dominant)', p: 9 / 16 },
          { cross: 'AaBb × AaBb', want: 'aaB_ (recessive first trait, dominant second)', p: 3 / 16 },
        ]
      : [
          { cross: 'Aa × Aa', want: 'aa', p: 0.25 },
          { cross: 'Aa × Aa', want: 'Aa', p: 0.5 },
          { cross: 'Aa × aa', want: 'Aa', p: 0.5 },
          { cross: 'Aa × Aa', want: 'A_ (dominant phenotype)', p: 0.75 },
          { cross: 'Aa × aa', want: 'aa', p: 0.5 },
        ]
    const c = pick(r, pool)
    return slider({
      prompt: `Parents: ${c.cross}. What is the probability that an offspring is ${c.want}? Set the slider between 0 and 1 (use a Punnett square).`,
      reveal: `Punnett square for ${c.cross}: probability = ${num(c.p)}`,
      target: c.p,
      unit: 'probability',
      min: 0,
      max: 1,
      stepSize: 0.0625,
      tol: 0.03,
    })
  })
}

function population(level: Level, r: Rnd): Task {
  return retry(() => {
    if (r() < 0.5) {
      const N0 = pick(r, [0.5, 1])
      const T = pick(r, [1, 2])
      const xs = subset(r, [0, T, 2 * T, 3 * T], 3)
      const fn = (t: number) => N0 * Math.pow(2, t / T)
      return plot({
        label: `N = ${N0} × 2^(t / ${T})`,
        fn,
        xs,
        step: 0.5,
        prompt: `A population starts at ${N0} and doubles every ${T} generation${T > 1 ? 's' : ''}. Plot the population (y) against generations (x) at x = ${xs.join(', ')}.`,
      })
    }
    const N0 = int(r, 1, 50) * 10
    const lam = pick(r, [1.5, 2, 3])
    const n = level === 'easy' ? int(r, 1, 3) : int(r, 2, 5)
    const target = r2(N0 * Math.pow(lam, n))
    return slider({
      prompt: `A population of ${N0} grows by a factor of ${lam} each generation. What is the population after ${n} generation${n > 1 ? 's' : ''}?`,
      reveal: `N = N₀ × ${lam}ⁿ = ${N0} × ${lam}^${n} = ${num(target)}`,
      target,
      unit: 'individuals',
      min: 0,
      max: 5000,
      stepSize: 1,
      tol: 1,
    })
  })
}

function human(level: Level, r: Rnd): Task {
  return retry(() => {
    if (r() < 0.5 || level === 'hard') {
      if (level === 'hard' || r() < 0.5) {
        const sbp = int(r, 100, 170)
        const dbp = int(r, 60, 100)
        const map = r2(dbp + (sbp - dbp) / 3)
        return slider({
          prompt: `Blood pressure is ${sbp}/${dbp} mmHg. Find the mean arterial pressure (MAP = DBP + (SBP − DBP) / 3).`,
          reveal: `MAP = ${dbp} + (${sbp} − ${dbp}) / 3 = ${num(map)} mmHg`,
          target: map,
          unit: 'mmHg',
          min: 0,
          max: 200,
          stepSize: 0.1,
          tol: 0.5,
        })
      }
    }
    if (level === 'easy') {
      const HR = int(r, 50, 100)
      const SV = int(r, 50, 100)
      const out = r2((HR * SV) / 1000)
      return slider({
        prompt: `The heart beats ${HR} times per minute and pumps ${SV} mL per beat. Find the cardiac output in L/min (heart rate × stroke volume).`,
        reveal: `Output = ${HR} × ${SV} mL = ${num(out)} L/min`,
        target: out,
        unit: 'L/min',
        min: 0,
        max: 12,
        stepSize: 0.1,
        tol: 0.1,
      })
    }
    const HR = int(r, 50, 100)
    const SV = int(r, 50, 100)
    const out = r2((HR * SV) / 1000)
    const target = r2((out * 1000) / HR)
    return slider({
      prompt: `Cardiac output is ${num(out)} L/min at ${HR} beats per minute. Find the stroke volume in mL per beat.`,
      reveal: `Stroke volume = ${num(out)} × 1000 / ${HR} ≈ ${num(target)} mL`,
      target,
      unit: 'mL',
      min: 0,
      max: 150,
      stepSize: 1,
      tol: 1,
    })
  })
}

/* ------------------------------------------------------------------------- */

export const BANK: Record<TopicId, (level: Level, r: Rnd) => Task> = {
  'physics-motion': motion,
  'physics-dynamics': dynamics,
  'physics-vectors': vectors,
  'physics-heat': heat,
  'physics-electricity': electricity,
  'physics-nuclear': nuclear,
  'math-functions': functions,
  'math-rational': rational,
  'math-matrices': matrices,
  'math-determinants': determinants,
  'math-transformations': transformations,
  'math-statistics': statistics,
  'math-probability': probability,
  'math-vectors': vectors2d,
  'chem-kinetics': kinetics,
  'chem-gases': gases,
  'chem-atomic': atomic,
  'chem-bonding': bonding,
  'chem-organic': organic,
  'chem-equilibrium': equilibrium,
  'bio-enzymes': enzymes,
  'bio-genetics': genetics,
  'bio-population': population,
  'bio-human': human,
}
