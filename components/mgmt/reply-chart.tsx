'use client'

import { useState, type PointerEvent } from 'react'
import type { UsageDay } from '@/lib/mgmt/overview'
import { card, dayName, full } from './parts'

const total = (day: UsageDay) => day.replies + day.guests

function roundTop(value: number) {
  const step = 10 ** Math.floor(Math.log10(Math.max(value, 1)))
  return Math.max(4, [1, 2, 5, 10].map(n => n * step).find(top => top >= value) ?? value)
}

export function ReplyChart({ days }: { days: UsageDay[] }) {
  const [at, setAt] = useState<number | null>(null)
  const top = roundTop(Math.max(...days.map(total)))
  const chosen = at === null ? null : days[at]
  const point = (event: PointerEvent<HTMLDivElement>) => {
    const { left, width } = event.currentTarget.getBoundingClientRect()
    const index = Math.floor(((event.clientX - left) / width) * days.length)
    setAt(Math.min(days.length - 1, Math.max(0, index)))
  }
  const middle = at === null ? 0 : ((at + 0.5) / days.length) * 100
  return (
    <div className={card + ' !pb-4 !pt-5'}>
      <div className="relative" onPointerLeave={() => setAt(null)}>
        <div className="flex items-end justify-between text-xs text-muted-foreground">
          <span>{full(top)}</span>
        </div>
        <div
          aria-hidden
          className="flex h-36 touch-pan-y items-end border-y border-foreground/10 md:h-44"
          onPointerMove={point}
          onPointerDown={point}
        >
          {days.map((day, i) => (
            <span key={day.day} className="flex h-full flex-1 items-end px-px">
              <span
                className="mx-auto block w-full max-w-4 rounded-t bg-primary transition-opacity duration-100"
                style={{
                  height: `${(total(day) / top) * 100}%`,
                  minHeight: total(day) ? 2 : 0,
                  opacity: at === null || at === i ? 1 : 0.45,
                }}
              />
            </span>
          ))}
        </div>
        {chosen && (
          <div
            className="pointer-events-none absolute bottom-full mb-1 whitespace-nowrap rounded-xl bg-card px-3 py-2 text-sm shadow-float"
            style={{ left: `${middle}%`, translate: `-${middle}% 0` }}
          >
            <p className="font-medium">{full(total(chosen))} replies</p>
            <p className="text-muted-foreground">
              {dayName(chosen.day)}, {full(chosen.people)}{' '}
              {chosen.people === 1 ? 'person' : 'people'}
              {chosen.guests > 0 && `, ${full(chosen.guests)} to guests`}
            </p>
          </div>
        )}
        <div className="mt-2 flex justify-between text-xs text-muted-foreground">
          <span>{dayName(days[0]!.day)}</span>
          <span>{dayName(days[Math.floor(days.length / 2)]!.day)}</span>
          <span>today</span>
        </div>
      </div>
      <details className="mt-3 text-sm">
        <summary className="inline-flex min-h-11 cursor-pointer items-center text-muted-foreground">
          show as a table
        </summary>
        <div className="max-h-72 overflow-auto">
          <table className="w-full text-left tabular-nums [&_:is(td,th)]:py-1.5 [&_:is(td,th):not(:first-child)]:text-right [&_th]:font-medium">
            <thead className="text-muted-foreground">
              <tr>
                <th>day</th>
                <th>replies</th>
                <th>guests</th>
                <th>people</th>
                <th>tokens</th>
              </tr>
            </thead>
            <tbody>
              {days.toReversed().map(day => (
                <tr key={day.day}>
                  <td>{dayName(day.day)}</td>
                  <td>{full(day.replies)}</td>
                  <td>{full(day.guests)}</td>
                  <td>{full(day.people)}</td>
                  <td>{full(day.tokens)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  )
}
