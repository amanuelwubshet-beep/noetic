import type { ReactNode } from 'react'
import { ChevronRight } from 'lucide-react'
import { cn } from '../lib/cn'

/** A full-width row used for every choice in Library, Books and Study. */
export function OptionBar({
  title,
  meta,
  icon,
  active = false,
  disabled = false,
  onClick,
}: {
  title: string
  meta?: string
  icon?: ReactNode
  active?: boolean
  disabled?: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={cn(
        'flex w-full items-center gap-2 rounded-2xl border px-4 py-3 text-left transition-colors',
        'disabled:cursor-not-allowed disabled:opacity-50',
        active
          ? 'border-brand-300 bg-brand-50 dark:border-brand-500/40 dark:bg-brand-500/10'
          : 'border-border bg-surface-raised hover:bg-brand-50/60 dark:border-border-dark dark:bg-surface-dark-raised dark:hover:bg-brand-500/5',
      )}
    >
      {icon && <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300">{icon}</span>}
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium text-ink dark:text-ink-dark">{title}</span>
        {meta && <span className="block truncate text-xs text-ink-muted dark:text-ink-dark-muted">{meta}</span>}
      </span>
      <ChevronRight className="h-4 w-4 shrink-0 text-ink-muted dark:text-ink-dark-muted" />
    </button>
  )
}
