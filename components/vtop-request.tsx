'use client'

import { ArrowRight, ChevronDown } from 'lucide-react'
import type { StudentAction, TaskCard } from '@/lib/vtop-contract'
import { timeLabel } from '@/lib/campus/time'

/** VTOP shouts. Room and course codes keep their capitals. */
export const plain = (s: string) =>
  s
    .replace(/\s*[—–]\s*/g, ' · ')
    .replace(/\b[A-Z]{2,5}\s?\d\w*|\w+/g, word =>
      /^[A-Z]{2,5}\s?\d/.test(word) ? word : word.toLowerCase()
    )
export const focusRing =
  'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary'
export const primary =
  'min-h-12 rounded-2xl bg-primary px-5 text-[15px] font-medium text-primary-foreground transition-transform active:scale-[.98] disabled:opacity-50 motion-reduce:transition-none ' +
  focusRing
export const secondary =
  'min-h-12 rounded-2xl bg-foreground/[.08] px-5 text-[15px] font-medium hover:bg-foreground/[.12] ' +
  focusRing
export const input =
  'block min-h-12 w-full min-w-0 rounded-2xl bg-well px-4 text-base text-foreground shadow-press ' +
  focusRing

type Field = NonNullable<TaskCard['fields']>[number]
type Send = (event: StudentAction) => void

// These choices change what the night slip form offers next.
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

function lengthLabel(from: string, fromTime: string, to: string, toTime: string) {
  const nights = Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000)
  if (nights) return nights + (nights === 1 ? ' night' : ' nights')
  const total = minutes(toTime) - minutes(fromTime)
  const hours = Math.floor(total / 60)
  return [hours && hours + ' hr', total % 60 && (total % 60) + ' min'].filter(Boolean).join(' ')
}

/** Every value that will be sent, laid out as a trip instead of a record. */
export function RequestPass({ fields }: { fields: Field[] }) {
  const text = (name: string) => {
    const field = fields.find(f => f.name === name)
    if (!field?.value) return ''
    const option = field.options?.find(o => o.id === field.value)
    return option ? plain(option.label) : field.value
  }
  const raw = (name: string) => fields.find(f => f.name === name)?.value ?? ''
  const place = text('visitingPlace') || text('venue') || text('facility')
  const notes = fields.flatMap(f => f.options?.find(o => o.id === f.value)?.description ?? [])
  const about = [
    text('leaveCode'),
    text('eventId'),
    text('reason') || text('details'),
    ...notes.map(plain),
  ]
  const extra = ['roomTypeId', 'appliedTo', 'buildingId', 'costCentreId'].flatMap(name => {
    const value = text(name)
    return value ? [[fields.find(f => f.name === name)!.label, value] as const] : []
  })
  const [from, to] = [raw('fromDate'), raw('toDate')]
  const sameDay = from === to
  const stops = [
    ['leave', from, raw('fromTime')],
    ['back', to, raw('toTime')],
  ] as const
  return (
    <div className="space-y-7">
      <div>
        <p className="text-balance text-[2rem] font-light leading-[1.15] tracking-[-.03em]">
          {place}
        </p>
        <p className="mt-2 text-[15px] text-muted-foreground">
          {about.filter(Boolean).join(' · ')}
        </p>
      </div>
      {from && (
        <div className="grid grid-cols-[auto_minmax(2rem,1fr)_auto] items-center gap-x-4">
          {stops.map(([label, day, time], i) => {
            const clock = timeLabel(minutes(time))
            return (
              <div key={label} className={i ? 'order-3' : 'order-1'}>
                <p className="text-[13px] text-muted-foreground">{label}</p>
                <p className="mt-1 whitespace-nowrap text-xl tracking-[-.02em]">
                  {sameDay ? clock : dayLabel(day)}
                </p>
                <p className="text-[15px] text-muted-foreground">
                  {sameDay ? dayLabel(day) : clock}
                </p>
              </div>
            )
          })}
          <div className="order-2 text-center text-[13px] text-muted-foreground">
            {lengthLabel(from, raw('fromTime'), to, raw('toTime'))}
            <span aria-hidden className="mt-1.5 flex items-center">
              <i className="size-1.5 rounded-full bg-primary" />
              <i className="h-px flex-1 bg-primary/50" />
              <ArrowRight size={14} className="-ml-1.5 text-primary" />
            </span>
          </div>
        </div>
      )}
      {!!extra.length && (
        <dl className="grid grid-cols-2 gap-x-4 gap-y-4 text-[15px]">
          {extra.map(([label, value]) => (
            <div key={label}>
              <dt className="text-[13px] text-muted-foreground">{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  )
}

export function RequestForm({ card, send }: { card: TaskCard; send: Send }) {
  const fields = card.fields ?? []
  const values = (form: HTMLFormElement) =>
    Object.fromEntries(fields.map(({ name }) => [name, String(new FormData(form).get(name) ?? '')]))
  const change = (name: string, form: HTMLFormElement | null) => {
    if (card.command === 'nightslip' && controls.includes(name) && form)
      send({ action: 'update', fields: values(form) })
  }
  const legs = [
    ['leave', 'fromDate', 'fromTime'],
    ['back', 'toDate', 'toTime'],
  ] as const
  const label = 'mb-1.5 block text-[13px] text-muted-foreground'
  const menu = (f: Field, named?: boolean) => (
    <span key={f.name} className="relative block">
      <select
        className={input + ' appearance-none truncate !pr-11'}
        name={f.name}
        aria-label={named ? f.label : undefined}
        defaultValue={f.value}
        required
        disabled={!f.options?.length}
        onChange={e => change(f.name, e.target.form)}
      >
        <option value="">choose</option>
        {f.options?.map(o => (
          <option key={o.id} value={o.id}>
            {plain([o.label, o.description].filter(Boolean).join(' · '))}
          </option>
        ))}
      </select>
      <ChevronDown
        aria-hidden
        size={16}
        className="pointer-events-none absolute right-4 top-4 text-muted-foreground"
      />
    </span>
  )
  return (
    <form
      // Before React loads, this keeps an early submit from reloading the page.
      method="dialog"
      className="space-y-5"
      onSubmit={e => {
        e.preventDefault()
        send({ action: 'review', fields: values(e.currentTarget) })
      }}
    >
      {fields.map(f => {
        if (/^(from|to)(Date|Time)$/.test(f.name)) return null
        if (f.type === 'text')
          return (
            <label key={f.name} className="block">
              <span className={label}>{f.label}</span>
              <input
                required
                name={f.name}
                defaultValue={f.value}
                maxLength={['reason', 'details'].includes(f.name) ? 500 : 150}
                className={input}
              />
            </label>
          )
        const options = f.options ?? []
        if (options.length > 1 && options.length < 7 && options.every(o => o.label.length < 25))
          return (
            <fieldset key={f.name}>
              <legend className={label}>{f.label}</legend>
              <div className="flex flex-wrap gap-2">
                {options.map(o => (
                  <label key={o.id} className="cursor-pointer">
                    <input
                      required
                      type="radio"
                      name={f.name}
                      value={o.id}
                      defaultChecked={o.id === f.value}
                      onChange={e => change(f.name, e.target.form)}
                      className="peer sr-only"
                    />
                    <span className="flex min-h-11 items-center rounded-full bg-foreground/[.07] px-4 text-[15px] hover:bg-foreground/[.11] peer-checked:bg-primary peer-checked:text-primary-foreground peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-primary">
                      {plain(o.label)}
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
          )
        return (
          <label key={f.name} className="block">
            <span className={label}>{f.label}</span>
            {menu(f)}
          </label>
        )
      })}
      {fields.some(f => f.name === 'fromDate') &&
        legs.map(([title, date, time]) => (
          <fieldset key={title}>
            <legend className={label}>{title}</legend>
            <div className="grid grid-cols-2 gap-2">
              {[date, time].map(name => {
                const f = fields.find(f => f.name === name)
                if (!f) return null
                if (f.type === 'select') return menu(f, true)
                return (
                  <input
                    key={name}
                    required
                    aria-label={f.label}
                    name={name}
                    type={f.type}
                    defaultValue={f.value}
                    className={input + ' !px-3'}
                  />
                )
              })}
            </div>
          </fieldset>
        ))}
      <button type="submit" className={primary + ' w-full'}>
        review
      </button>
    </form>
  )
}
