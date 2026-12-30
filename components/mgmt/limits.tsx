'use client'

import { useState } from 'react'
import { field, primary } from '@/components/settings/controls'
import { Busy } from '@/components/ui/pending'
import { sections, type Settings } from '@/lib/settings/schema'
import { Block, card } from './parts'
import { useSaved } from './use-saved'

type Limit = keyof Settings['limits']

const groups: readonly (readonly [string, readonly (readonly [Limit, string])[], string?])[] = [
  [
    'each person',
    [
      ['perMinute', 'messages a minute'],
      ['perHour', 'messages an hour'],
      ['perDay', 'messages a day'],
    ],
  ],
  [
    'without an account',
    [
      ['guestEach', 'messages a day, each guest'],
      ['guestNetwork', 'messages a day, each network'],
      ['guestTotal', 'messages a day, everyone'],
      ['guestSearches', 'web searches a day, each guest'],
      ['guestSearchTotal', 'web searches a day, everyone'],
    ],
  ],
  [
    'every day',
    [
      ['overnight', 'study pages written'],
      ['letters', 'emails sent'],
      ['signInEmails', 'sign-in codes sent'],
    ],
    'the email plan allows 1,000 a day in all',
  ],
]

const written = (limits: Settings['limits']) =>
  Object.fromEntries(
    Object.entries(limits).map(([name, value]) => [name, String(value)])
  ) as Record<Limit, string>

export function Limits({ limits }: { limits: Settings['limits'] }) {
  const { value, save, saving } = useSaved('limits', limits)
  const [draft, setDraft] = useState(() => written(limits))
  const saved = written(value)
  const parsed = sections.limits.safeParse(
    Object.fromEntries(
      Object.entries(draft).map(([name, text]) => [name, text.trim() ? Number(text) : NaN])
    )
  )
  const wrong = new Set(parsed.success ? [] : parsed.error.issues.map(({ path }) => path[0]))
  const changed = Object.entries(draft).some(([name, text]) => text !== saved[name as Limit])
  return (
    <form
      onSubmit={event => {
        event.preventDefault()
        if (parsed.success) void save(parsed.data)
      }}
    >
      {groups.map(([title, rows, note]) => (
        <Block key={title} title={title} note={note}>
          <div className={card}>
            {rows.map(([name, label]) => (
              <label key={name} className="flex min-h-14 items-center justify-between gap-4 py-1.5">
                {label}
                <input
                  inputMode="numeric"
                  value={draft[name]}
                  aria-invalid={wrong.has(name) || undefined}
                  className={
                    field + ' w-24 shrink-0 text-right tabular-nums aria-[invalid]:text-destructive'
                  }
                  onChange={event => setDraft({ ...draft, [name]: event.target.value })}
                />
              </label>
            ))}
          </div>
        </Block>
      ))}
      <div className="sticky bottom-4 flex min-h-12 items-center justify-end gap-2">
        {(changed || saving) && (
          <>
            <button
              type="button"
              className="min-h-11 rounded-xl bg-popover px-4 shadow-lift"
              disabled={saving}
              onClick={() => setDraft(saved)}
            >
              undo
            </button>
            <button className={primary + ' shadow-lift'} disabled={!parsed.success || saving}>
              <Busy on={saving}>save</Busy>
            </button>
          </>
        )}
      </div>
    </form>
  )
}
