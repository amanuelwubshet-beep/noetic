/**
 * Safe arithmetic expression evaluation for user-authored simulations.
 *
 * No `eval`, no code execution, no member access, no assignment. An expression
 * is a pure number: variables come from the supplied scope (simulation state,
 * scenario parameters, `t`, `dt`), a fixed set of math functions, and constants.
 * Parse errors and unknown names throw ExprError; callers can use tryEvaluate
 * to surface a message instead of crashing.
 */

export class ExprError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ExprError'
  }
}

type Tok =
  | { t: 'num'; v: number }
  | { t: 'id'; v: string }
  | { t: 'op'; v: string }
  | { t: 'end' }

const MULTI_OPS = ['**', '<=', '>=', '==', '!=', '&&', '||']
const SINGLE_OPS = new Set(['+', '-', '*', '/', '%', '^', '<', '>', '=', '!', '(', ')', ','])

/* Operator precedence. Higher binds tighter. */
const PREC: Record<string, number> = {
  '||': 1,
  '&&': 2,
  '==': 3,
  '!=': 3,
  '<': 4,
  '<=': 4,
  '>': 4,
  '>=': 4,
  '+': 5,
  '-': 5,
  '*': 6,
  '/': 6,
  '%': 6,
}

function tokenize(src: string): Tok[] {
  // Normalize common unicode math symbols to ASCII so pasted formulas work.
  src = src
    .replace(/\u2212/g, '-') // minus
    .replace(/[\u00d7\u00b7\u22c5]/g, '*') // × · ⋅
    .replace(/\u00f7/g, '/') // ÷
    .replace(/\u2264/g, '<=')
    .replace(/\u2265/g, '>=')
    .replace(/\u2260/g, '!=')
    .replace(/\u03c0/g, 'PI') // π
  const toks: Tok[] = []
  let i = 0
  const n = src.length
  while (i < n) {
    const c = src[i]
    // whitespace
    if (c === ' ' || c === '\t' || c === '\n' || c === '\r') {
      i++
      continue
    }
    // number: digits, decimal point, exponent
    if ((c >= '0' && c <= '9') || (c === '.' && src[i + 1] >= '0' && src[i + 1] <= '9')) {
      let j = i
      while (j < n && src[j] >= '0' && src[j] <= '9') j++
      if (src[j] === '.') {
        j++
        while (j < n && src[j] >= '0' && src[j] <= '9') j++
      }
      if (src[j] === 'e' || src[j] === 'E') {
        let k = j + 1
        if (src[k] === '+' || src[k] === '-') k++
        if (k < n && src[k] >= '0' && src[k] <= '9') {
          while (k < n && src[k] >= '0' && src[k] <= '9') k++
          j = k
        }
      }
      const text = src.slice(i, j)
      const v = Number(text)
      if (!Number.isFinite(v)) throw new ExprError(`Bad number "${text}"`)
      toks.push({ t: 'num', v })
      i = j
      continue
    }
    // identifier
    if (/[A-Za-z_]/.test(c)) {
      let j = i + 1
      while (j < n && /[A-Za-z0-9_]/.test(src[j])) j++
      toks.push({ t: 'id', v: src.slice(i, j) })
      i = j
      continue
    }
    // operators / punctuation
    const two = src.slice(i, i + 2)
    if (MULTI_OPS.includes(two)) {
      toks.push({ t: 'op', v: two })
      i += 2
      continue
    }
    if (c === '=' && src[i + 1] === '=') {
      toks.push({ t: 'op', v: '==' })
      i += 2
      continue
    }
    if (SINGLE_OPS.has(c)) {
      // single '=' means equality
      toks.push({ t: 'op', v: c === '=' ? '==' : c })
      i++
      continue
    }
    throw new ExprError(`Unexpected character "${c}"`)
  }
  toks.push({ t: 'end' })
  return toks
}

type Ast =
  | { k: 'num'; v: number }
  | { k: 'var'; name: string }
  | { k: 'unary'; op: string; a: Ast }
  | { k: 'bin'; op: string; a: Ast; b: Ast }
  | { k: 'call'; name: string; args: Ast[] }

interface Func {
  arity: number | 'variadic'
  fn: (args: number[]) => number
}

const clampN = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x))

const FUNCS: Record<string, Func> = {
  sin: { arity: 1, fn: (a) => Math.sin(a[0]) },
  cos: { arity: 1, fn: (a) => Math.cos(a[0]) },
  tan: { arity: 1, fn: (a) => Math.tan(a[0]) },
  asin: { arity: 1, fn: (a) => Math.asin(a[0]) },
  acos: { arity: 1, fn: (a) => Math.acos(a[0]) },
  atan: { arity: 1, fn: (a) => Math.atan(a[0]) },
  atan2: { arity: 2, fn: (a) => Math.atan2(a[0], a[1]) },
  sinh: { arity: 1, fn: (a) => Math.sinh(a[0]) },
  cosh: { arity: 1, fn: (a) => Math.cosh(a[0]) },
  tanh: { arity: 1, fn: (a) => Math.tanh(a[0]) },
  sqrt: { arity: 1, fn: (a) => Math.sqrt(a[0]) },
  cbrt: { arity: 1, fn: (a) => Math.cbrt(a[0]) },
  hypot: { arity: 'variadic', fn: (a) => Math.hypot(...a) },
  abs: { arity: 1, fn: (a) => Math.abs(a[0]) },
  exp: { arity: 1, fn: (a) => Math.exp(a[0]) },
  ln: { arity: 1, fn: (a) => Math.log(a[0]) },
  log: { arity: 1, fn: (a) => Math.log(a[0]) },
  log10: { arity: 1, fn: (a) => Math.log10(a[0]) },
  log2: { arity: 1, fn: (a) => Math.log2(a[0]) },
  pow: { arity: 2, fn: (a) => Math.pow(a[0], a[1]) },
  min: { arity: 'variadic', fn: (a) => Math.min(...a) },
  max: { arity: 'variadic', fn: (a) => Math.max(...a) },
  clamp: { arity: 3, fn: (a) => clampN(a[0], a[1], a[2]) },
  floor: { arity: 1, fn: (a) => Math.floor(a[0]) },
  ceil: { arity: 1, fn: (a) => Math.ceil(a[0]) },
  round: { arity: 1, fn: (a) => Math.round(a[0]) },
  trunc: { arity: 1, fn: (a) => Math.trunc(a[0]) },
  sign: { arity: 1, fn: (a) => Math.sign(a[0]) },
  mod: { arity: 2, fn: (a) => a[0] % a[1] },
  frac: { arity: 1, fn: (a) => a[0] - Math.floor(a[0]) },
  and: { arity: 'variadic', fn: (a) => (a.every((x) => truthy(x)) ? 1 : 0) },
  or: { arity: 'variadic', fn: (a) => (a.some((x) => truthy(x)) ? 1 : 0) },
  not: { arity: 1, fn: (a) => (truthy(a[0]) ? 0 : 1) },
  if: { arity: 3, fn: (a) => (truthy(a[0]) ? a[1] : a[2]) },
}

function truthy(x: number): boolean {
  return x !== 0 && Number.isFinite(x)
}

/* Constants always in scope (a user variable of the same name shadows these). */
const CONSTANTS: Record<string, number> = {
  PI: Math.PI,
  pi: Math.PI,
  E: Math.E,
  e: Math.E,
  TAU: Math.PI * 2,
  tau: Math.PI * 2,
  g: 9.8,
}

export const EXPR_FUNCTIONS = Object.keys(FUNCS).sort()
export const EXPR_CONSTANTS = Object.keys(CONSTANTS).sort()

class Parser {
  private toks: Tok[]
  private pos = 0
  constructor(src: string) {
    this.toks = tokenize(src)
  }

  private peek(): Tok {
    return this.toks[this.pos]
  }
  private next(): Tok {
    return this.toks[this.pos++]
  }
  private expectOp(v: string): void {
    const t = this.next()
    if (t.t !== 'op' || t.v !== v) throw new ExprError(`Expected "${v}"`)
  }

  parse(): Ast {
    if (this.peek().t === 'end') throw new ExprError('Empty expression')
    const node = this.parseExpr(0)
    if (this.peek().t !== 'end') throw new ExprError('Unexpected trailing input')
    return node
  }

  /* Pratt parser over the precedence table. */
  private parseExpr(minPrec: number): Ast {
    let left = this.parseUnary()
    for (;;) {
      const t = this.peek()
      if (t.t !== 'op') break
      const prec = PREC[t.v]
      if (prec === undefined || prec < minPrec) break
      const op = (this.next() as { v: string }).v
      const right = this.parseExpr(prec + 1)
      left = { k: 'bin', op, a: left, b: right }
    }
    return left
  }

  private parseUnary(): Ast {
    const t = this.peek()
    if (t.t === 'op' && (t.v === '-' || t.v === '+' || t.v === '!')) {
      this.next()
      const a = this.parseUnary()
      if (t.v === '+') return a
      return { k: 'unary', op: t.v, a }
    }
    return this.parsePower()
  }

  /* Power binds tighter than unary minus on the left, right-associative. */
  private parsePower(): Ast {
    const base = this.parsePrimary()
    const t = this.peek()
    if (t.t === 'op' && (t.v === '^' || t.v === '**')) {
      this.next()
      const exponent = this.parseUnary()
      return { k: 'bin', op: '^', a: base, b: exponent }
    }
    return base
  }

  private parsePrimary(): Ast {
    const t = this.next()
    if (t.t === 'num') return { k: 'num', v: t.v }
    if (t.t === 'id') {
      // function call?
      if (this.peek().t === 'op' && (this.peek() as { v: string }).v === '(') {
        this.next() // consume '('
        const args: Ast[] = []
        if (!(this.peek().t === 'op' && (this.peek() as { v: string }).v === ')')) {
          args.push(this.parseExpr(0))
          while (this.peek().t === 'op' && (this.peek() as { v: string }).v === ',') {
            this.next()
            args.push(this.parseExpr(0))
          }
        }
        this.expectOp(')')
        const name = t.v
        const fn = FUNCS[name]
        if (!fn) throw new ExprError(`Unknown function "${name}"`)
        if (fn.arity !== 'variadic' && args.length !== fn.arity) {
          throw new ExprError(`"${name}" expects ${fn.arity} argument${fn.arity === 1 ? '' : 's'}, got ${args.length}`)
        }
        return { k: 'call', name, args }
      }
      return { k: 'var', name: t.v }
    }
    if (t.t === 'op' && t.v === '(') {
      const node = this.parseExpr(0)
      this.expectOp(')')
      return node
    }
    throw new ExprError('Expected a number, name, or "("')
  }
}

function evalAst(node: Ast, scope: Record<string, number>): number {
  switch (node.k) {
    case 'num':
      return node.v
    case 'var': {
      if (Object.prototype.hasOwnProperty.call(scope, node.name)) return scope[node.name]
      if (Object.prototype.hasOwnProperty.call(CONSTANTS, node.name)) return CONSTANTS[node.name]
      throw new ExprError(`Unknown name "${node.name}"`)
    }
    case 'unary': {
      const a = evalAst(node.a, scope)
      if (node.op === '-') return -a
      if (node.op === '!') return truthy(a) ? 0 : 1
      return a
    }
    case 'call': {
      const fn = FUNCS[node.name]
      const args = node.args.map((x) => evalAst(x, scope))
      return fn.fn(args)
    }
    case 'bin': {
      const a = evalAst(node.a, scope)
      const b = evalAst(node.b, scope)
      switch (node.op) {
        case '+':
          return a + b
        case '-':
          return a - b
        case '*':
          return a * b
        case '/':
          return a / b
        case '%':
          return a % b
        case '^':
        case '**':
          return Math.pow(a, b)
        case '<':
          return a < b ? 1 : 0
        case '<=':
          return a <= b ? 1 : 0
        case '>':
          return a > b ? 1 : 0
        case '>=':
          return a >= b ? 1 : 0
        case '==':
          return a === b ? 1 : 0
        case '!=':
          return a !== b ? 1 : 0
        case '&&':
          return truthy(a) && truthy(b) ? 1 : 0
        case '||':
          return truthy(a) || truthy(b) ? 1 : 0
        default:
          throw new ExprError(`Unknown operator "${node.op}"`)
      }
    }
  }
}

export interface CompiledExpr {
  source: string
  eval(scope: Record<string, number>): number
}

/** Parse and compile; throws ExprError on invalid input. */
export function compileExpr(source: string): CompiledExpr {
  const ast = new Parser(source).parse()
  return {
    source,
    eval(scope: Record<string, number>): number {
      const v = evalAst(ast, scope)
      return typeof v === 'number' ? v : Number(v)
    },
  }
}

export type TryResult = { ok: true; value: number } | { ok: false; error: string }

/** Evaluate once, returning a friendly error instead of throwing. */
export function tryEvaluate(source: string, scope: Record<string, number>): TryResult {
  try {
    const value = compileExpr(source).eval(scope)
    if (Number.isNaN(value)) return { ok: false, error: 'result is NaN' }
    return { ok: true, value }
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) }
  }
}

/** Validate syntax + names against a known scope without evaluating numbers. */
export function checkExpr(source: string, names: string[]): string | null {
  if (source.trim() === '') return 'empty expression'
  const scope: Record<string, number> = {}
  for (const name of names) scope[name] = 1
  // Unknown-name detection needs evaluation; use safe synthetic scope of 1s.
  try {
    compileExpr(source).eval(scope)
    return null
  } catch (err) {
    // A runtime arithmetic issue (e.g. sqrt of negative -> NaN is fine) shouldn't
    // count as invalid syntax; only ExprError (unknown name/fn, parse) does.
    if (err instanceof ExprError) return err.message
    return null
  }
}
