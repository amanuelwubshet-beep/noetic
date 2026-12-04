import { useMemo, useState, type ReactNode } from 'react'
import { Plus, Sparkles, Trash2 } from 'lucide-react'
import { Button } from './Button'
import { cn } from '../lib/cn'
import { EXPR_CONSTANTS, EXPR_FUNCTIONS } from '../sim/expr'
import { validateCustomScene, type CustomSceneDef, type CustomVar } from '../sim/custom-scenes'
import type { Control } from '../sim/scenes'

/**
 * Editor for a user-authored simulation scenario. The physics is plain data:
 * named parameters, named state variables, and a safe arithmetic expression for
 * each variable's rate of change. Nothing here runs code.
 */
export function CustomScenarioBuilder({
  initial,
  onSave,
  onCancel,
}: {
  initial: CustomSceneDef
  onSave: (def: CustomSceneDef) => void
  onCancel: () => void
}) {
  const [draft, setDraft] = useState<CustomSceneDef>(() => ({
    ...initial,
    controls: initial.controls.map((c) => ({ ...c })),
    vars: initial.vars.map((v) => ({ ...v })),
    updates: initial.updates.map((u) => ({ ...u })),
    outputs: initial.outputs.map((o) => ({ ...o })),
  }))

  const errors = useMemo(() => validateCustomScene(draft), [draft])
  const scopeNames = useMemo(() => {
    const params = draft.controls.map((c) => c.key).filter(Boolean)
    const vars = draft.vars.map((v) => v.key).filter(Boolean)
    return ['t', 'dt', ...params, ...vars, ...EXPR_CONSTANTS].sort()
  }, [draft.controls, draft.vars])

  function patch(p: Partial<CustomSceneDef>) {
    setDraft((d) => ({ ...d, ...p }))
  }

  /* ------------------------------ parameters ---------------------------- */

  function patchControl(idx: number, p: Partial<Control>) {
    setDraft((d) => {
      const controls = d.controls.slice()
      controls[idx] = { ...controls[idx], ...p }
      return { ...d, controls }
    })
  }
  function addControl() {
    setDraft((d) => ({
      ...d,
      controls: [...d.controls, { key: uniqueKey('k', d.controls.map((c) => c.key)), label: 'Parameter', min: 0, max: 10, step: 0.1, value: 1, unit: '' }],
    }))
  }
  function removeControl(idx: number) {
    setDraft((d) => ({ ...d, controls: d.controls.filter((_, i) => i !== idx) }))
  }

  /* ---------------------------- state variables ------------------------- */

  function patchVar(idx: number, p: Partial<CustomVar>) {
    setDraft((d) => {
      const vars = d.vars.slice()
      const prevKey = vars[idx].key
      vars[idx] = { ...vars[idx], ...p }
      let updates = d.updates
      if (p.key !== undefined && p.key !== prevKey) {
        updates = d.updates.map((u) => (u.key === prevKey ? { ...u, key: p.key as string } : u))
      }
      return { ...d, vars, updates }
    })
  }
  function addVar() {
    setDraft((d) => {
      const key = uniqueKey('x', d.vars.map((v) => v.key))
      return { ...d, vars: [...d.vars, { key, label: key, unit: '', initial: '0' }], updates: [...d.updates, { key, expression: '0' }] }
    })
  }
  function removeVar(idx: number) {
    setDraft((d) => {
      const key = d.vars[idx].key
      return { ...d, vars: d.vars.filter((_, i) => i !== idx), updates: d.updates.filter((u) => u.key !== key) }
    })
  }
  function setUpdate(key: string, expression: string) {
    setDraft((d) => {
      const updates = d.updates.slice()
      const i = updates.findIndex((u) => u.key === key)
      if (i >= 0) updates[i] = { key, expression }
      else updates.push({ key, expression })
      return { ...d, updates }
    })
  }

  /* -------------------------------- outputs ----------------------------- */

  function patchOutput(idx: number, p: Partial<{ label: string; expression: string }>) {
    setDraft((d) => {
      const outputs = d.outputs.slice()
      outputs[idx] = { ...outputs[idx], ...p }
      return { ...d, outputs }
    })
  }

  function save() {
    if (errors.length > 0) return
    onSave({ ...draft, updatedAt: Date.now() })
  }

  /* ------------------------------ AI writing ---------------------------- */
  // AI drafts ONLY the human-readable description + formula; never the physics.

  const [aiBusy, setAiBusy] = useState(false)
  const [aiError, setAiError] = useState<string | null>(null)
  const [aiNote, setAiNote] = useState<string | null>(null)

  async function generateWithAI() {
    if (!window.amex?.simDraft) {
      setAiError('AI writing is not available in this build.')
      return
    }
    setAiBusy(true)
    setAiError(null)
    setAiNote(null)
    try {
      const variables = draft.vars.map((v) => `${v.key}${v.label ? ` (${v.label})` : ''}`)
      const parameters = draft.controls.map((c) => `${c.key}${c.label ? ` (${c.label})` : ''}`)
      const equations = draft.vars.map((v) => `d${v.key}/dt = ${draft.updates.find((u) => u.key === v.key)?.expression ?? '0'}`)
      const res = await window.amex.simDraft({
        title: draft.title,
        scenario: draft.blurb,
        formula: draft.formula,
        variables,
        parameters,
        equations,
      })
      if (!res.ok) {
        setAiError(res.text ?? 'AI writing failed.')
        return
      }
      const description = res.description?.trim()
      const formula = res.formula?.trim()
      setDraft((d) => ({
        ...d,
        blurb: description ? description : d.blurb,
        formula: formula ? formula : d.formula,
      }))
      setAiNote('Filled description & formula. Review and edit — physics unchanged.')
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'AI writing failed.')
    } finally {
      setAiBusy(false)
    }
  }

  return (
    <div className="card-surface space-y-5 p-5">
      <div>
        <h2 className="text-sm font-semibold text-ink dark:text-ink-dark">Custom scenario</h2>
        <p className="mt-1 text-xs text-ink-muted dark:text-ink-dark-muted">
          Build your own simulation. The physics is plain math — no code. State variables change by their rate d(variable)/dt.
        </p>
      </div>

      {/* scenario text */}
      <Section title="Scenario">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Title">
            <TextInput value={draft.title} onChange={(v) => patch({ title: v })} placeholder="My scenario" />
          </Field>
          <Field label="Topic">
            <TextInput value={draft.topic} onChange={(v) => patch({ topic: v })} placeholder="Custom" />
          </Field>
        </div>
        <Field label="Description">
          <TextArea value={draft.blurb} onChange={(v) => patch({ blurb: v })} rows={2} placeholder="What does this simulation show?" />
        </Field>
        <Field label="Formula (optional, shown for reference)">
          <TextInput value={draft.formula} onChange={(v) => patch({ formula: v })} placeholder="e.g. dx/dt = v, dv/dt = −k·x" />
        </Field>

        {/* AI writes ONLY description + formula; it never touches physics. */}
        <div className="rounded-xl border border-border p-2 dark:border-border-dark">
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="secondary" size="sm" icon={<Sparkles className="h-4 w-4" />} disabled={aiBusy} onClick={generateWithAI}>
              {aiBusy ? 'Writing…' : 'Write description & formula with AI'}
            </Button>
            <span className="text-[11px] text-ink-muted dark:text-ink-dark-muted">Uses your configured AI provider. Fills only the two fields above; never changes equations.</span>
          </div>
          {aiError && <p className="mt-1 text-xs text-danger">{aiError}</p>}
          {aiNote && <p className="mt-1 text-xs text-ink-muted dark:text-ink-dark-muted">{aiNote}</p>}
        </div>
      </Section>

      {/* parameters */}
      <Section title="Inputs (parameters)" hint="Adjustable values; available in every expression.">
        <div className="space-y-2">
          {draft.controls.map((c, idx) => (
            <div key={idx} className="grid grid-cols-2 gap-2 rounded-xl border border-border p-2 dark:border-border-dark sm:grid-cols-7">
              <TextInput ariaLabel="Parameter key" value={c.key} onChange={(v) => patchControl(idx, { key: v })} placeholder="key" />
              <TextInput ariaLabel="Parameter label" value={c.label} onChange={(v) => patchControl(idx, { label: v })} placeholder="label" />
              <TextInput ariaLabel="Unit" value={c.unit} onChange={(v) => patchControl(idx, { unit: v })} placeholder="unit" />
              <NumberInput ariaLabel="Minimum" value={c.min} onChange={(v) => patchControl(idx, { min: v })} placeholder="min" />
              <NumberInput ariaLabel="Maximum" value={c.max} onChange={(v) => patchControl(idx, { max: v })} placeholder="max" />
              <NumberInput ariaLabel="Step" value={c.step} onChange={(v) => patchControl(idx, { step: v })} placeholder="step" />
              <div className="flex items-center gap-1">
                <NumberInput ariaLabel="Default value" value={c.value} onChange={(v) => patchControl(idx, { value: v })} placeholder="default" />
                <IconBtn label="Remove parameter" onClick={() => removeControl(idx)} />
              </div>
            </div>
          ))}
          <AddBtn label="Add parameter" onClick={addControl} />
        </div>
      </Section>

      {/* state variables */}
      <Section title="State variables" hint="What changes over time. Initial value is a number or expression over parameters.">
        <div className="space-y-2">
          {draft.vars.map((v, idx) => (
            <div key={idx} className="grid grid-cols-2 gap-2 rounded-xl border border-border p-2 dark:border-border-dark sm:grid-cols-5">
              <TextInput ariaLabel="Variable key" value={v.key} onChange={(x) => patchVar(idx, { key: x })} placeholder="key" />
              <TextInput ariaLabel="Variable label" value={v.label} onChange={(x) => patchVar(idx, { label: x })} placeholder="label" />
              <TextInput ariaLabel="Variable unit" value={v.unit} onChange={(x) => patchVar(idx, { unit: x })} placeholder="unit" />
              <TextInput ariaLabel="Initial value" value={v.initial} onChange={(x) => patchVar(idx, { initial: x })} placeholder="initial" />
              <div className="flex items-center justify-end">
                <IconBtn label="Remove variable" onClick={() => removeVar(idx)} />
              </div>
            </div>
          ))}
          <AddBtn label="Add variable" onClick={addVar} />
        </div>
      </Section>

      {/* equations */}
      <Section title="Equations · d(variable)/dt" hint="One safe-math expression per variable. Unknown names and functions are flagged below.">
        <div className="space-y-2">
          {draft.vars.map((v) => (
            <label key={v.key} className="block space-y-1">
              <span className="font-mono text-xs text-ink-muted dark:text-ink-dark-muted">d{v.key || '?'}/dt =</span>
              <TextInput
                ariaLabel={`Rate of change for ${v.key || 'variable'}`}
                value={draft.updates.find((u) => u.key === v.key)?.expression ?? ''}
                onChange={(x) => setUpdate(v.key, x)}
                placeholder="expression, e.g. −k*x + F/m"
                mono
              />
            </label>
          ))}
        </div>
        <ScopeHint names={scopeNames} />
      </Section>

      {/* outputs */}
      <Section title="Outputs (optional readings)" hint="Extra numbers computed live from state and parameters.">
        <div className="space-y-2">
          {draft.outputs.map((o, idx) => (
            <div key={idx} className="grid grid-cols-1 gap-2 rounded-xl border border-border p-2 dark:border-border-dark sm:grid-cols-[1fr_1.4fr_auto]">
              <TextInput ariaLabel="Output label" value={o.label} onChange={(x) => patchOutput(idx, { label: x })} placeholder="label" />
              <TextInput ariaLabel="Output expression" value={o.expression} onChange={(x) => patchOutput(idx, { expression: x })} placeholder="expression" mono />
              <IconBtn label="Remove output" onClick={() => setDraft((d) => ({ ...d, outputs: d.outputs.filter((_, i) => i !== idx) }))} />
            </div>
          ))}
          <AddBtn label="Add output" onClick={() => setDraft((d) => ({ ...d, outputs: [...d.outputs, { label: 'Output', expression: '0' }] }))} />
        </div>
      </Section>

      {/* validation */}
      {errors.length > 0 && (
        <div className="rounded-xl border border-danger/40 bg-danger/5 p-3 text-xs text-danger">
          <div className="mb-1 font-semibold">Fix before saving:</div>
          <ul className="list-disc space-y-0.5 pl-4">
            {errors.map((e, i) => (
              <li key={i}>{e}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="flex items-center justify-end gap-2">
        <Button variant="ghost" size="sm" onClick={onCancel}>Cancel</Button>
        <Button variant="primary" size="sm" disabled={errors.length > 0} onClick={save}>Save scenario</Button>
      </div>
    </div>
  )
}

/* ------------------------------ small pieces ---------------------------- */

function Section({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <section className="space-y-2">
      <div>
        <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-faint">{title}</h3>
        {hint && <p className="mt-0.5 text-[11px] text-ink-muted dark:text-ink-dark-muted">{hint}</p>}
      </div>
      {children}
    </section>
  )
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block space-y-1">
      <span className="text-xs text-ink dark:text-ink-dark">{label}</span>
      {children}
    </label>
  )
}

const inputCls =
  'w-full rounded-lg border border-border bg-transparent px-2 py-1 text-xs text-ink outline-none focus:border-brand-600 dark:border-border-dark dark:text-ink-dark'

function TextInput({
  value,
  onChange,
  placeholder,
  ariaLabel,
  mono,
}: {
  value: string
  onChange: (v: string) => void
  placeholder?: string
  ariaLabel?: string
  mono?: boolean
}) {
  return (
    <input
      type="text"
      value={value}
      placeholder={placeholder}
      aria-label={ariaLabel}
      onChange={(e) => onChange(e.target.value)}
      className={cn(inputCls, mono && 'font-mono')}
    />
  )
}

function TextArea({ value, onChange, rows, placeholder }: { value: string; onChange: (v: string) => void; rows?: number; placeholder?: string }) {
  return (
    <textarea
      value={value}
      rows={rows ?? 2}
      placeholder={placeholder}
      onChange={(e) => onChange(e.target.value)}
      className={cn(inputCls, 'resize-y')}
    />
  )
}

function NumberInput({
  value,
  onChange,
  placeholder,
  ariaLabel,
}: {
  value: number
  onChange: (v: number) => void
  placeholder?: string
  ariaLabel?: string
}) {
  return (
    <input
      type="number"
      value={Number.isFinite(value) ? value : ''}
      placeholder={placeholder}
      aria-label={ariaLabel}
      onChange={(e) => {
        const n = e.target.value === '' ? 0 : Number(e.target.value)
        onChange(Number.isFinite(n) ? n : 0)
      }}
      className={inputCls}
    />
  )
}

function AddBtn({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex items-center gap-1 rounded-lg border border-border px-2 py-1 text-xs text-ink-muted hover:bg-surface-raised dark:border-border-dark dark:text-ink-dark-muted dark:hover:bg-surface-dark-raised"
    >
      <Plus className="h-3.5 w-3.5" /> {label}
    </button>
  )
}

function IconBtn({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-ink-muted hover:bg-danger/10 hover:text-danger"
    >
      <Trash2 className="h-3.5 w-3.5" />
    </button>
  )
}

function ScopeHint({ names }: { names: string[] }) {
  return (
    <details className="text-[11px] text-ink-muted dark:text-ink-dark-muted">
      <summary className="cursor-pointer select-none">What can I use in expressions?</summary>
      <div className="mt-1 space-y-1">
        <div>
          <span className="font-semibold">Names in scope:</span> <span className="font-mono">{names.join(', ')}</span>
        </div>
        <div>
          <span className="font-semibold">Functions:</span> <span className="font-mono">{EXPR_FUNCTIONS.join(', ')}</span>
        </div>
        <div>
          Operators: + − * / % ^ (or **), parentheses, comparisons (&lt; ≤ &gt; ≥ == != → 1/0), and/or/not, if(cond, a, b). Constants PI, E, TAU, g, π. Unicode math symbols (− × ÷ ≤ ≥ ≠ π) are accepted.
        </div>
      </div>
    </details>
  )
}

function uniqueKey(base: string, taken: string[]): string {
  if (!taken.includes(base)) return base
  let i = 2
  while (taken.includes(`${base}${i}`)) i++
  return `${base}${i}`
}
