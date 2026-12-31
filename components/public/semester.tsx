import { semesterDates, tentative, type CampusDate } from '@/lib/data/academic-calendar'
import { dayMs, indiaDay } from '@/lib/campus/time'
import { inWords } from './calendar-answers'

const at = (day: string) => Date.parse(day)
const show = (day: string, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', ...options }).format(at(day)).toLowerCase()

const labels = {
  exam: 'exam',
  off: 'holiday',
  event: 'event',
  deadline: 'deadline',
  next: 'tentative',
}

export function nextExam(now: Date) {
  const today = indiaDay(now)
  const exam = semesterDates.find(entry => entry.kind === 'exam' && entry.to >= today)
  return exam && { ...exam, days: Math.max(0, (at(exam.from) - at(today)) / dayMs) }
}

const mark: Record<CampusDate['kind'], string> = {
  exam: 'border-primary bg-primary font-medium text-primary-foreground',
  off: 'border-secondary bg-secondary text-foreground',
  event: 'border-y border-edge text-foreground',
  deadline: 'border-y border-edge text-foreground',
}

function Month({ month, today }: { month: string; today: string }) {
  const start = new Date(at(month + '-01'))
  const length = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 0)).getUTCDate()
  const lead = (start.getUTCDay() + 6) % 7
  return (
    <div>
      <h2 className="mb-2 pl-2 text-[.9375rem] font-light">
        {show(month + '-01', { month: 'long' })}
      </h2>
      <div className="grid grid-cols-7 gap-y-1 text-center text-[.8125rem] tabular-nums text-muted-foreground">
        {[...'mtwtfss'].map((day, i) => (
          <span key={i} aria-hidden className="pb-1 text-xs">
            {day}
          </span>
        ))}
        {Array.from({ length }, (_, i) => {
          const day = `${month}-${String(i + 1).padStart(2, '0')}`
          const entry = semesterDates.find(({ from, to }) => day >= from && day <= to)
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

export function Semester({ now }: { now: Date }) {
  const today = indiaDay(now)
  const upcoming = [
    ...semesterDates.filter(entry => entry.to >= today),
    ...tentative
      .filter(term => term.from > today)
      .map(term => ({ ...term, kind: 'next' as const })),
  ]
  const exam = nextExam(now)
  const months = [...new Set(semesterDates.flatMap(({ from, to }) => [from, to]))]
    .map(day => day.slice(0, 7))
    .filter((month, i, all) => month >= today.slice(0, 7) && all.indexOf(month) === i)
    .slice(-4)
  if (!upcoming.length)
    return (
      <p className="py-10 text-center text-muted-foreground">the next calendar isn’t out yet</p>
    )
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
      {months.length > 0 && (
        <div className="grid gap-x-10 gap-y-7 sm:grid-cols-2">
          {months.map(month => (
            <Month key={month} month={month} today={today} />
          ))}
        </div>
      )}
      <dl className="mt-8 space-y-4">
        {upcoming.map(({ name, from, to, kind }) => (
          <div
            key={`${name}-${from}`}
            className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4"
          >
            <dt className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
              <span
                aria-hidden
                className={
                  'size-2 shrink-0 rounded-full ' +
                  (kind === 'next' || kind === 'event'
                    ? 'border border-muted-foreground'
                    : kind === 'off'
                      ? 'bg-muted-foreground/50'
                      : 'bg-primary')
                }
              />
              <span className={kind === 'exam' ? 'font-medium' : ''}>{name}</span>
              <span className="text-xs text-muted-foreground">{labels[kind]}</span>
            </dt>
            <dd className="pl-[1.125rem] text-sm tabular-nums text-muted-foreground sm:pl-0 sm:text-right">
              {inWords({ from, to })}
            </dd>
          </div>
        ))}
      </dl>
    </>
  )
}
