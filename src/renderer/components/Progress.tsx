import type { ReactNode } from 'react'
import { cn } from '../lib/cn'

/**
 * Full-circle progress: a 360° ring with the percentage inside.
 * `value` is the filled portion, 0..1.
 */
export function ProgressBar({
  value,
  className,
  tone = 'brand',
  size = 40,
  stroke = 4,
}: {
  /** 0..1 */
  value: number
  className?: string
  tone?: 'brand' | 'success' | 'warning' | 'danger'
  /** Ring diameter in px. */
  size?: number
  /** Ring thickness in px. */
  stroke?: number
}) {
  const pct = Math.max(0, Math.min(1, value))
  const r = (size - stroke) / 2
  const circumference = 2 * Math.PI * r
  const tones = {
    brand: 'stroke-brand-500',
    success: 'stroke-success',
    warning: 'stroke-warning',
    danger: 'stroke-danger',
  }

  return (
    <div
      className={cn('relative inline-flex items-center justify-center', className)}
      style={{ width: size, height: size }}
      role="progressbar"
      aria-valuenow={Math.round(pct * 100)}
      aria-valuemin={0}
      aria-valuemax={100}
    >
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
          className={cn('transition-[stroke-dashoffset] duration-500', tones[tone])}
        />
      </svg>
      <span className="absolute text-[10px] font-semibold tabular-nums text-ink dark:text-ink-dark">
        {Math.round(pct * 100)}%
      </span>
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

/**
 * Half-circle (semi-circle) stat: a 180° gauge arc with a value inside.
 * `pct` is the filled portion, 0..1; `value` is what reads inside the arc.
 */
export function SemiCircleStat({
  label,
  value,
  pct,
  hint,
  size = 220,
  stroke = 16,
}: {
  label: string
  value: ReactNode
  /** 0..1 filled portion of the half-circle. */
  pct: number
  hint?: string
  size?: number
  stroke?: number
}) {
  const clamped = Math.max(0, Math.min(1, pct))
  const r = (size - stroke) / 2
  const cx = size / 2
  const cy = size / 2
  const height = size / 2 + stroke
  // Upper half-circle, left point -> right point.
  const arc = `M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`
  const half = Math.PI * r

  return (
    <div className="flex flex-col items-center" style={{ width: size }}>
      <div className="relative" style={{ width: size, height }}>
        <svg width={size} height={height} viewBox={`0 0 ${size} ${height}`} role="img" aria-label={`${label}: ${Math.round(clamped * 100)}%`}>
          <path
            d={arc}
            fill="none"
            strokeWidth={stroke}
            strokeLinecap="round"
            className="stroke-surface-raised dark:stroke-surface-dark-raised"
          />
          <path
            d={arc}
            fill="none"
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={half}
            strokeDashoffset={half * (1 - clamped)}
            className="stroke-brand-500 transition-[stroke-dashoffset] duration-700"
          />
        </svg>
        <div className="absolute inset-x-0 bottom-1 flex justify-center">
          <div className="text-2xl font-semibold tabular-nums text-ink dark:text-ink-dark">{value}</div>
        </div>
      </div>
      <div className="mt-1 text-[11px] font-medium uppercase tracking-wide text-ink-faint dark:text-ink-dark-faint">
        {label}
      </div>
      {hint && <div className="mt-0.5 text-center text-xs text-ink-muted dark:text-ink-dark-muted">{hint}</div>}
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
    <div className="card-surface flex items-start gap-2 p-4">
      {icon && (
        <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-600 dark:bg-brand-500/15 dark:text-brand-300">
          {icon}
        </div>
      )}
      <div className="min-w-0">
        <div className="text-[11px] font-medium uppercase tracking-wide text-ink-faint dark:text-ink-dark-faint">
          {label}
        </div>
        <div className="mt-1 truncate text-xl font-semibold text-ink dark:text-ink-dark">{value}</div>
        {hint && <div className="mt-1 truncate text-xs text-ink-muted dark:text-ink-dark-muted">{hint}</div>}
      </div>
    </div>
  )
}
