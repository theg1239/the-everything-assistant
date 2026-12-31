'use client'

import { useState } from 'react'
import { relativeGrade, type GradeBand } from '@/lib/campus/relative-grading'

const field =
  'min-h-11 w-full rounded-xl bg-well px-3 text-base text-foreground tabular-nums shadow-press'

function bandRange(band: GradeBand) {
  if (band.fallback === 'top-5-percent') return 'top 5% or 3 (80+ under v5.0)'
  if (band.min === null || band.max === null) return 'not reached'
  if (band.min === band.max) return String(band.min)
  return `${band.min} to ${band.max}`
}

export function RelativeGradingPlanner() {
  const [values, setValues] = useState({ total: '82', mean: '72', sd: '12' })
  const total = Number(values.total)
  const mean = Number(values.mean)
  const sd = Number(values.sd)

  const totalValid = values.total !== '' && Number.isFinite(total) && total >= 0 && total <= 100
  const meanValid = values.mean !== '' && Number.isFinite(mean) && mean >= 0 && mean <= 100
  const sdValid = values.sd !== '' && Number.isFinite(sd) && sd >= 0 && sd <= 50

  const bandsReady = meanValid && sdValid
  const ready = bandsReady && totalValid

  const error =
    values.total !== '' && !totalValid
      ? 'total goes from 0 to 100'
      : values.mean !== '' && !meanValid
        ? 'class mean goes from 0 to 100'
        : values.sd !== '' && !sdValid
          ? 'standard deviation goes from 0 to 50'
          : ''

  const result = relativeGrade({
    mean: meanValid ? mean : 72,
    sd: sdValid ? sd : 12,
    total: totalValid ? total : 0,
  })

  const roundedUp = ready && result.roundedTotal !== total

  return (
    <>
      <output className="block">
        <span
          className={
            'block text-[clamp(4.5rem,11vw,7.5rem)] font-light leading-none tracking-[-0.06em] tabular-nums ' +
            (!ready ? 'invisible' : result.grade === 'F' ? 'text-warning' : '')
          }
          aria-hidden={!ready || undefined}
        >
          {result.grade}
        </span>
        <span className="mt-3 block min-h-6 text-muted-foreground tabular-nums">
          {!ready
            ? 'enter your total, class mean and standard deviation'
            : roundedUp
              ? `${result.roundedTotal} after rounding up, ${result.points} grade points`
              : `${result.points} grade points, relative pass mark ${result.passMark}`}
        </span>
      </output>
      <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3">
        {(
          [
            ['total', 'your total', 100, true],
            ['mean', 'class mean', 100, false],
            ['sd', 'standard deviation', 50, false],
          ] as const
        ).map(([key, label, max, span]) => {
          const invalid =
            (key === 'total' && values.total !== '' && !totalValid) ||
            (key === 'mean' && values.mean !== '' && !meanValid) ||
            (key === 'sd' && values.sd !== '' && !sdValid)
          return (
            <label
              key={key}
              className={
                'grid gap-2 text-[.9375rem] text-muted-foreground ' +
                (span ? 'max-sm:col-span-2' : '')
              }
            >
              {label}
              <input
                type="number"
                inputMode="decimal"
                min={0}
                max={max}
                step="any"
                value={values[key]}
                aria-invalid={invalid || undefined}
                aria-describedby={invalid ? 'relative-grading-range' : undefined}
                onChange={event => setValues({ ...values, [key]: event.target.value })}
                className={field}
              />
            </label>
          )
        })}
      </div>
      <p id="relative-grading-range" role="status" className="mt-2 min-h-5 text-sm text-warning">
        {error}
      </p>
      <ul aria-label="grade mark ranges" className="mt-3 grid gap-1.5">
        {result.bands.map(band => {
          const active = ready && band.grade === result.grade
          const look = active
            ? band.grade === 'F'
              ? 'bg-warning font-medium text-background'
              : 'bg-primary font-medium text-primary-foreground'
            : 'bg-well text-muted-foreground'
          return (
            <li
              key={band.grade}
              aria-current={active ? 'true' : undefined}
              className={
                'grid grid-cols-[2rem_1fr_auto] items-center gap-3 rounded-xl px-3.5 py-2.5 text-[.9375rem] tabular-nums transition-colors duration-150 ' +
                look
              }
            >
              <span className={active ? '' : 'text-foreground'}>{band.grade}</span>
              <span
                className={
                  !bandsReady
                    ? 'invisible'
                    : active || band.min !== null
                      ? active
                        ? ''
                        : 'text-foreground'
                      : ''
                }
              >
                {bandRange(band)}
              </span>
              <span className={active ? '' : 'text-muted-foreground'}>{band.points} pts</span>
            </li>
          )
        })}
      </ul>
      <p className="mt-5 text-sm leading-relaxed text-muted-foreground">
        passing still needs at least 40/100 in theory FAT. a course with a lab or project also needs
        50% in that part and 50 overall. nobody can promise a grade without the class mean and
        standard deviation.
      </p>
    </>
  )
}
