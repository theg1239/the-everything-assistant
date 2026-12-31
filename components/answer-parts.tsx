'use client'

import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import type { Attributes, Tag } from '@/lib/answers/registry'
import { evaluate, figure } from '@/lib/answers/formula'
import { readPicks, savePicks } from '@/lib/quiz-picks'

export type Runtime = {
  id: string
  inputs: ReadonlyMap<string, number>
  change: (name: string, value: number) => void
  ask?: (question: string) => void
  reading?: boolean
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

export function Value({ data, inputs, reading }: Props<'Value'>) {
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
        {value === undefined ? (
          <span className={'text-xl font-normal' + (reading ? ' shimmer' : '')}>
            {reading ? 'reading' : figure(value)}
          </span>
        ) : (
          figure(value, data.unit)
        )}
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

const TipCard = lazy(() => import('./still-true'))

export function StillTrue({ id, data, ask }: Props<'StillTrue'>) {
  if (!ask) return null
  return (
    <Suspense fallback={<div className="min-h-[8.5rem]" />}>
      <TipCard id={id} claim={data.claim} />
    </Suspense>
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
    } catch {}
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
              } catch {}
            }}
          />
          {item}
        </label>
      ))}
    </div>
  )
}

function useKeptQuiz(id: string, items: Attributes<'Quiz'>['items']) {
  const [answers, setAnswers] = useState<Record<string, string>>({})
  useLayoutEffect(() => {
    setAnswers(Object.fromEntries(readPicks(id).map(([question, choice]) => [question, choice])))
  }, [id])
  return {
    items,
    answers,
    save(next: Record<string, string>) {
      setAnswers(next)
      savePicks(
        id,
        items.flatMap(([question, choices, answer]) => {
          const choice = next[question]
          return choice === undefined ? [] : [[question, choice, choices[answer] === choice]]
        })
      )
    },
  }
}

export function Quiz({ id, data, quiz: saved }: Props<'Quiz'>) {
  const kept = useKeptQuiz(id, data.items)
  const quiz = saved ?? kept
  const [step, setIndex] = useState<number>()
  const [tapped, setTapped] = useState(false)
  const answers = quiz.items.map(([q, choices]) => choices.indexOf(quiz.answers[q] ?? ''))
  const open = answers.indexOf(-1)
  const index = Math.min(step ?? (open < 0 ? Infinity : open), data.items.length - 1)
  const [key, options] = quiz.items[index]!
  const picked = answers[index] === -1 ? undefined : answers[index]
  const score = data.items.filter((item, i) => answers[i] === item[2]).length
  const last = index + 1 === data.items.length
  const foot = useRef<HTMLDivElement>(null)
  const go = (step: number, from: HTMLElement) => {
    setTapped(false)
    setIndex(step)
    from.closest('section')?.querySelector('h3')?.scrollIntoView({ block: 'nearest' })
  }
  const numbered = (i: number) => (data.items.length > 1 ? `${i + 1}. ` : '')
  return (
    <section className={panel}>
      <Question
        item={data.items[index]!}
        number={numbered(index)}
        picked={picked}
        tapped={tapped}
        onShown={() => foot.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })}
        onPick={i => {
          setTapped(true)
          setIndex(index)
          quiz.save({ ...quiz.answers, [key]: options[i]! })
        }}
      />
      <div
        ref={foot}
        className={
          'scroll-mb-16 items-center gap-3 [&>button:first-child]:-ml-2 ' +
          (picked === undefined && !index ? 'hidden' : 'flex min-h-11')
        }
      >
        {last && picked !== undefined && (
          <output className="text-sm font-medium tabular-nums">
            score {score}/{data.items.length}
          </output>
        )}
        {index > 0 && (
          <button type="button" className={button} onClick={e => go(index - 1, e.currentTarget)}>
            previous
          </button>
        )}
        {picked !== undefined && (
          <button
            type="button"
            className={button}
            onClick={e => {
              if (last) {
                const answers = { ...quiz.answers }
                for (const [q] of quiz.items) delete answers[q]
                quiz.save(answers)
              }
              go((index + 1) % data.items.length, e.currentTarget)
            }}
          >
            {last ? 'try again' : 'next question'}
          </button>
        )}
      </div>
    </section>
  )
}

function Question({
  item: [question, choices, answer, why],
  number,
  picked,
  tapped,
  onPick,
  onShown,
}: {
  item: Attributes<'Quiz'>['items'][number]
  number: string
  picked?: number
  tapped: boolean
  onPick: (choice: number) => void
  onShown: () => void
}) {
  return (
    <>
      <h3 className="scroll-mt-20 text-[1.0625rem] font-semibold leading-snug">
        {number}
        {question}
      </h3>
      <div className="my-2 grid gap-2">
        {choices.map((choice, i) => (
          <button
            type="button"
            className={`flex min-h-[3.25rem] items-center gap-3 border-b py-1 text-left last:border-0 text-[.9375rem] ${picked === undefined ? 'hover:text-primary' : i === answer ? 'text-primary' : picked === i ? 'text-warning' : ''}`}
            key={i}
            disabled={picked !== undefined}
            aria-pressed={picked === i}
            onClick={() => onPick(i)}
          >
            <span className="grid size-7 shrink-0 place-items-center rounded-full bg-secondary text-sm">
              {String.fromCharCode(65 + i)}
            </span>
            {choice}
          </button>
        ))}
      </div>
      <div
        role="status"
        className={
          'grid ' +
          (picked === undefined ? 'grid-rows-[0fr]' : 'grid-rows-[1fr]') +
          (tapped
            ? ' transition-[grid-template-rows] duration-200 ease-out motion-reduce:duration-[1ms]'
            : '')
        }
        onTransitionEnd={event => event.target === event.currentTarget && onShown()}
      >
        <div className="min-h-0 overflow-hidden">
          {picked !== undefined && (
            <p className="pt-1">
              {picked === answer ? 'correct.' : `answer: ${choices[answer]}.`} {why}
            </p>
          )}
        </div>
      </div>
    </>
  )
}

export function Ask({ data, ask }: Props<'Ask'>) {
  if (!ask) return null
  return (
    <button
      className={
        button +
        ' answer-ask self-start whitespace-pre-wrap rounded-full border px-4 text-foreground'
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
