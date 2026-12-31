import { useState } from 'react'
import { meetingsOf, type Meeting } from '@/lib/planner/slots'
import type { Pick } from '@/lib/planner/plan'

type Part = 'faculty' | 'slots' | 'labs'

const toggled = (list: string[], value: string) =>
  list.includes(value) ? list.filter(item => item !== value) : [...list, value]

export function CourseChoices({
  pick,
  open,
  faculty,
  onChange,
  onPreview,
}: {
  pick: Pick
  open: Set<string>
  faculty: Set<string>
  onChange: (part: Partial<Record<Part, string[]>>) => void
  onPreview: (meetings: Meeting[]) => void
}) {
  const [all, setAll] = useState(false)
  const byFaculty = Map.groupBy(
    pick.sections.filter(s => !pick.slots.length || pick.slots.includes(s.slot)),
    section => section.faculty
  )
  const names = [...new Set([...pick.faculty, ...[...byFaculty.keys()].sort()])].filter(Boolean)
  const shown = all ? names : names.slice(0, Math.max(6, pick.faculty.length))
  const slots = [...new Set(pick.sections.map(s => s.slot))].filter(Boolean).sort()
  const labs = [
    ...new Set(
      pick.sections.flatMap(s =>
        s.lab && (!pick.slots.length || pick.slots.includes(s.slot)) ? [s.lab.slot] : []
      )
    ),
  ].sort((a, b) => Number(a.match(/\d+/)![0]) - Number(b.match(/\d+/)![0]))

  const slotChoice = (label: string, part: 'slots' | 'labs', values: string[]) =>
    values.length > 1 && (
      <fieldset>
        <legend>{label}</legend>
        <div className="flex flex-wrap gap-1.5">
          {values.map(value => (
            <button
              key={value}
              type="button"
              className="plan-chip"
              aria-pressed={pick[part].includes(value)}
              data-closed={!open.has(value) || undefined}
              title={open.has(value) ? undefined : 'clashes with your other courses'}
              onPointerEnter={event =>
                event.pointerType === 'mouse' && onPreview(meetingsOf(value))
              }
              onPointerLeave={() => onPreview([])}
              onClick={() => onChange({ [part]: toggled(pick[part], value) })}
            >
              {value}
            </button>
          ))}
        </div>
      </fieldset>
    )

  return (
    <div className="plan-choices">
      {names.length > 1 && (
        <fieldset>
          <legend>faculty, favourite first</legend>
          <ul>
            {shown.map(name => {
              const place = pick.faculty.indexOf(name) + 1
              const times = [...new Set(byFaculty.get(name)?.map(s => s.slot.split('+')[0]!))]
              return (
                <li key={name}>
                  <button
                    type="button"
                    className="plan-faculty"
                    aria-pressed={place > 0}
                    data-closed={!faculty.has(name) || undefined}
                    title={faculty.has(name) ? undefined : 'clashes with your other courses'}
                    onClick={() => onChange({ faculty: toggled(pick.faculty, name) })}
                  >
                    <span className="min-w-0 flex-1">
                      {name}
                      {place > 0 && !faculty.has(name) && (
                        <small className="block text-muted-foreground">
                          clashes with your other courses
                        </small>
                      )}
                    </span>
                    <span className="plan-times">{times.join(', ')}</span>
                    <span className="plan-place">{place || ''}</span>
                  </button>
                </li>
              )
            })}
          </ul>
          {names.length > shown.length && (
            <button type="button" className="plan-quiet" onClick={() => setAll(true)}>
              all {names.length}
            </button>
          )}
        </fieldset>
      )}
      {slotChoice('slot', 'slots', slots)}
      {slotChoice('lab', 'labs', labs)}
    </div>
  )
}
