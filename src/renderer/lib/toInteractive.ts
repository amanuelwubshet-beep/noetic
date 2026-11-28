/**
 * Converts an ordinary flashcard into an interactive question.
 *
 *  - A card whose answer is a number becomes a slider question.
 *  - A card that asks to plot or graph a formula (y = …) becomes a graph question.
 *
 * Anything else returns null, and the Study page says it cannot be made interactive.
 */
import type { Card } from '@shared/types'
import type { Task } from './interactiveTasks'

/* ------------------------- safe formula evaluation ------------------------ */

type Node = { op: 'num' | 'x' | 'neg' | 'add' | 'sub' | 'mul' | 'div' | 'pow'; v?: number; a?: Node; b?: Node }

function tokenize(src: string): string[] | null {
  const s = src
    .replace(/[−–]/g, '-')
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/²/g, '^2')
    .replace(/³/g, '^3')
    .replace(/\s+/g, '')
  const tokens: string[] = []
  let i = 0
  while (i < s.length) {
    const ch = s[i]
    if (/[0-9.]/.test(ch)) {
      let j = i
      while (j < s.length && /[0-9.]/.test(s[j])) j++
      tokens.push(s.slice(i, j))
      i = j
    } else if (ch === 'x' || ch === '+' || ch === '-' || ch === '*' || ch === '/' || ch === '^' || ch === '(' || ch === ')') {
      tokens.push(ch)
      i++
    } else {
      return null
    }
  }
  // Implicit multiplication: 2x, 3(x+1), x(x-1).
  const out: string[] = []
  for (let k = 0; k < tokens.length; k++) {
    const t = tokens[k]
    const prev = out[out.length - 1]
    if (prev !== undefined && (/^[0-9.]/.test(prev) || prev === 'x' || prev === ')') && (t === 'x' || t === '(' || /^[0-9.]/.test(t))) {
      out.push('*')
    }
    out.push(t)
  }
  return out
}

function parse(tokens: string[]): Node | null {
  let pos = 0
  const peek = () => tokens[pos]
  const eat = () => tokens[pos++]

  function primary(): Node | null {
    const t = eat()
    if (t === undefined) return null
    if (t === '(') {
      const inner = expr()
      if (!inner || eat() !== ')') return null
      return inner
    }
    if (t === 'x') return { op: 'x' }
    if (/^[0-9.]+$/.test(t)) {
      const v = Number(t)
      return Number.isFinite(v) ? { op: 'num', v } : null
    }
    return null
  }

  function power(): Node | null {
    const base = primary()
    if (!base) return null
    if (peek() === '^') {
      eat()
      const exp = unary()
      if (!exp) return null
      return { op: 'pow', a: base, b: exp }
    }
    return base
  }

  function unary(): Node | null {
    if (peek() === '-') {
      eat()
      const inner = unary()
      return inner ? { op: 'neg', a: inner } : null
    }
    return power()
  }

  function term(): Node | null {
    let left = unary()
    while (left && (peek() === '*' || peek() === '/')) {
      const op = eat() === '*' ? 'mul' : 'div'
      const right = unary()
      if (!right) return null
      left = { op, a: left, b: right }
    }
    return left
  }

  function expr(): Node | null {
    let left = term()
    while (left && (peek() === '+' || peek() === '-')) {
      const op = eat() === '+' ? 'add' : 'sub'
      const right = term()
      if (!right) return null
      left = { op, a: left, b: right }
    }
    return left
  }

  const tree = expr()
  return tree && pos === tokens.length ? tree : null
}

function evaluate(node: Node, x: number): number {
  switch (node.op) {
    case 'num':
      return node.v as number
    case 'x':
      return x
    case 'neg':
      return -evaluate(node.a as Node, x)
    case 'add':
      return evaluate(node.a as Node, x) + evaluate(node.b as Node, x)
    case 'sub':
      return evaluate(node.a as Node, x) - evaluate(node.b as Node, x)
    case 'mul':
      return evaluate(node.a as Node, x) * evaluate(node.b as Node, x)
    case 'div':
      return evaluate(node.a as Node, x) / evaluate(node.b as Node, x)
    case 'pow':
      return Math.pow(evaluate(node.a as Node, x), evaluate(node.b as Node, x))
  }
}

/** Parses a formula in x, or returns null if it is not one. */
export function parseFormula(src: string): ((x: number) => number) | null {
  const tokens = tokenize(src)
  if (!tokens || tokens.length === 0) return null
  const tree = parse(tokens)
  if (!tree) return null
  const fn = (x: number) => evaluate(tree, x)
  // Reject formulas that are not finite at ordinary points.
  if (![-2, -1, 0, 1, 2].some((x) => Number.isFinite(fn(x)))) return null
  return fn
}

/* ------------------------------- conversion ------------------------------- */

const num = (v: number) => String(Math.round(v * 1000) / 1000)

/** Largest reasonable slider range for an answer of this size. */
function sliderRange(target: number): { min: number; max: number } {
  const size = Math.max(10, Math.abs(target) * 2)
  const nice = Math.pow(10, Math.ceil(Math.log10(size)))
  const max = Math.ceil(size / (nice / 10)) * (nice / 10)
  return { min: target < 0 ? -max : 0, max }
}

function sliderFor(card: Card): Task | null {
  const m = /^\s*([-+−–]?\d+(?:\.\d+)?)\s*(.*)$/.exec(card.back)
  if (!m) return null
  const target = Number(m[1].replace(/[−–]/g, '-'))
  if (!Number.isFinite(target)) return null
  const unit = m[2].trim().slice(0, 14)
  const decimals = (m[1].split('.')[1] ?? '').length
  const { min, max } = sliderRange(target)
  // Step: match the answer's precision, but keep the slider usable (at most ~400 steps).
  let stepSize = decimals === 0 ? 1 : Math.pow(10, -decimals)
  if ((max - min) / stepSize > 400) stepSize = (max - min) / 200
  // Tolerance is at least half a step, so the answer is always reachable on the slider.
  const tol = Math.max(stepSize / 2, Math.abs(target) * 0.02)
  return {
    kind: 'slider',
    prompt: `${card.front} Set the value on the slider${unit ? ` (in ${unit})` : ''}.`,
    unit,
    min,
    max,
    stepSize,
    tol,
    target,
    reveal: `Answer: ${card.back}`,
  }
}

function plotFor(card: Card): Task | null {
  if (!/\b(plot|graph|sketch)\b/i.test(card.front)) return null
  // The formula is the maths-only text after "y =", e.g. "2x + 1" in "Plot y = 2x + 1 for x = -2 to 2."
  const m = /y\s*=\s*([0-9x+\-−–*/^()·×÷²³.\s]+)/i.exec(card.front)
  if (!m) return null
  const src = m[1].trim().replace(/\.+$/, '').trim()
  const fn = parseFormula(src)
  if (!fn) return null
  // Use the x-values, nearest to zero first, where the formula is finite and on the graph.
  const candidates = [-3, -2, -1, 0, 1, 2, 3].filter((x) => {
    const y = fn(x)
    return Number.isFinite(y) && Math.abs(y) <= 6
  })
  candidates.sort((a, b) => Math.abs(a) - Math.abs(b) || a - b)
  const xs = candidates.slice(0, 5).sort((a, b) => a - b)
  if (xs.length < 3) return null
  const ys = xs.map(fn)
  const integers = ys.every((y) => Math.abs(y - Math.round(y)) < 1e-9)
  const step = integers ? 1 : 0.5
  // Every value sits on the snap grid within half a step.
  return {
    kind: 'plot',
    prompt: `Plot y = ${src} at x = ${xs.join(', ')}. Click a grid point to place it; click it again to remove it.`,
    label: `y = ${src}`,
    fn,
    xs,
    step,
    tol: step / 2,
    reveal: `Correct points: ${xs.map((x, i) => `(${num(x)}, ${num(ys[i])})`).join('  ')}`,
  }
}

/** The interactive version of a flashcard, or null when it cannot be made interactive. */
export function cardToInteractive(card: Card): Task | null {
  // Multiple-choice cards use their correct option as the answer; true/false cards cannot become a slider.
  if (card.type === 'truefalse') return null
  return plotFor(card) ?? sliderFor(card)
}
