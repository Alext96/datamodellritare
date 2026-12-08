import { cn } from '@/lib/utils'

/** Knappgrupp där ett alternativ är valt. */
export function Segmented<T extends string>({ value, onChange, options, label, className }: {
  value: T; onChange: (v: T) => void; options: { value: T; label: string }[]; label: string; className?: string
}) {
  return (
    <div role="group" aria-label={label} className={cn('inline-flex h-8 overflow-hidden rounded-md border border-input bg-card shadow-xs', className)}>
      {options.map((o, i) => (
        <button key={o.value} type="button" aria-pressed={value === o.value} onClick={() => onChange(o.value)}
          className={cn('px-3 text-[13px] outline-none focus-visible:ring-[3px] focus-visible:ring-ring/40', i > 0 && 'border-l border-input',
            value === o.value ? 'bg-primary text-primary-foreground' : 'hover:bg-accent')}>
          {o.label}
        </button>
      ))}
    </div>
  )
}
