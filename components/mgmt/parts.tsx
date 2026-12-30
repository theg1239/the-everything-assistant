import type { ReactNode } from 'react'

export const card = 'rounded-[22px] bg-popover px-5 py-2 shadow-lift'

export function Block({
  title,
  note,
  children,
}: {
  title: string
  note?: string
  children: ReactNode
}) {
  return (
    <section className="mb-10">
      <h2 className="mb-3 text-xl font-light tracking-[-.02em]">
        {title}
        {note && (
          <span className="mt-0.5 block text-sm tracking-normal text-muted-foreground">{note}</span>
        )}
      </h2>
      {children}
    </section>
  )
}

export function Fact({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div className="flex min-h-11 items-center justify-between gap-4 py-1.5">
      <dt className="text-muted-foreground">{name}</dt>
      <dd className="min-w-0 text-right tabular-nums [overflow-wrap:anywhere]">{children}</dd>
    </div>
  )
}

export function Choice<Value extends string>({
  label,
  options,
  value,
  onChange,
  disabled,
}: {
  label: string
  options: readonly (readonly [Value, string])[]
  value: Value
  onChange: (value: Value) => void
  disabled?: boolean
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className="flex gap-1 rounded-2xl bg-well p-1 shadow-press"
    >
      {options.map(([id, name]) => (
        <button
          key={id}
          type="button"
          disabled={disabled}
          aria-pressed={id === value}
          onClick={() => onChange(id)}
          className="min-h-10 min-w-0 flex-1 rounded-xl px-3 text-[.9375rem] text-muted-foreground transition-colors duration-150 hover:text-foreground aria-pressed:bg-primary aria-pressed:text-primary-foreground"
        >
          {name}
        </button>
      ))}
    </div>
  )
}

const compact = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 })
const whole = new Intl.NumberFormat('en')
export const short = (value: number) => compact.format(value).toLowerCase()
export const full = (value: number) => whole.format(value)

const dayFormat = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  timeZone: 'Asia/Kolkata',
})
export const dayName = (day: string) =>
  dayFormat.format(new Date(day.length === 10 ? day + 'T00:00:00+05:30' : day)).toLowerCase()
