'use client'

import { useEffect, useState, type ReactNode } from 'react'
import type { Attributes, Tag } from '@/lib/answers/registry'
import { evaluate, figure } from '@/lib/answers/formula'

export type Runtime = {
  id: string
  inputs: ReadonlyMap<string, number>
  change: (name: string, value: number) => void
  ask?: (question: string) => void
  children?: ReactNode
}

type Props<K extends Tag> = Runtime & { data: Attributes<K> }
const panel = 'min-w-0 rounded-xl border bg-card p-4 text-card-foreground [overflow-wrap:anywhere]'
const button = 'min-h-11 rounded-lg border px-3 text-left hover:bg-muted [overflow-wrap:anywhere]'

export function Field({ data, inputs, change }: Props<'Slider' | 'NumberField'>) {
  const value = inputs.get(data.name)!
  const range = 'min' in data
  return (
    <label className={panel}>
      <span className="flex justify-between gap-2">
        {data.label}
        {range && <strong>{value}</strong>}
      </span>
      <input
        className="mt-1 min-h-11 w-full rounded-lg bg-background px-2 accent-primary"
        type={range ? 'range' : 'number'}
        min={range ? data.min : undefined}
        max={range ? data.max : undefined}
        step={range ? data.step : 'any'}
        value={Number.isFinite(value) ? value : ''}
        aria-label={data.label}
        onChange={e => change(data.name, e.currentTarget.valueAsNumber)}
      />
    </label>
  )
}

export function Choice({ id, data, inputs, change }: Props<'Choice'>) {
  return (
    <fieldset className={panel}>
      <legend>{data.label}</legend>
      {data.options.map((option, i) => (
        <label key={i} className="flex min-h-11 items-center gap-2">
          <input
            type="radio"
            name={id}
            checked={inputs.get(data.name) === i}
            onChange={() => change(data.name, i)}
          />
          {option}
        </label>
      ))}
    </fieldset>
  )
}

export function Value({ data, inputs }: Props<'Value'>) {
  const value = data.value ?? evaluate(data.formula!, inputs)
  const warning =
    typeof value === 'number' && data.warn && evaluate('v' + data.warn, new Map([['v', value]]))
  return (
    <div className={panel}>
      <div className="text-sm text-muted-foreground">{data.label}</div>
      <output aria-label={data.label} className="text-xl font-semibold tabular-nums">
        {warning ? (
          <span className="text-destructive">
            <span className="sr-only">warning </span>!{' '}
          </span>
        ) : null}
        {figure(value, data.unit)}
      </output>
    </div>
  )
}

export function Columns({ children }: Runtime) {
  return <div className="grid min-w-0 gap-3 sm:grid-flow-col sm:auto-cols-fr">{children}</div>
}

export function Chart({ data }: Props<'Chart'>) {
  const scale = Math.max(1, ...data.rows.map(([, n]) => Math.abs(n)))
  return (
    <ul className={panel}>
      {data.rows.map(([label, value], i) => (
        <li className="py-1" key={i}>
          <div className="flex justify-between gap-2">
            <span>{label}</span>
            {value}
          </div>
          <div
            className="h-2 rounded bg-primary"
            style={{ width: `${(100 * Math.abs(value)) / scale}%` }}
          />
        </li>
      ))}
    </ul>
  )
}

export function Steps({ data }: Props<'Steps'>) {
  return (
    <ol className={panel}>
      {data.items.map(([title, detail], i) => (
        <li key={i}>
          <details>
            <summary className="min-h-11 cursor-pointer py-2">
              {i + 1}. {title}
            </summary>
            {detail}
          </details>
        </li>
      ))}
    </ol>
  )
}

export function Schedule({ data }: Props<'Schedule'>) {
  return (
    <dl className={panel}>
      {data.items.map(([time, item], i) => (
        <div key={i} className="flex gap-4 py-1">
          <dt className="font-medium tabular-nums">{time}</dt>
          <dd>{item}</dd>
        </div>
      ))}
    </dl>
  )
}

export function Checklist({ data, id }: Props<'Checklist'>) {
  const key = 'answer-checks:' + id
  const [checks, setChecks] = useState('')
  useEffect(() => {
    try {
      setChecks(localStorage.getItem(key) ?? '')
    } catch {
      /* Storage may be disabled. */
    }
  }, [key])
  return (
    <div className={panel}>
      {data.items.map((item, i) => (
        <label key={i} className="flex min-h-11 items-center gap-2">
          <input
            type="checkbox"
            checked={checks[i] === '1'}
            onChange={e => {
              const next =
                checks.padEnd(i, '0').slice(0, i) +
                (e.target.checked ? '1' : '0') +
                checks.slice(i + 1)
              setChecks(next)
              try {
                localStorage.setItem(key, next)
              } catch {
                /* Keep local state. */
              }
            }}
          />
          {item}
        </label>
      ))}
    </div>
  )
}

export function Quiz({ data }: Props<'Quiz'>) {
  const [index, setIndex] = useState(0)
  const [picked, pick] = useState<number>()
  const [question, choices, answer, why] = data.items[index]!
  return (
    <section className={panel}>
      <h3 className="font-medium">
        {index + 1}. {question}
      </h3>
      <div className="my-2 grid gap-2">
        {choices.map((choice, i) => (
          <button
            type="button"
            className={button}
            key={i}
            disabled={picked !== undefined}
            aria-pressed={picked === i}
            onClick={() => pick(i)}
          >
            {choice}
          </button>
        ))}
      </div>
      <div role="status">
        {picked !== undefined && (
          <p>
            {picked === answer ? 'correct.' : `answer: ${choices[answer]}.`} {why}
          </p>
        )}
      </div>
      {picked !== undefined && (
        <button
          type="button"
          className={button}
          onClick={() => {
            pick(undefined)
            setIndex((index + 1) % data.items.length)
          }}
        >
          {index + 1 < data.items.length ? 'next question' : 'try again'}
        </button>
      )}
    </section>
  )
}

export function Ask({ data, ask }: Props<'Ask'>) {
  if (!ask) return null
  return (
    <button
      className={button + ' whitespace-pre-wrap'}
      type="button"
      onClick={() => ask(data.text)}
    >
      {data.text}
    </button>
  )
}

export function Result({ children }: Runtime) {
  return children
}
