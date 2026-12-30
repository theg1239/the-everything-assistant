'use client'

import { useState } from 'react'

const NEEDED = 0.75
const classes = (n: number) => `${n} more ${n === 1 ? 'class' : 'classes'}`

/** How many more classes can be missed, or have to be attended, to stay on 75%. */
export function plan(attended: number, missed: number) {
  const held = attended + missed
  const rate = held ? attended / held : 1
  return rate >= NEEDED
    ? { rate, spare: Math.floor(attended / NEEDED - held + 1e-9), owed: 0 }
    : { rate, spare: 0, owed: Math.ceil((NEEDED * held - attended) / (1 - NEEDED) - 1e-9) }
}

export function AttendancePlanner() {
  const [attended, setAttended] = useState(27)
  const [missed, setMissed] = useState(5)
  const { rate, spare, owed } = plan(attended, missed)
  const held = attended + missed > 0
  const sticks = [
    ...Array<string>(attended).fill('bg-primary'),
    ...Array<string>(missed).fill('bg-edge'),
    ...Array<string>(spare + owed).fill('border border-dashed border-muted-foreground/60'),
  ]
  return (
    <>
      <output className="block">
        <span
          className={
            'block text-[clamp(4.5rem,11vw,7.5rem)] font-light leading-none tracking-[-0.06em] tabular-nums ' +
            (owed ? 'text-warning' : '')
          }
        >
          {held ? (rate * 100).toFixed(1) : '0'}
          <span className="text-[.5em]">%</span>
        </span>
        <span className="mt-4 block text-xl">
          {!held
            ? 'no classes yet'
            : owed
            ? `attend ${classes(owed)} to reach 75%`
            : spare
              ? `you can miss ${classes(spare)}`
              : 'you can’t miss the next one'}
        </span>
      </output>
      <div aria-hidden className="my-8 flex h-12 gap-px overflow-hidden sm:gap-0.5">
        {sticks.map((look, i) => (
          <span key={i} className={'min-w-0 flex-1 rounded-[2px] ' + look} />
        ))}
      </div>
      <Amount label="attended" value={attended} max={80} onChange={setAttended} />
      <Amount label="missed" value={missed} max={40} onChange={setMissed} />
    </>
  )
}

function Amount({
  label,
  value,
  max,
  onChange,
}: {
  label: string
  value: number
  max: number
  onChange: (value: number) => void
}) {
  return (
    <label className="grid grid-cols-[5.5rem_1fr_2.5rem] items-center gap-3">
      <span className="text-muted-foreground">{label}</span>
      <input
        type="range"
        min={0}
        max={max}
        value={value}
        onChange={event => onChange(event.target.valueAsNumber)}
        className="min-h-12 w-full cursor-pointer bg-transparent accent-primary"
      />
      <span className="text-right text-xl tabular-nums">{value}</span>
    </label>
  )
}
