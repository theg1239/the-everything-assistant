import { z } from 'zod'
import type { TaskCard, requestChanges, requestInput } from './vtop-contract'
import type { VtopOption, VtopProxyResult } from './vtop-schema'
import { indiaDay } from './campus/time'

type Request = z.infer<typeof requestInput>
type Fields = NonNullable<TaskCard['fields']>
const labels: Record<string, string> = {
  leaveCode: 'leave type',
  visitingPlace: 'destination',
  reason: 'reason',
  details: 'reason',
  fromDate: 'from',
  fromTime: 'departure time',
  toDate: 'until',
  toTime: 'return time',
  costCentreId: 'department',
  appliedTo: 'approver',
  roomTypeId: 'venue type',
  buildingId: 'building',
  venue: 'venue',
  eventId: 'event',
  facility: 'facility',
}

const asked = (input: z.infer<typeof requestChanges>): Record<string, string | undefined> => ({
  leaveCode: input.type,
  facility: input.type,
  visitingPlace: input.place,
  venue: input.place,
  reason: input.reason,
  details: input.reason,
  fromDate: input.fromDate,
  fromTime: input.fromTime,
  toDate: input.toDate,
  toTime: input.toTime,
})

const clock = (time: string) =>
  time.replace(
    /^(\d{1,2}):(\d{2}) (AM|PM)$/i,
    (_, h, m, period) =>
      String((Number(h) % 12) + (period.toUpperCase() === 'PM' ? 12 : 0)).padStart(2, '0') + ':' + m
  )

const optionFor = (options: VtopOption[], value: string) =>
  options.find(({ id, label }) =>
    [id, label, clock(id), clock(label)].some(text => text.toLowerCase() === value.toLowerCase())
  )

export function changedFields(fields: Fields, changes: z.infer<typeof requestChanges>) {
  const wanted = asked(changes)
  return Object.fromEntries(
    fields.map(({ name, value, options }) => {
      const next = wanted[name]
      if (next === undefined) return [name, value]
      return [name, options ? (optionFor(options, next)?.id ?? '') : next]
    })
  )
}

export function facilities(result: VtopProxyResult) {
  const { open = [], closed = [] } = Object.groupBy(result.step?.options ?? [], o =>
    /registered|full|unavailable/i.test(o.description ?? '') ? 'closed' : 'open'
  )
  return { open, closed }
}

export function formFields(
  input: Request,
  result: VtopProxyResult,
  previous: Record<string, string> = {}
): Fields {
  const options = new Map<string, VtopOption[]>()
  if (input.kind === 'facility') {
    options.set('facility', facilities(result).open)
  } else {
    for (const [name, id, label] of result.tables?.[0]?.rows ?? []) {
      if (!name || !id || !label || !Object.hasOwn(labels, name)) continue
      const values = options.get(name) ?? []
      if (!values.some(o => o.id === id)) values.push({ id, label })
      options.set(name, values)
    }
  }
  const fields =
    input.kind === 'facility'
      ? ['facility']
      : [
          ...(input.kind === 'leave'
            ? ['leaveCode', 'visitingPlace', 'reason']
            : [
                'costCentreId',
                'appliedTo',
                'roomTypeId',
                ...(options.has('buildingId') ? ['buildingId'] : []),
                'venue',
                'eventId',
                'details',
              ]),
          'fromDate',
          'fromTime',
          'toDate',
          'toTime',
        ]
  const preset = asked(input)
  return fields.map(name => {
    const list = options.get(name)
    const value = previous[name] ?? preset[name] ?? ''
    const type = list
      ? 'select'
      : name.endsWith('Date')
        ? 'date'
        : name.endsWith('Time')
          ? 'time'
          : ['reason', 'details', 'visitingPlace', 'venue'].includes(name)
            ? 'text'
            : 'select'
    const selected = list && optionFor(list, value)
    return {
      name,
      label: labels[name]!,
      type,
      options: list,
      value:
        type === 'select'
          ? (selected?.id ??
            (name !== 'facility' && !value && list?.length === 1 ? list[0]!.id : ''))
          : value,
    }
  })
}

export function formError(fields: Fields, today = indiaDay(new Date())) {
  const values = Object.fromEntries(fields.map(f => [f.name, f.value]))
  for (const { type, name, label, value, options } of fields) {
    if (!value || /^-|[<>\u0000-\u001f\u007f]/.test(value)) return 'check ' + label
    if (type === 'select' && !options?.some(o => o.id === value)) return 'choose ' + label
    if (type === 'date' && !z.iso.date().safeParse(value).success) return 'check the dates'
    if (type === 'date' && value < today) return 'choose a day from today on'
    if (type === 'time' && !z.iso.time({ precision: -1 }).safeParse(value).success)
      return 'check the times'
    if (
      type === 'text' &&
      (!/[\p{L}\p{N}]/u.test(value) ||
        value.length > (['venue', 'visitingPlace'].includes(name) ? 150 : 500))
    )
      return 'check ' + label
  }
  if (values.fromDate && values.fromDate + values.fromTime! >= values.toDate! + values.toTime!)
    return 'choose a return after departure'
  return undefined
}

function dateForms(day: string) {
  const [year, month, date] = day.split('-')
  return [
    day,
    date + '/' + month + '/' + year?.slice(-2),
    date + '/' + month + '/' + year,
    date +
      '-' +
      new Date(day).toLocaleDateString('en-GB', { month: 'short', timeZone: 'UTC' }) +
      '-' +
      year,
  ]
}

export function receipt(command: string, fields: Fields, result: VtopProxyResult) {
  const values = Object.fromEntries(fields.map(f => [f.name, f.value]))
  const label = (name: string) =>
    fields.find(f => f.name === name)?.options?.find(o => o.id === values[name])?.label
  const rows = result.tables?.flatMap(table => table.rows) ?? []
  if (command === 'facility') {
    const name = label('facility')
    if (!name) return
    const listed = result.step?.options?.find(
      o => o.label === name && /\bregistered\b/i.test(o.description ?? '')
    )
    return (
      rows.find(row => row.includes(name) && row.some(c => /^registered\b/i.test(c))) ??
      (listed ? [name, listed.description!] : undefined)
    )
  }
  return rows.find(row => {
    if (
      !row.includes(values.reason ?? values.details ?? '') ||
      !row.some(c => /^(pending|approved|submitted)/i.test(c))
    )
      return false
    if (
      command === 'leave' &&
      (!row.includes(values.visitingPlace!) ||
        !row.some(c => [label('leaveCode'), values.leaveCode].includes(c)))
    )
      return false
    if (command === 'nightslip') {
      if (
        !row.includes(label('eventId') ?? values.eventId!) ||
        !row.includes(label('venue') ?? values.venue!)
      )
        return false
      if (!row.includes(clock(values.fromTime!) + ' to ' + clock(values.toTime!))) return false
    }
    const from = command === 'leave' ? 3 : 4
    return (
      dateForms(values.fromDate!).includes(row[from]!) &&
      dateForms(values.toDate!).includes(row[from + 1]!)
    )
  })
}
