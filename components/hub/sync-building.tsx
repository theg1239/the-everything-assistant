import { askWait } from '@/lib/campus/pace'
import { CAMPUS_PARTS, type CampusPart, type CampusState } from '@/lib/campus/types'
import { age } from './use-campus'

const names: Partial<Record<CampusPart, string>> = {
  da: 'assignments',
  'library-dues': 'library dues',
  calendar: 'days off',
  lectures: 'course topics',
}

const count = (n: number, one: string, many = one + 's') => `${n} ${n === 1 ? one : many}`

const found: Record<CampusPart, (state: CampusState) => string> = {
  timetable: s => s.classes.length + ' a week',
  attendance: s => {
    const rates = s.courses.flatMap(course => course.attendance?.percent ?? [])
    return rates.length ? `${Math.round(Math.min(...rates))}% lowest` : 'none yet'
  },
  da: s => {
    const pending = new Set(s.deadlines.filter(item => !item.done).map(item => item.course))
    return pending.size ? count(pending.size, 'course') + ' due' : 'none due'
  },
  exams: s => (s.exams.length ? count(s.exams.length, 'exam') : 'not out yet'),
  marks: s => {
    const total = s.courses.reduce((sum, course) => sum + course.marks.length, 0)
    return total ? count(total, 'mark') : 'not out yet'
  },
  profile: () => 'saved',
  cgpa: s => (s.cgpa === undefined ? 'none yet' : s.cgpa.toFixed(2)),
  'library-dues': s => (s.dues ? `₹${s.dues}` : 'nothing due'),
  leave: s => (s.leave?.length ? count(s.leave.length, 'request') : 'none'),
  lectures: s => (s.lectures.length ? count(s.lectures.length, 'topic') : 'none yet'),
  messages: s => (s.messages.length ? count(s.messages.length, 'message') : 'none'),
  calendar: s => (s.daysOff.length ? count(s.daysOff.length, 'day') : 'none listed'),
}

export function SyncBuilding({
  state,
  reading,
  now,
}: {
  state: CampusState
  reading: ReadonlySet<CampusPart>
  now: number
}) {
  const { parts, visitedAt } = state.sync
  const wait = Math.ceil(
    askWait(
      visitedAt,
      Object.values(parts).some(part => part.error),
      now
    ) / 60_000
  )
  const oldest = Object.values(parts)
    .flatMap(({ syncedAt }) => syncedAt ?? [])
    .sort()[0]
  return (
    <div className="sync-building">
      <i aria-hidden className="roof" />
      <ul>
        {CAMPUS_PARTS.map(part => {
          const { syncedAt, error } = parts[part]
          const look = reading.has(part) ? 'reading' : error ? 'failed' : syncedAt ? 'lit' : 'dark'
          return (
            <li key={part} data-look={look}>
              <span>{names[part] ?? part}</span>
              <b>
                {look === 'reading'
                  ? 'reading'
                  : syncedAt
                    ? found[part](state)
                    : error
                      ? 'could not read'
                      : part === 'lectures'
                        ? 'read overnight'
                        : 'not read yet'}
              </b>
              {error && syncedAt && look !== 'reading' && <small>from {age(syncedAt, now)}</small>}
            </li>
          )
        })}
      </ul>
      <p aria-live="polite">
        {reading.size
          ? `reading ${count(reading.size, 'record')}`
          : visitedAt
            ? `${oldest ? `records from ${age(oldest, now)}, ` : ''}VTOP opened ${age(visitedAt, now)}`
            : 'VTOP not checked yet'}
        {!reading.size && wait > 0 && `. refresh again in ${wait} min`}
      </p>
    </div>
  )
}
