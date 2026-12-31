'use client'

import { useState } from 'react'
import { Choice } from '@/components/hub/choice'

const days = ['mon', 'tue', 'wed', 'thu', 'fri'] as const
export type SlotRow = { start: string; end: string; days: Partial<Record<string, string>> }
type Kind = 'theory' | 'lab'

const clock = (time: string) => time.replace(/^0| [AP]M$/g, '')
const minutes = (time: string) => {
  const [hour = 0, minute = 0] = time.match(/\d+/g)!.map(Number)
  return (hour % 12) * 60 + minute + (/PM/.test(time) ? 720 : 0)
}
const full = (time: string) => time.replace(/^0/, '').toLowerCase()
const period = (start: string, end: string) => {
  const from = full(start)
  const to = full(end)
  return from.slice(-2) === to.slice(-2) ? `${from.slice(0, -3)} to ${to}` : `${from} to ${to}`
}

export function SlotWeek({ slots }: { slots: Record<Kind, SlotRow[]> }) {
  const [kind, setKind] = useState<Kind>('theory')
  const [mine, setMine] = useState<string[]>(['A1', 'TA1', 'C1', 'B2', 'L31', 'L32'])
  const [last, setLast] = useState('A1')
  const held = (slot: string) =>
    [...slots.theory, ...slots.lab].flatMap(row =>
      days
        .filter(day => row.days[day] === slot)
        .map(day => ({ day, from: minutes(row.start), to: minutes(row.end) }))
    )
  const clashes = (slot: string) =>
    mine.filter(
      other =>
        other !== slot &&
        held(slot).some(a =>
          held(other).some(b => a.day === b.day && a.from < b.to && b.from < a.to)
        )
    )
  const clash = mine.includes(last) ? clashes(last) : []
  const times = days.flatMap(day =>
    slots[kind]
      .filter(row => row.days[day] === last)
      .map(row => `${day} ${period(row.start, row.end)}`)
  )
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Choice
          label="kind of slot"
          of={{ theory: 'theory', lab: 'lab' }}
          value={kind}
          onChange={next => {
            setKind(next)
            setLast(next === 'theory' ? 'A1' : 'L31')
          }}
        />
        <button
          type="button"
          onClick={() => setMine([])}
          className={
            'min-h-11 rounded-xl px-2 text-[.9375rem] text-muted-foreground hover:text-foreground ' +
            (mine.length ? '' : 'invisible')
          }
        >
          clear
        </button>
      </div>
      <p aria-live="polite" className="mb-5 mt-6 min-h-[3.5rem] text-lg leading-7">
        <strong className="mr-3 font-medium text-primary">{last}</strong>
        {times.join(', ')}
        {clash.length > 0 && (
          <span className="block text-base text-warning">clashes with {clash.join(', ')}</span>
        )}
      </p>
      <div className="grid grid-cols-[2.75rem_repeat(5,minmax(0,1fr))] gap-1 text-center text-[.8125rem] tabular-nums">
        <span />
        {days.map(day => (
          <span key={day} className="pb-1 text-muted-foreground">
            {day}
          </span>
        ))}
        {slots[kind].map(row => [
          <span
            key={row.start}
            className="self-center pr-2 text-right text-xs text-muted-foreground"
          >
            {clock(row.start)}
          </span>,
          ...days.map(day => {
            const slot = row.days[day]
            if (!slot) return <span key={row.start + day} />
            return (
              <button
                key={row.start + day}
                type="button"
                aria-pressed={mine.includes(slot)}
                data-clash={(mine.includes(slot) && clashes(slot).length > 0) || undefined}
                aria-label={`${slot}, ${day} ${period(row.start, row.end)}`}
                onClick={() => {
                  setLast(slot)
                  setMine(mine.includes(slot) ? mine.filter(s => s !== slot) : [...mine, slot])
                }}
                className="min-h-10 rounded-lg bg-well text-muted-foreground transition-colors duration-150 hover:text-foreground aria-pressed:bg-primary aria-pressed:font-medium aria-pressed:text-primary-foreground data-[clash]:!bg-warning data-[clash]:!text-background"
              >
                {slot}
              </button>
            )
          }),
        ])}
      </div>
    </>
  )
}
