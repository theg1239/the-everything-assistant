'use client'

import { useState } from 'react'
import { asRecord, readArray, readText } from '@/components/narrow'
import { Bones } from '@/components/ui/pending'
import { Steady } from '@/components/ui/steady'
import { Choice } from './choice'
import { useLookup } from './use-lookup'

const DAY = 86_400_000
const meals = ['breakfast', 'lunch', 'snacks', 'dinner'] as const
const hostels = { mens: 'men’s hostel', ladies: 'ladies hostel' }
const messes = { veg: 'veg', nonveg: 'non-veg', special: 'special' }
type Usual = { hostel: keyof typeof hostels; mess: keyof typeof messes }

const campus = (options: Intl.DateTimeFormatOptions, at: number, locale = 'en-IN') =>
  new Intl.DateTimeFormat(locale, { timeZone: 'Asia/Kolkata', ...options }).format(at)
const iso = (at: number) => campus({ dateStyle: 'short' }, at, 'en-CA')
/** The meal being served, or the next one. */
function mealAt(at: number) {
  const hour = Number(campus({ hour: 'numeric', hourCycle: 'h23' }, at))
  return hour < 10 ? 'breakfast' : hour < 15 ? 'lunch' : hour < 18 ? 'snacks' : 'dinner'
}

function readUsual(): Usual {
  try {
    const saved = asRecord(JSON.parse(localStorage.getItem('usual-mess') ?? 'null'))
    const { hostel, mess } = saved ?? {}
    if ((hostel === 'mens' || hostel === 'ladies') && typeof mess === 'string' && mess in messes)
      return { hostel, mess: mess as Usual['mess'] }
  } catch {}
  return { hostel: 'mens', mess: 'veg' }
}

/** Opens on today's food at the mess you looked at last. */
export function Mess() {
  const [now] = useState(Date.now)
  const [day, setDay] = useState(now)
  const [usual, setUsual] = useState(readUsual)
  const { data, isFetching, error } = useLookup('getMessMenu', {
    hostelType: usual.hostel,
    messType: usual.mess,
    date: iso(day),
  })
  const menu = asRecord(asRecord(data?.data)?.todayMenu)
  const next = day === now ? mealAt(now) : undefined
  function change(part: Partial<Usual>) {
    const chosen = { ...usual, ...part }
    setUsual(chosen)
    try {
      localStorage.setItem('usual-mess', JSON.stringify(chosen))
    } catch {}
  }
  return (
    <>
      <div className="flex flex-wrap gap-2">
        <Choice
          label="hostel"
          of={hostels}
          value={usual.hostel}
          onChange={hostel => change({ hostel })}
        />
        <Choice label="mess" of={messes} value={usual.mess} onChange={mess => change({ mess })} />
      </div>
      <div role="group" aria-label="day" className="-mx-1 grid grid-cols-7">
        {[0, 1, 2, 3, 4, 5, 6].map(i => {
          const at = now + i * DAY
          return (
            <button
              key={i}
              type="button"
              aria-pressed={at === day}
              aria-label={campus({ weekday: 'long', day: 'numeric', month: 'long' }, at)}
              onClick={() => setDay(at)}
              className="group grid min-h-14 place-items-center content-center gap-1 rounded-xl text-xs text-muted-foreground hover:text-foreground"
            >
              {i ? campus({ weekday: 'short' }, at).toLowerCase() : 'today'}
              <span className="grid size-8 place-items-center rounded-full text-[.9375rem] tabular-nums text-foreground transition-colors duration-150 group-aria-pressed:bg-primary group-aria-pressed:font-medium group-aria-pressed:text-primary-foreground">
                {campus({ day: 'numeric' }, at)}
              </span>
            </button>
          )
        })}
      </div>
      <Steady className="min-h-[20.625rem]">
        {menu ? (
          <dl
            key={usual.hostel + usual.mess + day}
            className="rise divide-y divide-border transition-opacity data-[stale]:opacity-50"
            data-stale={isFetching || undefined}
          >
            {meals.map(meal => {
              const items = readArray(menu[meal]).map(readText).filter(Boolean)
              return (
                items.length > 0 && (
                  <div key={meal} className="grid grid-cols-[84px_1fr] gap-3 py-3.5">
                    <dt
                      className={
                        meal === next ? 'font-medium text-primary' : 'text-muted-foreground'
                      }
                    >
                      {meal}
                    </dt>
                    <dd className="text-pretty leading-relaxed">
                      {items.join(', ').toLowerCase()}
                    </dd>
                  </div>
                )
              )
            })}
          </dl>
        ) : isFetching ? (
          <Bones of="menu" widths={[88, 74, 92, 60, 82]} className="pt-5" />
        ) : (
          <p role="status" className="py-10 text-center text-muted-foreground">
            {error || data?.errorKind !== 'menu_unavailable'
              ? 'could not load the menu'
              : 'this menu isn’t out yet'}
          </p>
        )}
      </Steady>
    </>
  )
}
