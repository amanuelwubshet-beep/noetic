export function DeveloperCredit({ className = '' }: { className?: string }) {
  return (
    <div
      className={`inline-flex items-center gap-2 rounded-full border border-border bg-surface px-3 py-1 text-[11px] text-ink-muted dark:border-border-dark dark:bg-surface-dark-raised dark:text-ink-dark-muted ${className}`}
    >
      <span className="grid h-5 w-5 place-items-center rounded-full bg-brand-500 text-[10px] font-bold text-white">A</span>
      <span>
        Developed by <span className="font-semibold text-ink dark:text-ink-dark">ATC</span>
      </span>
    </div>
  )
}
