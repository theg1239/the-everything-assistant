'use client'

import { useState } from 'react'
import { Pencil, Trash } from '@/components/icons'
import { Entry, field, iconButton, primary, Sheet, Toggle } from '@/components/settings/controls'
import { Busy } from '@/components/ui/pending'
import { plannerOpen, type Feature, type Settings } from '@/lib/settings/schema'
import { Block, card, Choice, dayName } from './parts'
import { useSaved } from './use-saved'

const switches: readonly (readonly [Feature, string, string?])[] = [
  ['guests', 'chat without an account'],
  ['emailSignIn', 'sign in with email'],
  ['uploads', 'attach files'],
  ['thinkHarder', 'think harder'],
  ['webSearch', 'web search'],
  ['vtop', 'VTOP', 'sync, lookups and requests'],
  ['overnight', 'overnight study pages'],
  ['letters', 'daily letters'],
  ['music', 'music'],
  ['rooms', 'listening together'],
  ['agentTools', 'browser agents', 'read a signed-in student’s records when asked'],
]

type Season = Settings['planner']['seasons'][number]

function seasonStatus(planner: Settings['planner'], today: string) {
  if (planner.show !== 'season') return planner.show === 'always' ? 'shown' : 'hidden'
  const now = planner.seasons.find(({ from, to }) => from <= today && today <= to)
  if (plannerOpen(planner, today) && now) return `shown until ${dayName(now.to)}`
  const next = planner.seasons
    .filter(({ from }) => from > today)
    .sort((a, b) => a.from.localeCompare(b.from))[0]
  return next ? `hidden until ${dayName(next.from)}` : 'hidden, no season coming up'
}

function SeasonSheet({
  season,
  close,
  save,
}: {
  season?: Season
  close: () => void
  save: (season: Season) => void
}) {
  const [draft, setDraft] = useState<Season>(season ?? { name: '', from: '', to: '' })
  const ready = draft.name.trim() && draft.from && draft.to && draft.from <= draft.to
  return (
    <Sheet title={season ? 'edit season' : 'add a season'} close={close}>
      <form
        className="space-y-4"
        onSubmit={event => {
          event.preventDefault()
          if (ready) save({ ...draft, name: draft.name.trim() })
        }}
      >
        <label className="block">
          name
          <input
            className={field + ' mt-1 w-full'}
            value={draft.name}
            maxLength={60}
            placeholder="summer 2026-27"
            onChange={event => setDraft({ ...draft, name: event.target.value })}
          />
        </label>
        <div className="grid grid-cols-2 gap-3">
          {(['from', 'to'] as const).map(end => (
            <label key={end} className="block min-w-0">
              {end === 'from' ? 'first day' : 'last day'}
              <input
                type="date"
                className={field + ' mt-1 w-full'}
                value={draft[end]}
                min={end === 'to' ? draft.from : undefined}
                onChange={event => setDraft({ ...draft, [end]: event.target.value })}
              />
            </label>
          ))}
        </div>
        <div className="flex justify-end">
          <button className={primary} disabled={!ready}>
            save
          </button>
        </div>
      </form>
    </Sheet>
  )
}

function PlannerSeason({ initial, today }: { initial: Settings['planner']; today: string }) {
  const { value, save } = useSaved('planner', initial)
  const [editing, setEditing] = useState<number | 'new'>()
  const { seasons } = value
  const change = (next: Season[]) =>
    void save({ ...value, seasons: next.toSorted((a, b) => a.from.localeCompare(b.from)) })
  return (
    <Block title="course planner" note={seasonStatus(value, today)}>
      <Choice
        label="when to show the course planner"
        value={value.show}
        options={[
          ['season', 'in season'],
          ['always', 'always'],
          ['never', 'never'],
        ]}
        onChange={show => void save({ ...value, show })}
      />
      {value.show === 'season' && (
        <div className={card + ' mt-3'}>
          {seasons.map((season, i) => (
            <div key={i} className="flex min-h-14 items-center">
              <span className="min-w-0 flex-1">
                {season.name}
                <span className="block text-sm text-muted-foreground">
                  {dayName(season.from)} to {dayName(season.to)}
                </span>
              </span>
              <button
                className={iconButton}
                aria-label={`edit ${season.name}`}
                onClick={() => setEditing(i)}
              >
                <Pencil size={17} />
              </button>
              <button
                className={iconButton}
                aria-label={`remove ${season.name}`}
                onClick={() => change(seasons.filter((_, at) => at !== i))}
              >
                <Trash size={17} />
              </button>
            </div>
          ))}
          {seasons.length < 12 && <Entry onClick={() => setEditing('new')}>add a season</Entry>}
        </div>
      )}
      {editing !== undefined && (
        <SeasonSheet
          season={editing === 'new' ? undefined : seasons[editing]}
          close={() => setEditing(undefined)}
          save={season => {
            change(
              editing === 'new'
                ? [...seasons, season]
                : seasons.map((old, i) => (i === editing ? season : old))
            )
            setEditing(undefined)
          }}
        />
      )}
    </Block>
  )
}

function NoticeForm({ initial }: { initial: Settings['notice'] }) {
  const { value, save, saving } = useSaved('notice', initial)
  const [text, setText] = useState(initial.text)
  const [until, setUntil] = useState(initial.until ?? '')
  const changed = text.trim() !== value.text || (until || null) !== value.until
  const send = (on: boolean) => void save({ on, text: text.trim(), until: until || null })
  return (
    <Block title="notice" note="one line above every chat">
      <div className={card + ' space-y-3 !py-4'}>
        <label className="block">
          <span className="sr-only">notice text</span>
          <textarea
            rows={2}
            maxLength={200}
            value={text}
            placeholder="VTOP is down for everyone right now."
            className={field + ' block w-full resize-none'}
            onChange={event => setText(event.target.value)}
          />
        </label>
        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2 text-muted-foreground">
            last day
            <input
              type="date"
              className={field + ' text-foreground'}
              value={until}
              onChange={event => setUntil(event.target.value)}
            />
          </label>
          <span className="ml-auto flex gap-2">
            {value.on && (
              <button className="min-h-11 px-3" disabled={saving} onClick={() => send(false)}>
                take down
              </button>
            )}
            <button
              className={primary}
              disabled={saving || !text.trim() || (value.on && !changed)}
              onClick={() => send(true)}
            >
              <Busy on={saving}>{value.on ? 'update' : 'show it'}</Busy>
            </button>
          </span>
        </div>
      </div>
    </Block>
  )
}

export function Switches({
  features,
  planner,
  notice,
  today,
}: Pick<Settings, 'features' | 'planner' | 'notice'> & { today: string }) {
  const { value, save } = useSaved('features', features)
  return (
    <>
      <Block title="switches" note="everyone sees a change within 15 seconds">
        <div className={card}>
          {switches.map(([name, label, note]) => (
            <Toggle
              key={name}
              label={label}
              note={note}
              checked={value[name]}
              onChange={on => void save({ ...value, [name]: on })}
            />
          ))}
        </div>
      </Block>
      <PlannerSeason initial={planner} today={today} />
      <NoticeForm initial={notice} />
    </>
  )
}
