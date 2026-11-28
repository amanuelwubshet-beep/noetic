import type { ReactNode } from 'react'
import { cn } from '../lib/cn'

export function ProgressBar({
  value,
  className,
  tone = 'brand',
}: {
  /** 0..1 */
  value: number
  className?: string
  tone?: 'brand' | 'success' | 'warning' | 'danger'
}) {
  const pct = Math.max(0, Math.min(1, value)) * 100
  const tones = {
    brand: 'bg-brand-500',
    success: 'bg-success',
    warning: 'bg-warning',
    danger: 'bg-danger',
  }

  return (
    <div
      className={cn(
        'h-2 w-full overflow-hidden rounded-full bg-surface dark:bg-surface-dark-raised',
        className,
      )}
      role="progressbar"
      aria-valuenow={Math.round(pct)}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div
        className={cn('h-full rounded-full transition-all duration-500', tones[tone])}
        style={{ width: `${pct}%` }}
      />
    </div>
  )
}

export function ProgressRing({
  value,
  size = 56,
  stroke = 5,
  children,
}: {
  /** 0..1 */
  value: number
  size?: number
  stroke?: number
  children?: ReactNode
}) {
  const pct = Math.max(0, Math.min(1, value))
  const r = (size - stroke) / 2
  const circumference = 2 * Math.PI * r

  return (
    <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          strokeWidth={stroke}
          className="stroke-surface-raised dark:stroke-surface-dark-raised"
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - pct)}
          className="stroke-gradient-to-br stroke-brand-500 transition-[stroke-dashoffset] duration-700"
        />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center text-xs font-semibold">
        {children ?? `${Math.round(pct * 100)}%`}
      </div>
    </div>
  )
}

export function Stat({
  label,
  value,
  hint,
  icon,
}: {
  label: string
  value: ReactNode
  hint?: string
  icon?: ReactNode
}) {
  return (
    <div className="card-surface flex items-start gap-3 p-4">
      {icon && (
        <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-600 dark:bg-brand-500/15 dark:text-brand-300">
          {icon}
        </div>
      )}
      <div className="min-w-0">
        <div className="text-[11px] font-medium uppercase tracking-wide text-ink-faint dark:text-ink-dark-faint">
          {label}
        </div>
        <div className="mt-0.5 truncate text-xl font-semibold text-ink dark:text-ink-dark">{value}</div>
        {hint && <div className="mt-0.5 truncate text-xs text-ink-muted dark:text-ink-dark-muted">{hint}</div>}
      </div>
    </div>
  )
}
