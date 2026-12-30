/** A few options side by side, one of them on. */
export function Choice<T extends string>({
  label,
  of,
  value,
  onChange,
}: {
  label: string
  of: Record<T, string>
  value: T
  onChange: (value: T) => void
}) {
  return (
    <div role="group" aria-label={label} className="flex rounded-xl bg-well p-1 shadow-press">
      {(Object.keys(of) as T[]).map(key => (
        <button
          key={key}
          type="button"
          aria-pressed={key === value}
          onClick={() => onChange(key)}
          className="min-h-10 whitespace-nowrap rounded-lg px-3 text-sm text-muted-foreground transition-colors duration-150 hover:text-foreground aria-pressed:bg-popover aria-pressed:font-medium aria-pressed:text-foreground aria-pressed:shadow-lift"
        >
          {of[key]}
        </button>
      ))}
    </div>
  )
}
