import type { GuideBlock } from '@/lib/guides'

type Of<T extends GuideBlock['type']> = Extract<GuideBlock, { type: T }>

const panel = 'rounded-[24px] bg-background p-5 shadow-lift sm:p-7'
const shades = [100, 82, 66, 50, 36, 24]
const shade = (step: number) => `hsl(var(--primary) / ${(shades[step] ?? 20) / 100})`

export function Points({ items }: Omit<Of<'points'>, 'type'>) {
  return (
    <ul aria-label="grade points" className="grid grid-cols-6 gap-1.5 sm:gap-2.5">
      {items.map(([grade, points], i) => (
        <li key={grade} className="text-center">
          <span
            style={{ background: shade(i) }}
            className={
              'grid h-16 place-items-center rounded-2xl text-[1.75rem] font-light sm:h-20 sm:text-[2.25rem] ' +
              (i < 3 ? 'text-primary-foreground' : 'text-foreground')
            }
          >
            {grade}
          </span>
          <span className="mt-2 block tabular-nums text-muted-foreground">{points}</span>
        </li>
      ))}
    </ul>
  )
}

const bands = [
  ['E', -2, -1.5],
  ['D', -1.5, -1],
  ['C', -1, -0.5],
  ['B', -0.5, 0.5],
  ['A', 0.5, 1.5],
  ['S', 1.5, 2.7],
] as const
const [width, height] = [640, 210]
const left = (sd: number) => +(((sd + 2.7) / 5.4) * width).toFixed(1)
const top = (sd: number) => +(height - Math.exp((-sd * sd) / 2) * (height - 24)).toFixed(1)
const under = (from: number, to: number) => {
  const steps = Array.from({ length: 13 }, (_, i) => from + ((to - from) * i) / 12)
  return `M${left(from)} ${height}L${steps.map(sd => `${left(sd)} ${top(sd)}`).join('L')}L${left(to)} ${height}Z`
}

export function Curve() {
  return (
    <figure className={panel}>
      <svg
        viewBox={`0 0 ${width} ${height + 34}`}
        role="img"
        aria-label="a class’s marks as a bell curve. B sits around the mean, A and S to the right, C, D and E to the left."
        className="block h-auto w-full overflow-visible"
      >
        <path d={under(-2.7, -2)} fill="hsl(var(--edge))" />
        {bands.map(([grade, from, to], i) => (
          <path
            key={grade}
            d={under(from, to)}
            fill={shade(5 - i)}
            stroke="hsl(var(--background))"
            strokeWidth={2}
          />
        ))}
        {bands.map(([grade, from, to]) => {
          const at = grade === 'S' ? 1.86 : (from + to) / 2
          const inside = grade === 'B' || grade === 'A'
          return (
            <text
              key={grade}
              x={left(at)}
              y={inside ? height - 18 : top(at) - 12}
              textAnchor="middle"
              fontSize={inside ? 34 : 24}
              fontWeight={300}
              fill={grade === 'A' ? 'hsl(var(--primary-foreground))' : 'hsl(var(--foreground))'}
            >
              {grade}
            </text>
          )
        })}
        {(
          [
            [-1.5, '−1.5 sd'],
            [-0.5, '−0.5'],
            [0.5, '+0.5'],
            [1.5, '+1.5 sd'],
          ] as const
        ).map(([sd, label]) => (
          <text
            key={sd}
            x={left(sd)}
            y={height + 26}
            textAnchor="middle"
            fontSize={17}
            fill="hsl(var(--muted-foreground))"
          >
            {label}
          </text>
        ))}
      </svg>
    </figure>
  )
}

export function Split({ parts }: Omit<Of<'split'>, 'type'>) {
  return (
    <ul className={panel + ' flex gap-1'}>
      {parts.map(([name, share, note], i) => (
        <li key={name} style={{ flex: `${share} 1 0` }} className="min-w-0">
          <span className="block text-[clamp(1.375rem,5vw,2.25rem)] font-light tracking-[-0.04em] tabular-nums">
            {share}
            <span className="text-[.6em]">%</span>
          </span>
          <span
            aria-hidden
            style={{ background: shade(3 - i) }}
            className="my-3 block h-12 rounded-lg sm:h-16"
          />
          <span className="block text-[.9375rem]">{name}</span>
          <span className="block text-pretty text-[.8125rem] leading-snug text-muted-foreground">
            {note}
          </span>
        </li>
      ))}
    </ul>
  )
}

const number = new Intl.NumberFormat('en-IN')

export function Bars({ rows }: Omit<Of<'bars'>, 'type'>) {
  const most = Math.max(...rows.map(([, , of]) => of))
  return (
    <ul className={panel + ' grid gap-6'}>
      {rows.map(([label, value, of, note]) => (
        <li key={label}>
          <span className="flex items-baseline gap-3 tabular-nums">
            <span className="text-[1.5rem] font-light tracking-[-0.03em]">{note}</span>
            <span className="text-[.9375rem] text-muted-foreground">
              {number.format(value)} of {number.format(of)}
            </span>
            <span className="ml-auto text-[.9375rem] text-muted-foreground">{label}</span>
          </span>
          <span
            aria-hidden
            style={{ width: (of / most) * 100 + '%' }}
            className="mt-2 block h-4 overflow-hidden rounded-md bg-edge"
          >
            <span
              style={{ width: (value / of) * 100 + '%' }}
              className="block h-full rounded-r-[4px] bg-primary"
            />
          </span>
        </li>
      ))}
    </ul>
  )
}

const hours = [18, 19, 20, 21, 22, 23]
const across = (hour: number) => ((hour - 18) / 6) * 100 + '%'

export function Evening({ rows }: Omit<Of<'evening'>, 'type'>) {
  return (
    <div className={panel}>
      <ul className="grid gap-4">
        {rows.map(([label, text, from, to]) => (
          <li key={label}>
            <span className="flex justify-between gap-3 text-[.9375rem]">
              <span>{label}</span>
              <span className="tabular-nums text-muted-foreground">{text}</span>
            </span>
            <span aria-hidden className="relative mt-1.5 block h-5 rounded-md bg-well">
              <span
                style={{ left: across(from), width: ((to - from) / 6) * 100 + '%' }}
                className="absolute inset-y-0 rounded-md bg-primary"
              />
            </span>
          </li>
        ))}
      </ul>
      <div
        aria-hidden
        className="relative mt-3 h-5 text-[.8125rem] tabular-nums text-muted-foreground"
      >
        {hours.map(hour => (
          <span key={hour} style={{ left: across(hour) }} className="absolute">
            {hour - 12} pm
          </span>
        ))}
      </div>
    </div>
  )
}

export function Days({ month, days }: Omit<Of<'days'>, 'type'>) {
  return (
    <figure className={panel}>
      <figcaption className="text-muted-foreground">{month}</figcaption>
      <ul className="mt-3 grid grid-cols-4 gap-2">
        {days.map(([weekday, date]) => (
          <li
            key={date}
            className="rounded-2xl bg-primary px-1 py-4 text-center text-primary-foreground sm:py-6"
          >
            <span className="block text-[clamp(2.25rem,9vw,4rem)] font-light leading-none tracking-[-0.05em] tabular-nums">
              {date}
            </span>
            <span className="mt-2 block text-[.9375rem]">{weekday}</span>
          </li>
        ))}
      </ul>
    </figure>
  )
}
