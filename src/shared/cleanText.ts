/**
 * Make an AI answer readable as plain text. Models sometimes write math as
 * LaTeX (\vec{v}), slash-prefixed commands (/vec{v}), dollar delimiters, braces,
 * markdown bold or double-slash separators. The app shows raw text, so these
 * are converted here.
 */
const SYMBOLS: Record<string, string> = {
  times: '×', cdot: '·', pm: '±', mp: '∓', leq: '≤', le: '≤', geq: '≥', ge: '≥',
  neq: '≠', approx: '≈', infty: '∞', pi: 'π', theta: 'θ', alpha: 'α', beta: 'β',
  gamma: 'γ', delta: 'δ', Delta: 'Δ', lambda: 'λ', mu: 'μ', sigma: 'σ', omega: 'ω',
  Omega: 'Ω', rightarrow: '→', to: '→', leftarrow: '←', Rightarrow: '⇒', degree: '°',
  sum: 'Σ', Sigma: 'Σ',
}

/** Accent and text commands whose argument is kept: \vec{v} -> v. */
const WRAPPERS = 'vec|hat|bar|overline|underline|mathbf|mathrm|mathit|text|textbf'

export function cleanAnswer(text: string | null | undefined): string {
  let s = String(text ?? '')
  // Double slashes used as separators ("x // y"), but not inside URLs.
  s = s.replace(/(?<![:\w])\/\/+/g, ' ')
  // Math delimiters and markdown bold.
  s = s.replace(/\\\(|\\\)|\\\[|\\\]/g, '')
  s = s.replace(/\$\$?([^$\n]+?)\$\$?/g, '$1')
  s = s.replace(/\*\*/g, '')
  // Fractions and roots, with a backslash or a slash in front.
  s = s.replace(/[\\/]frac\{([^{}]*)\}\{([^{}]*)\}/g, '($1)/($2)')
  s = s.replace(/[\\/]sqrt\{([^{}]*)\}/g, 'sqrt($1)')
  // Accents and text commands keep their argument.
  s = s.replace(new RegExp(`[\\\\/](${WRAPPERS})\\{([^{}]*)\\}`, 'g'), '$2')
  // Known symbol commands, with a backslash or a slash in front.
  const known = [...Object.keys(SYMBOLS), 'frac', 'sqrt', ...WRAPPERS.split('|')].join('|')
  s = s.replace(new RegExp(`[\\\\/](${known})(?![a-zA-Z])`, 'g'), (_m, name: string) =>
    SYMBOLS[name] !== undefined ? SYMBOLS[name] : '',
  )
  // Any other LaTeX command: keep the name.
  s = s.replace(/\\([a-zA-Z]+)/g, '$1')
  s = s.replace(/[{}]/g, '')
  return s
}
