'use client'

import { lazy, Suspense, useEffect, useState, type ReactNode } from 'react'
import type { Attributes, Tag } from '@/lib/answers/registry'
import { evaluate, figure } from '@/lib/answers/formula'

export type Runtime = {
  id: string
  inputs: ReadonlyMap<string, number>
  change: (name: string, value: number) => void
  ask?: (question: string) => void
  picked?: boolean
  quiz?: {
    items: Attributes<'Quiz'>['items']
    answers: Record<string, string>
    save: (answers: Record<string, string>) => void
  }
  checklist?: {
    items: readonly string[]
    ticks: Record<string, boolean>
    tick: (text: string, checked: boolean) => void
  }
  children?: ReactNode
}

type Props<K extends Tag> = Runtime & { data: Attributes<K> }
const panel = 'answer-part block min-w-0 border-t pt-4 pb-2 [overflow-wrap:anywhere]'
const button =
  'min-h-11 rounded-xl px-2 text-left text-sm font-medium text-primary hover:bg-secondary [overflow-wrap:anywhere]'

export function Field({ data, inputs, change }: Props<'Slider' | 'NumberField'>) {
  const value = inputs.get(data.name)!
  const range = 'min' in data
  return (
    <label className={panel}>
      <span className="flex justify-between gap-2">
        {data.label}
        {range && (
          <strong className="text-xl font-medium tabular-nums text-primary">{value}</strong>
        )}
      </span>
      <input
        className={`mt-1 min-h-11 w-full accent-primary ${range ? 'cursor-pointer bg-transparent' : 'rounded-[10px] bg-well px-3 shadow-press'}`}
        type={range ? 'range' : 'number'}
        min={range ? data.min : undefined}
        max={range ? data.max : undefined}
        step={range ? data.step : 'any'}
        value={Number.isFinite(value) ? value : ''}
        aria-label={data.label}
        onChange={e => change(data.name, e.currentTarget.valueAsNumber)}
      />
      {range && (
        <span
          aria-hidden="true"
          className="flex justify-between text-[.8125rem] tabular-nums text-muted-foreground"
        >
          <span>{data.min}</span>
          <span>{data.max}</span>
        </span>
      )}
    </label>
  )
}

export function Choice({ id, data, inputs, change, picked }: Props<'Choice'>) {
  return (
    <fieldset className={panel}>
      <legend>{data.label}</legend>
      {data.options.map((option, i) => (
        <label
          key={i}
          className="flex min-h-14 cursor-pointer items-center gap-3 border-b py-2 last:border-0"
        >
          <input
            className="size-5 shrink-0 accent-primary"
            type="radio"
            name={id}
            checked={picked !== false && inputs.get(data.name) === i}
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
      <output
        aria-label={data.label}
        className="text-[2.75rem] font-semibold leading-tight tracking-[-.045em] tabular-nums"
      >
        {warning ? (
          <span className="text-warning">
            <span className="sr-only">warning </span>!{' '}
          </span>
        ) : null}
        {figure(value, data.unit)}
      </output>
    </div>
  )
}

export function Columns({ children }: Runtime) {
  return (
    <div className="answer-columns grid min-w-0 gap-6 border-t pt-4 [grid-template-columns:repeat(auto-fit,minmax(min(100%,11rem),1fr))]">
      {children}
    </div>
  )
}

const Bars = lazy(() => import('./hub/chart'))

export function Chart(props: Props<'Chart'>) {
  return (
    <Suspense fallback={<div style={{ minHeight: props.data.rows.length * 52 }} />}>
      <Bars {...props} panel={panel} />
    </Suspense>
  )
}

export function Steps({ data }: Props<'Steps'>) {
  return (
    <ol className={panel}>
      {data.items.map(([title, detail], i) => (
        <li key={i}>
          <details>
            <summary className="flex min-h-11 cursor-pointer items-center justify-between gap-3 py-2">
              {i + 1}. {title}
            </summary>
            <div className="pb-3 text-muted-foreground">{detail}</div>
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
        <div key={i} className="flex flex-wrap gap-x-4 border-b py-3 last:border-0">
          <dt className="font-medium tabular-nums">{time}</dt>
          <dd>{item}</dd>
        </div>
      ))}
    </dl>
  )
}

export function Checklist({ data, id, checklist }: Props<'Checklist'>) {
  const key = 'answer-checks:' + id
  const [checks, setChecks] = useState('')
  useEffect(() => {
    try {
      if (!checklist) setChecks(localStorage.getItem(key) ?? '')
    } catch {
      /* Storage may be disabled. */
    }
  }, [key, checklist])
  return (
    <div className={panel}>
      {data.items.map((item, i) => (
        <label
          key={i}
          className="flex min-h-14 cursor-pointer items-center gap-3 border-b py-2 last:border-0"
        >
          <input
            className="size-5 shrink-0 accent-primary"
            type="checkbox"
            checked={
              checklist ? checklist.ticks[checklist.items[i] ?? item] === true : checks[i] === '1'
            }
            onChange={e => {
              if (checklist) return checklist.tick(checklist.items[i] ?? item, e.target.checked)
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

export function Quiz({ data, quiz }: Props<'Quiz'>) {
  const [step, setIndex] = useState(() => {
    if (!quiz) return 0
    const first = quiz.items.findIndex(([q, options]) => !options.includes(quiz.answers[q] ?? ''))
    return first < 0 ? quiz.items.length - 1 : first
  })
  const [local, pick] = useState<number[]>([])
  const index = Math.min(step, data.items.length - 1)
  const [key, options] = quiz?.items[index] ?? data.items[index]!
  const answers = quiz
    ? quiz.items.map(([q, choices]) => choices.indexOf(quiz.answers[q] ?? ''))
    : local
  const picked = answers[index] === -1 ? undefined : answers[index]
  const score = data.items.filter((item, i) => answers[i] === item[2]).length
  const last = index + 1 === data.items.length
  const numbered = (i: number) => (data.items.length > 1 ? `${i + 1}. ` : '')
  return (
    <section className={panel}>
      {/* Every question, answered, shares one cell, so answering and moving on change no heights. */}
      <div className="grid [&>*]:col-start-1 [&>*]:row-start-1 [&>*]:min-w-0">
        {data.items.map((item, i) => (
          <div key={i} aria-hidden className="invisible">
            <Question item={item} number={numbered(i)} picked={item[2] ? 0 : 1} />
          </div>
        ))}
        <div>
          <Question
            item={data.items[index]!}
            number={numbered(index)}
            picked={picked}
            onPick={i => {
              if (quiz) quiz.save({ ...quiz.answers, [key]: options[i]! })
              else pick([...local, i])
            }}
          />
        </div>
      </div>
      <div className="flex min-h-11 items-center gap-3">
        {last && picked !== undefined && (
          <output className="text-sm font-medium tabular-nums">
            score {score}/{data.items.length}
          </output>
        )}
        <button
          type="button"
          className={button + (picked === undefined ? ' invisible' : '')}
          onClick={() => {
            if (last && quiz) {
              const answers = { ...quiz.answers }
              for (const [q] of quiz.items) delete answers[q]
              quiz.save(answers)
            }
            if (last) pick([])
            setIndex((index + 1) % data.items.length)
          }}
        >
          {last ? 'try again' : 'next question'}
        </button>
      </div>
    </section>
  )
}

function Question({
  item: [question, choices, answer, why],
  number,
  picked,
  onPick,
}: {
  item: Attributes<'Quiz'>['items'][number]
  number: string
  picked?: number
  onPick?: (choice: number) => void
}) {
  return (
    <>
      <h3 className="text-[1.0625rem] font-semibold leading-snug">
        {number}
        {question}
      </h3>
      <div className="my-2 grid gap-2">
        {choices.map((choice, i) => (
          <button
            type="button"
            className={`flex min-h-[3.25rem] items-center gap-3 border-b py-1 text-left text-[.9375rem] ${picked === undefined ? 'hover:text-primary' : i === answer ? 'text-primary' : picked === i ? 'text-warning' : ''}`}
            key={i}
            disabled={picked !== undefined}
            aria-pressed={picked === i}
            onClick={() => onPick?.(i)}
          >
            <span className="grid size-7 shrink-0 place-items-center rounded-full bg-secondary text-sm">
              {String.fromCharCode(65 + i)}
            </span>
            {choice}
          </button>
        ))}
      </div>
      <div role={onPick && 'status'}>
        {picked !== undefined && (
          <p>
            {picked === answer ? 'correct.' : `answer: ${choices[answer]}.`} {why}
          </p>
        )}
      </div>
    </>
  )
}

export function Ask({ data, ask }: Props<'Ask'>) {
  if (!ask) return null
  return (
    <button
      className={
        button + ' self-start whitespace-pre-wrap rounded-full border px-4 text-foreground'
      }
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
