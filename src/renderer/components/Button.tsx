import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { Swirling } from './Swirling'
import { cn } from '../lib/cn'

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'outline'
type Size = 'sm' | 'md' | 'lg'

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant
  size?: Size
  loading?: boolean
  icon?: ReactNode
}

const VARIANTS: Record<Variant, string> = {
  primary:
    'bg-brand-600 text-white hover:bg-brand-700 active:bg-brand-800',
  secondary:
    'bg-brand-50 text-brand-700 hover:bg-brand-100 dark:bg-brand-500/15 dark:text-brand-300 dark:hover:bg-brand-500/25',
  outline:
    'border border-border bg-transparent text-ink hover:bg-surface-raised dark:border-border-dark dark:text-ink-dark dark:hover:bg-surface-dark-raised',
  ghost:
    'bg-transparent text-ink-muted hover:bg-surface-raised hover:text-ink dark:text-ink-dark-muted dark:hover:bg-surface-dark-raised dark:hover:text-ink-dark',
  danger:
    'bg-danger text-white hover:brightness-95 active:brightness-90',
}

const SIZES: Record<Size, string> = {
  sm: 'h-8 px-3 text-[13px] gap-1.5 rounded-xl',
  md: 'h-10 px-4 text-sm gap-2 rounded-2xl',
  lg: 'h-12 px-6 text-[15px] gap-2.5 rounded-3xl',
}

export const Button = forwardRef<HTMLButtonElement, Props>(function Button(
  { variant = 'primary', size = 'md', loading, icon, children, className, disabled, ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      disabled={disabled || loading}
      className={cn(
        'inline-flex select-none items-center justify-center font-medium transition-all duration-150',
        'disabled:pointer-events-none disabled:opacity-50',
        VARIANTS[variant],
        SIZES[size],
        className,
      )}
      {...rest}
    >
      {loading ? <Swirling className="h-4 w-4" /> : icon}
      {children}
    </button>
  )
})
