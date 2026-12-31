import { useState } from 'react'
import { weekdays, type Meeting } from '@/lib/planner/slots'
import type { Placed } from '@/lib/planner/plan'

const hourLabel = (hour: number) => (hour % 12 || 12) + (hour < 12 ? ' am' : ' pm')
const clock = (time: number) =>
  `${Math.floor(time / 60) % 12 || 12}:${String(time % 60).padStart(2, '0')}`

export function initials(title: string) {
  const words = title
    .split(/[\s-]+/)
    .filter(word => /^\p{L}/u.test(word) && !/^(and|of|the|for|to|in|using|with)$/i.test(word))
  return words.length > 1
    ? words
        .map(word => word[0]!.toUpperCase())
        .join('')
        .slice(0, 5)
    : title
}

export function WeekGrid({
  courses,
  titles,
  active: chosen,
  preview,
  tints,
  off = [],
  onDay,
  onPick,
}: {
  courses: Placed[]
  titles: Map<string, string>
  active?: string
  preview: Meeting[]
  tints: Map<string, number>
  off?: number[]
  onDay?: (day: number) => void
  onPick?: (code: string) => void
}) {
  const [picked, setPicked] = useState({ code: '', label: '' })
  const active = onPick ? chosen : picked.code
  const all = [...courses.flatMap(course => course.meetings), ...preview]
  const first = 8
  const last = Math.max(18, ...all.map(m => Math.ceil(m.end / 60)))
  const place = ({ day, start, end }: Meeting) => ({
    gridColumn: day + 2,
    top: ((start / 60 - first) / (last - first)) * 100 + '%',
    height: ((end - start) / 60 / (last - first)) * 100 + '%',
  })
  return (
    <>
      <p className="week-picked" aria-live="polite">
        {picked.code === active && courses.some(({ code }) => code === active)
          ? picked.label
          : courses.length > 0 && 'tap a class for its time and room'}
      </p>
      <div className="week-grid" style={{ '--hours': last - first } as React.CSSProperties}>
        <span />
        {weekdays.map((day, i) =>
          onDay ? (
            <button
              key={day}
              type="button"
              className="week-day"
              aria-pressed={off.includes(i)}
              title={off.includes(i) ? 'allow classes' : 'keep free'}
              aria-label={'keep ' + day + ' free'}
              onClick={() => onDay(i)}
            >
              {day}
            </button>
          ) : (
            <span key={day} className="week-day">
              {day}
            </span>
          )
        )}
        <div className="week-hours">
          {Array.from({ length: last - first }, (_, i) => (
            <span key={i}>{hourLabel(first + i)}</span>
          ))}
        </div>
        {weekdays.map((day, column) => (
          <div key={day} className="week-column" data-off={off.includes(column) || undefined}>
            {courses.flatMap(({ code, sections, meetings }) =>
              meetings
                .filter(m => m.day === column)
                .map(m => {
                  const title = titles.get(code) ?? code
                  const room = m.lab
                    ? (sections[0]!.lab?.room ?? sections[0]!.room)
                    : sections[0]!.room
                  const label = `${title}${m.lab ? ' lab' : ''}, ${day} ${clock(m.start)} to ${clock(m.end)}${room ? ', ' + room : ''}`
                  return (
                    <button
                      key={code + m.slot}
                      type="button"
                      className="week-class"
                      data-tint={tints.get(code)}
                      data-lab={m.lab || undefined}
                      data-faded={(active && active !== code) || undefined}
                      style={place(m)}
                      aria-label={label}
                      onClick={() => {
                        const again = active === code && picked.label === label
                        setPicked(again ? { code: '', label: '' } : { code, label })
                        if (active !== code || again) onPick?.(code)
                      }}
                    >
                      <strong>{title}</strong>
                      <strong aria-hidden>{initials(title)}</strong>
                      <span>{room || m.slot}</span>
                    </button>
                  )
                })
            )}
            {preview
              .filter(m => m.day === column)
              .map(m => (
                <span key={'try' + m.slot} aria-hidden className="week-try" style={place(m)} />
              ))}
          </div>
        ))}
      </div>
    </>
  )
}
