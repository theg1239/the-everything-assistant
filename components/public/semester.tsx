import { daysOff, keyDates } from '@/lib/data/academic-calendar'
import { dayMs, indiaDay } from '@/lib/campus/time'

type Kind = 'exam' | 'off' | 'event'
type Entry = { name: string; from: string; to: string; kind: Kind }

const kindOf = (name: string): Kind =>
  /CAT|FAT/.test(name) ? 'exam' : /vacation|holiday/.test(name) ? 'off' : 'event'
const entries: Entry[] = [
  ...keyDates.map(date => ({ ...date, kind: kindOf(date.name) })),
  ...daysOff.map(date => ({ ...date, kind: 'off' as const })),
].sort((a, b) => a.from.localeCompare(b.from))

const at = (day: string) => Date.parse(day)
const show = (day: string, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', ...options }).format(at(day)).toLowerCase()

/** The exam under way or the next one, and how many days away it is. */
export function nextExam(now: Date) {
  const today = indiaDay(now)
  const exam = entries.find(entry => entry.kind === 'exam' && entry.to >= today)
  return exam && { ...exam, days: Math.max(0, (at(exam.from) - at(today)) / dayMs) }
}

const mark: Record<Kind, string> = {
  exam: 'border-primary bg-primary font-medium text-primary-foreground',
  off: 'border-secondary bg-secondary text-foreground',
  event: 'border-y border-edge text-foreground',
}

function Month({ month, today }: { month: string; today: string }) {
  const start = new Date(at(month + '-01'))
  const length = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 0)).getUTCDate()
  const lead = (start.getUTCDay() + 6) % 7
  return (
    <div>
      <h2 className="mb-2 pl-2 text-[.9375rem] font-medium">
        {show(month + '-01', { month: 'long' })}
      </h2>
      <div className="grid grid-cols-7 gap-y-1 text-center text-[.8125rem] tabular-nums text-muted-foreground">
        {Array.from({ length }, (_, i) => {
          const day = `${month}-${String(i + 1).padStart(2, '0')}`
          const entry = entries.find(({ from, to }) => day >= from && day <= to)
          const weekday = (lead + i) % 7
          const opens = entry && (entry.from === day || weekday === 0 || i === 0)
          const closes = entry && (entry.to === day || weekday === 6 || i === length - 1)
          return (
            <span
              key={day}
              title={entry?.name}
              style={i ? undefined : { gridColumnStart: lead + 1 }}
              className={[
                'grid h-8 place-items-center',
                entry ? mark[entry.kind] : '',
                opens ? 'rounded-l-full border-l' : '',
                closes ? 'rounded-r-full border-r' : '',
                day < today ? 'opacity-40' : '',
                day === today ? 'underline decoration-2 underline-offset-4' : '',
              ].join(' ')}
            >
              {i + 1}
            </span>
          )
        })}
      </div>
    </div>
  )
}

/** What is left of the semester: the next exam, the months, then every date. */
export function Semester({ now }: { now: Date }) {
  const today = indiaDay(now)
  const left = entries.filter(entry => entry.to >= today)
  const exam = nextExam(now)
  const months = [...new Set(entries.flatMap(({ from, to }) => [from, to]))]
    .map(day => day.slice(0, 7))
    .filter((month, i, all) => month >= today.slice(0, 7) && all.indexOf(month) === i)
    .slice(-4)
  if (!left.length)
    return <p className="py-10 text-center text-muted-foreground">the next calendar isn’t out yet</p>
  return (
    <>
      {exam && (
        <p className="mb-9 flex items-end gap-4">
          <span className="text-[clamp(4.5rem,11vw,7.5rem)] font-light leading-[.8] tracking-[-0.06em] tabular-nums">
            {exam.days}
          </span>
          <span className="text-xl leading-snug">
            {exam.days === 1 ? 'day' : 'days'} to
            <br />
            {exam.name.replace(' begins', '')}
          </span>
        </p>
      )}
      <div className="grid gap-x-10 gap-y-7 sm:grid-cols-2">
        {months.map(month => (
          <Month key={month} month={month} today={today} />
        ))}
      </div>
      <dl className="mt-8 divide-y divide-border border-t">
        {left.map(({ name, from, to, kind }) => (
          <div key={name} className="flex min-h-12 items-center gap-3 py-2">
            <span aria-hidden className={'size-2.5 shrink-0 rounded-full ' + (kind === 'event' ? 'border border-muted-foreground' : kind === 'off' ? 'bg-muted-foreground/50' : 'bg-primary')} />
            <dt className={'flex-1 ' + (kind === 'exam' ? 'font-medium' : '')}>{name}</dt>
            <dd className="text-right tabular-nums text-muted-foreground">
              {from === to
                ? show(from, { weekday: 'short', day: 'numeric', month: 'short' })
                : `${show(from, { day: 'numeric', month: from.slice(0, 7) === to.slice(0, 7) ? undefined : 'short' })} to ${show(to, { day: 'numeric', month: 'short' })}`}
            </dd>
          </div>
        ))}
      </dl>
    </>
  )
}
