import { type ReactNode } from 'react'
import { AlertTriangle, CheckCircle2, Info, XCircle } from 'lucide-react'
import { cn } from '../lib/cn'
import { Swirling } from './Swirling'

type Tone = 'info' | 'success' | 'warning' | 'error'

const TONES: Record<Tone, { icon: ReactNode; ring: string; text: string }> = {
  info: {
    icon: <Info className="h-4 w-4" />,
    ring: 'border-brand-200 bg-brand-50/70 dark:border-brand-500/30 dark:bg-brand-500/10',
    text: 'text-brand-700 dark:text-brand-300',
  },
  success: {
    icon: <CheckCircle2 className="h-4 w-4" />,
    ring: 'border-success/30 bg-success/10 dark:border-success/30 dark:bg-success/10',
    text: 'text-success-dark dark:text-success',
  },
  warning: {
    icon: <AlertTriangle className="h-4 w-4" />,
    ring: 'border-warning/35 bg-warning/10',
    text: 'text-warning-dark dark:text-warning',
  },
  error: {
    icon: <XCircle className="h-4 w-4" />,
    ring: 'border-danger/35 bg-danger/10',
    text: 'text-danger dark:text-danger',
  },
}

export function Banner({
  tone = 'info',
  title,
  children,
  action,
  onDismiss,
  className,
}: {
  tone?: Tone
  title?: string
  children?: ReactNode
  action?: ReactNode
  onDismiss?: () => void
  className?: string
}) {
  const t = TONES[tone]

  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={cn(
        'flex items-start gap-3 rounded-xl border px-4 py-3 text-sm',
        t.ring,
        className,
      )}
    >
      <span className={cn('mt-0.5 shrink-0', t.text)}>{t.icon}</span>
      <div className="min-w-0 flex-1">
        {title && <div className={cn('font-semibold', t.text)}>{title}</div>}
        {children && (
          <div className="text-ink-muted dark:text-ink-dark-muted">{children}</div>
        )}
      </div>
      {action}
      {onDismiss && (
        <button
          onClick={onDismiss}
          className="shrink-0 rounded-md p-1 text-ink-faint transition-colors hover:bg-black/5 hover:text-ink dark:hover:bg-surface dark:hover:text-ink-dark"
          aria-label="Dismiss"
        >
          <XCircle className="h-4 w-4" />
        </button>
      )}
    </div>
  )
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: ReactNode
  title: string
  description: string
  action?: ReactNode
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl px-6 py-16 text-center">
      <div className="mb-5 text-ink-faint">{icon}</div>
      <h3 className="text-lg font-semibold text-ink dark:text-ink-dark">{title}</h3>
      <p className="mt-1.5 max-w-sm text-sm text-ink-muted dark:text-ink-dark-muted">{description}</p>
      {action && <div className="mt-6">{action}</div>}
    </div>
  )
}

export function Spinner({ label }: { label?: string }) {
  return (
    <div className="flex items-center gap-2 text-sm text-ink-muted dark:text-ink-dark-muted">
      <Swirling className="h-5 w-5 text-brand-500 dark:text-brand-300" />
      {label}
    </div>
  )
}
