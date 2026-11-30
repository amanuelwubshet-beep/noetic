import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { Check, ChevronDown } from 'lucide-react'
import { cn } from '../lib/cn'

export interface SelectOption {
  value: string
  label: string
  hint?: string
  disabled?: boolean
}

/**
 * The app's dropdown. It replaces the browser's native list so it matches the rest
 * of the app: same surfaces, borders, text and highlight colour in light and dark mode.
 */
export function Select({
  value,
  options,
  onChange,
  placeholder = 'Choose…',
  disabled = false,
  ariaLabel,
  className,
  size = 'md',
}: {
  value: string
  options: SelectOption[]
  onChange: (value: string) => void
  placeholder?: string
  disabled?: boolean
  ariaLabel?: string
  className?: string
  size?: 'sm' | 'md'
}) {
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(-1)
  const root = useRef<HTMLDivElement>(null)
  const selected = useMemo(() => options.find((o) => o.value === value) ?? null, [options, value])

  // Close on a click outside, or on Escape.
  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  function toggle() {
    if (disabled) return
    setOpen((o) => {
      if (!o) setActive(Math.max(0, options.findIndex((x) => x.value === value)))
      return !o
    })
  }

  function pick(o: SelectOption) {
    if (o.disabled) return
    onChange(o.value)
    setOpen(false)
  }

  function onKeyDown(e: KeyboardEvent<HTMLButtonElement>) {
    if (disabled) return
    if (!open && (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault()
      toggle()
      return
    }
    if (!open) return
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      const step = e.key === 'ArrowDown' ? 1 : -1
      setActive((a) => {
        let i = a
        for (let n = 0; n < options.length; n++) {
          i = (i + step + options.length) % options.length
          if (!options[i].disabled) return i
        }
        return a
      })
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      const o = options[active]
      if (o) pick(o)
    }
  }

  const pad = size === 'sm' ? 'h-8 px-2.5 text-xs' : 'h-10 px-3 text-sm'

  return (
    <div ref={root} className={cn('relative min-w-0', className)}>
      <button
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        disabled={disabled}
        onClick={toggle}
        onKeyDown={onKeyDown}
        className={cn(
          'flex w-full items-center justify-between gap-2 rounded-xl border border-border bg-surface-raised text-left text-ink outline-none transition-colors',
          'hover:border-brand-400 focus-visible:border-brand-500 disabled:opacity-50',
          'dark:border-border-dark dark:bg-surface-dark-raised dark:text-ink-dark',
          open && 'border-brand-500 ring-2 ring-brand-500/20',
          pad,
        )}
      >
        <span className={cn('truncate', !selected && 'text-ink-faint')}>{selected ? selected.label : placeholder}</span>
        <ChevronDown className={cn('h-4 w-4 shrink-0 text-ink-muted transition-transform', open && 'rotate-180')} />
      </button>

      {open && (
        <ul
          role="listbox"
          className="absolute left-0 right-0 z-50 mt-1.5 max-h-72 overflow-y-auto rounded-xl border border-border bg-surface-raised p-1 shadow-xl dark:border-border-dark dark:bg-surface-dark-raised"
        >
          {options.length === 0 && <li className="px-3 py-2 text-xs text-ink-faint">Nothing to choose.</li>}
          {options.map((o, i) => {
            const isSel = o.value === value
            return (
              <li
                key={o.value}
                role="option"
                aria-selected={isSel}
                aria-disabled={o.disabled}
                onMouseEnter={() => setActive(i)}
                onMouseDown={(e) => {
                  e.preventDefault()
                  pick(o)
                }}
                className={cn(
                  'flex cursor-pointer items-center justify-between gap-3 rounded-lg px-3 py-2',
                  size === 'sm' ? 'text-xs' : 'text-sm',
                  o.disabled && 'cursor-not-allowed opacity-40',
                  i === active && !o.disabled && 'bg-brand-50 dark:bg-brand-500/15',
                  isSel && 'font-medium text-brand-700 dark:text-brand-300',
                  !isSel && 'text-ink dark:text-ink-dark',
                )}
              >
                <span className="min-w-0">
                  <span className="block truncate">{o.label}</span>
                  {o.hint && <span className="block truncate text-[11px] text-ink-faint">{o.hint}</span>}
                </span>
                {isSel && <Check className="h-4 w-4 shrink-0 text-brand-600 dark:text-brand-300" />}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
