import { ChevronRight, Clock3, RefreshCw } from 'lucide-react'
import { CampusBlock } from '@/components/campus-block'
import { floorOf, timeLabel, timestamp, today, waitLabel } from './schedule'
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
                    : waitLabel(next.start - current)}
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
                <CampusBlock
                  floor={floorOf(next.room)}
                  className="pointer-events-none absolute bottom-0 right-0 w-[42%] max-w-[260px]"
                />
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
