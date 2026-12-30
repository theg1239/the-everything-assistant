import { ChevronRight, Clock3, RefreshCw } from 'lucide-react'
import { timeLabel, timestamp, today } from './schedule'
import type { PersonalHubState, HubVTOPCommand } from '@/types/hub'
import { primary } from '../settings/controls'

export const panels = {
  vtop: 'VTOP',
  papers: 'past papers',
  mess: 'mess menu',
  placements: 'placements',
  faculty: 'faculty',
  syllabi: 'syllabi',
}
export type Page = keyof typeof panels | 'briefing' | 'schedule'

function Building() {
  return (
    <svg
      viewBox="0 0 160 140"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.2"
      strokeLinejoin="round"
      className="pointer-events-none absolute bottom-0 right-0 w-[42%] max-w-[260px] text-primary md:w-2/5"
    >
      <path
        opacity=".55"
        d="M1 142v-37l41-12 16 6M9 105v36m11-39v40m11-45v46M0 114l41-12M0 125l41-12M0 136l41-12"
      />
      <path d="M42 145V45l73-33 52 21M115 12v130M39 48v-6l76-35 52 21M66 28v-5l30-14 10 3v4" />
      {Array.from({ length: 6 }, (_, j) => (
        <path
          key={j}
          d={`M42 ${54 + j * 17}L115 ${24 + j * 20}l52 ${18 - j * 3}M42 ${58 + j * 17}L115 ${29 + j * 20}l52 ${18 - j * 3}M${47 + j * 12} ${43 - j * 5.4}v106`}
        />
      ))}
      {Array.from({ length: 5 }, (_, j) => (
        <path key={j} d={`M${121 + j * 10} ${15 + j * 4}v132`} />
      ))}
      <path d="M45 84l66-19v14L45 96z" fill="currentColor" stroke="none" opacity=".28" />
    </svg>
  )
}

export function Dashboard({
  state,
  now,
  open,
  view,
  refresh,
  busy,
  link,
}: {
  state: PersonalHubState
  now: Date
  open: (page: Page) => void
  view: (command: HubVTOPCommand) => void
  refresh: () => void
  busy: boolean
  link: () => void
}) {
  const { day, current, next, lessons, agenda, schedule, stale, rate, available } = today(
    state.snapshots,
    now
  )
  const { isLinked } = state
  const synced = schedule && new Date(schedule.fetchedAt)
  const attendance = state.snapshots.find(item => item.command === 'attendance')
  const wait = next ? next.start - current : 0
  return (
    <>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-[1.75rem] font-semibold leading-tight tracking-[-.04em] md:text-[2rem]">
            today
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">{day}</p>
        </div>
        {isLinked && (
          <button
            className="flex min-h-[44px] items-center gap-2 text-sm font-medium"
            disabled={busy}
            aria-label="refresh schedule"
            onClick={refresh}
          >
            <RefreshCw size={15} className={busy ? 'motion-safe:animate-spin' : ''} />
            {busy
              ? 'syncing…'
              : stale || !synced
                ? 'refresh'
                : timestamp(synced).split(', ').at(-1)}
          </button>
        )}
      </div>
      {!isLinked ? (
        <div className="space-y-4 rounded-3xl bg-card p-5">
          <h3 className="text-xl font-semibold">link VTOP for your schedule</h3>
          <p className="text-sm text-muted-foreground">
            your password is stored encrypted on our server. unlink it in settings.
          </p>
          <button className={primary} onClick={link}>
            link VTOP
          </button>
        </div>
      ) : (
        <>
          {stale && synced && (
            <p className="mb-3 text-sm text-warning">out of date · last sync {timestamp(synced)}</p>
          )}
          {next ? (
            <div>
              <button
                className="relative flex min-h-[200px] w-full flex-col gap-1.5 overflow-hidden rounded-3xl bg-popover p-[22px] text-left shadow-lift"
                data-hub="schedule"
                onClick={() => open('schedule')}
              >
                <span className="flex w-full items-center gap-2 text-sm font-medium text-primary">
                  <Clock3 size={16} />
                  {stale
                    ? 'scheduled'
                    : wait <= 0
                      ? 'now'
                      : 'in ' + wait + ' minute' + (wait === 1 ? '' : 's')}
                  <ChevronRight className="ml-auto" size={18} />
                </span>
                <span className="mt-[18px] max-w-[63%] text-[clamp(2.5rem,12.5vw,4rem)] font-semibold leading-[1.1] tracking-[-.055em]">
                  {next.room || 'room unknown'}
                </span>
                <span className="max-w-[63%] text-lg font-medium leading-snug">{next.subject}</span>
                <span className="max-w-[63%] text-sm text-muted-foreground">
                  {timeLabel(next.start)}
                  {next.end !== null && ' to ' + timeLabel(next.end)}
                </span>
                <Building />
              </button>
              <button
                className="mx-[12px] -mt-[24px] flex w-[calc(100%-24px)] flex-wrap items-center gap-3 rounded-b-[20px] bg-card px-[18px] pb-[18px] pt-[42px] text-left text-sm"
                onClick={() => view('attendance')}
                disabled={busy}
              >
                <span className="flex-[1_1_9em] text-muted-foreground">
                  {next.code ?? next.subject} attendance
                </span>
                {rate !== undefined ? (
                  <strong className={'text-lg font-semibold ' + (rate < 77 ? 'text-warning' : '')}>
                    {rate}%
                  </strong>
                ) : attendance ? (
                  'view all'
                ) : (
                  'refresh'
                )}
                <ChevronRight size={16} />
              </button>
            </div>
          ) : (
            <div className="rounded-3xl bg-card p-5">
              <h3 className="text-xl font-semibold">
                {!available
                  ? 'schedule unavailable'
                  : lessons.some(l => !l.lunch)
                    ? 'classes are over'
                    : 'no classes today'}
              </h3>
              <button
                className="min-h-[44px] text-primary"
                onClick={() => (schedule ? view('timetable') : refresh())}
                disabled={busy}
              >
                {schedule ? 'view timetable' : 'sync timetable'}
              </button>
            </div>
          )}
          {agenda.length > 0 && (
            <>
              <h3 className="mb-1 mt-7 text-lg font-semibold">later today</h3>
              <div className="divide-y divide-border">
                {agenda.map((item, i) => (
                  <button
                    key={i}
                    className="flex min-h-[52px] w-full flex-wrap items-baseline gap-x-3 gap-y-1 py-3 text-left text-[.9375rem]"
                    onClick={() =>
                      item.command === 'da'
                        ? view('da')
                        : open(item.command === 'mess' ? 'mess' : 'schedule')
                    }
                  >
                    <span className="w-[5.25em] text-sm text-muted-foreground">
                      {item.time === null ? 'today' : timeLabel(item.time)}
                    </span>
                    <span className="flex-[1_1_6em] font-medium">
                      {item.title}
                      {item.detail && (
                        <small className="mt-1 block text-sm font-normal text-muted-foreground">
                          {item.detail}
                        </small>
                      )}
                    </span>
                    <span className="ml-auto text-sm text-muted-foreground">{item.room}</span>
                    <ChevronRight size={15} className="hidden md:block" />
                  </button>
                ))}
              </div>
            </>
          )}
        </>
      )}
      <h3 className="mb-1 mt-7 text-lg font-semibold">campus</h3>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(9rem,100%),1fr))] gap-x-[24px] min-[520px]:grid-cols-2">
        {(Object.keys(panels) as (keyof typeof panels)[]).map(key => (
          <button
            className="flex min-h-12 items-center justify-between gap-1 border-b border-border py-3 text-left text-[.9375rem] font-medium"
            key={key}
            data-hub={key}
            onClick={() => open(key)}
          >
            {panels[key]}
            <ChevronRight size={15} className="shrink-0 text-muted-foreground" />
          </button>
        ))}
      </div>
    </>
  )
}
