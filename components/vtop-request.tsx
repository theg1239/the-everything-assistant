'use client'

import { useState } from 'react'
import { ChevronDown } from '@/components/icons'
import { RequestSky } from './request-sky'
import type { StudentAction, TaskCard } from '@/lib/vtop-contract'
import { timeLabel } from '@/lib/campus/time'
import { priced } from '@/lib/utils'

export const plain = (s: string) => {
  const text = s
    .replace(/\s*[—–]\s*/g, ' · ')
    .replace(/\s*\([^)]*$/, '')
    .trim()
  return text === text.toUpperCase()
    ? text.replace(/\b[A-Z]{2,5}\s?\d\w*|\w+/g, word =>
        /^[A-Z]{2,5}\s?\d/.test(word) ? word : word.toLowerCase()
      )
    : text
}
export const focusRing =
  'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary'
const pill =
  'min-h-11 rounded-full px-5 text-[.9375rem] transition-transform active:scale-[.97] motion-reduce:transition-none ' +
  focusRing
export const primary = pill + ' bg-primary font-medium text-primary-foreground disabled:opacity-40'
export const secondary = pill + ' bg-foreground/[.08] hover:bg-foreground/[.12]'

type Field = NonNullable<TaskCard['fields']>[number]
type Send = (event: StudentAction) => void

const controls = ['costCentreId', 'roomTypeId', 'buildingId', 'eventId', 'fromTime']
const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5))

function dayLabel(date: string) {
  const day = new Date(date)
  const far = Math.abs(day.getTime() - Date.now()) > 180 * 86_400_000
  return day
    .toLocaleDateString('en-GB', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      year: far ? 'numeric' : undefined,
      timeZone: 'UTC',
    })
    .replace(',', '')
    .toLowerCase()
}

type Leg = { name: string; day: string; time: string }
const legsOf = (value: (name: string) => string): Leg[] => [
  { name: 'leave', day: value('fromDate'), time: value('fromTime') },
  { name: 'back', day: value('toDate'), time: value('toTime') },
]
const clock = (time: string) => (/^\d\d:\d\d/.test(time) ? timeLabel(minutes(time)) : time)
const hours = (time: string) => {
  const match = /^(\d{1,2}):(\d{2})\s*([AP]M)?/i.exec(time)
  if (!match) return ''
  const hour = match[3] ? (Number(match[1]) % 12) + (/p/i.test(match[3]) ? 12 : 0) : match[1]!
  return String(hour).padStart(2, '0') + ':' + match[2]
}
const Sky = ({ legs: [out, back] }: { legs: Leg[] }) =>
  out && back ? (
    <RequestSky from={out.day + 'T' + hours(out.time)} to={back.day + 'T' + hours(back.time)} />
  ) : null

export function RequestPass({ fields }: { fields: Field[] }) {
  const text = (name: string) => {
    const field = fields.find(f => f.name === name)
    const option = field?.options?.find(o => o.id === field.value)
    return option ? plain(option.label) : (field?.value ?? '')
  }
  const notes = fields.flatMap(f => f.options?.find(o => o.id === f.value)?.description ?? [])
  const about = [
    text('leaveCode') || text('eventId'),
    text('reason') || text('details'),
    ...notes.map(note => plain(priced(note))),
  ]
  const extra = ['roomTypeId', 'buildingId', 'appliedTo', 'costCentreId'].flatMap(name => {
    const value = text(name)
    return value ? [[fields.find(f => f.name === name)!.label, value] as const] : []
  })
  const legs = legsOf(text)
  const [out, back] = legs
  const sameDay = out!.day === back!.day
  return (
    <>
      <div className="px-5">
        <p className="text-balance text-[2rem] font-light leading-[1.15] tracking-[-.03em]">
          {text('visitingPlace') || text('venue') || text('facility')}
        </p>
        <p className="mt-1.5 text-[.9375rem] text-muted-foreground">
          {about.filter(Boolean).join(' · ')}
        </p>
      </div>
      {out!.day && (
        <div className="mt-3">
          <Sky legs={legs} />
          <div className="flex justify-between gap-3 px-5 pt-2">
            {legs.map((leg, i) => (
              <p
                key={leg.name}
                className={'text-[1.0625rem] leading-snug ' + (i ? 'text-right' : '')}
              >
                <span className="sr-only">{leg.name} </span>
                {sameDay ? clock(leg.time) : dayLabel(leg.day)}
                <span className="block text-sm text-muted-foreground">
                  {sameDay ? dayLabel(leg.day) : clock(leg.time)}
                </span>
              </p>
            ))}
          </div>
        </div>
      )}
      {!!extra.length && (
        <dl className="mt-5 space-y-1.5 px-5 text-sm">
          {extra.map(([label, value]) => (
            <div key={label} className="flex justify-between gap-6">
              <dt className="shrink-0 text-muted-foreground">{label}</dt>
              <dd className="text-right">{value}</dd>
            </div>
          ))}
        </dl>
      )}
      <div className="h-5" />
    </>
  )
}

const row =
  'flex min-h-[3.25rem] items-center justify-between gap-5 border-t border-foreground/[.07] px-5 text-[.9375rem]'
const hints: Record<string, string> = {
  visitingPlace: 'where to',
  venue: 'where',
  reason: 'why',
  details: 'what for',
}

type Typed = Record<string, { value: string; over: string }>
const typing = new Map<string, Typed>()
const withTyped = (card: TaskCard) =>
  (card.fields ?? []).map(field => {
    const typed = typing.get(card.taskId)?.[field.name]
    return typed?.over === field.value ? { ...field, value: typed.value } : field
  })

export function RequestForm({ id, card, send }: { id: string; card: TaskCard; send: Send }) {
  const [fields] = useState(() => withTyped(card))
  const hand = (event: StudentAction) => {
    typing.delete(card.taskId)
    send(event)
  }
  const [values, set] = useState(() => Object.fromEntries(fields.map(f => [f.name, f.value])))
  const read = (form: HTMLFormElement) => {
    const data = new FormData(form)
    return Object.fromEntries(fields.map(({ name }) => [name, String(data.get(name) ?? '')]))
  }
  const legs = legsOf(name => values[name] ?? '')

  function menu(f: Field, className: string) {
    return (
      <span className={'relative ' + className}>
        <select
          name={f.name}
          aria-label={f.label}
          defaultValue={f.value}
          required
          disabled={!f.options?.length}
          onChange={e => {
            if (card.command === 'nightslip' && controls.includes(f.name) && e.target.form)
              hand({ action: 'update', fields: read(e.target.form) })
          }}
          className={
            'min-h-11 w-full min-w-0 appearance-none truncate rounded-lg bg-transparent pr-6 [text-align-last:right] invalid:text-muted-foreground disabled:opacity-50 [&>option]:bg-popover ' +
            focusRing
          }
        >
          <option value="">choose</option>
          {f.options?.map(o => (
            <option key={o.id} value={o.id}>
              {[o.label, priced(o.description)].map(plain).filter(Boolean).join(' · ')}
            </option>
          ))}
        </select>
        <ChevronDown
          size={16}
          className="pointer-events-none absolute right-0 top-3.5 text-muted-foreground"
        />
      </span>
    )
  }

  function moment(name: string) {
    const f = fields.find(f => f.name === name)
    if (!f) return null
    if (f.type === 'select')
      return menu(f, 'inline-flex rounded-full bg-foreground/[.07] pl-4 pr-3')
    const value = values[name]
    return (
      <span className="relative inline-flex min-h-11 items-center whitespace-nowrap rounded-full bg-foreground/[.07] px-4 focus-within:outline focus-within:outline-2 focus-within:outline-primary hover:bg-foreground/[.11]">
        <span aria-hidden className={value ? '' : 'text-muted-foreground'}>
          {value ? (f.type === 'date' ? dayLabel(value) : clock(value)) : f.type}
        </span>
        <input
          required
          type={f.type}
          name={name}
          aria-label={f.label}
          defaultValue={f.value}
          onClick={e => e.currentTarget.showPicker?.()}
          className="absolute inset-0 w-full cursor-pointer rounded-full opacity-0"
        />
      </span>
    )
  }

  return (
    <form
      id={id}
      method="dialog"
      onInput={e => {
        const next = read(e.currentTarget)
        set(next)
        typing.set(
          card.taskId,
          Object.fromEntries(
            (card.fields ?? []).map(f => [f.name, { value: next[f.name] ?? '', over: f.value }])
          )
        )
      }}
      onSubmit={e => {
        e.preventDefault()
        hand({ action: 'review', fields: read(e.currentTarget) })
      }}
    >
      <Sky legs={legs} />
      {fields.map(f => {
        if (/^(from|to)(Date|Time)$/.test(f.name)) return null
        if (f.type === 'select')
          return (
            <div key={f.name} className={row}>
              <span className="shrink-0 text-muted-foreground">{f.label}</span>
              {menu(f, 'min-w-0 flex-1 text-right')}
            </div>
          )
        return (
          <label key={f.name} className={row + ' cursor-text'}>
            <span className="shrink-0 text-muted-foreground">{f.label}</span>
            <input
              required
              name={f.name}
              defaultValue={f.value}
              placeholder={hints[f.name]}
              autoComplete="off"
              maxLength={['reason', 'details'].includes(f.name) ? 500 : 150}
              className="min-h-11 w-full min-w-0 bg-transparent text-right text-base placeholder:text-muted-foreground focus:outline-none sm:text-[.9375rem]"
            />
          </label>
        )
      })}
      {fields.some(f => f.name === 'fromDate') &&
        (
          [
            ['leave', 'fromDate', 'fromTime'],
            ['back', 'toDate', 'toTime'],
          ] as const
        ).map(([title, date, time]) => (
          <div key={title} className={row + ' !min-h-[3.75rem]'}>
            <span className="text-muted-foreground">{title}</span>
            <span className="flex gap-1.5">
              {moment(date)}
              {moment(time)}
            </span>
          </div>
        ))}
    </form>
  )
}
