import { z } from 'zod'
import type { TaskCard, requestInput } from './vtop-contract'
import type { VtopOption, VtopProxyResult } from './vtop-proxy'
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

export function formFields(
  input: Request,
  result: VtopProxyResult,
  previous: Record<string, string> = {}
): Fields {
  const options = new Map<string, VtopOption[]>()
  if (input.kind === 'facility') {
    options.set(
      'facility',
      (result.step?.options ?? []).filter(
        o => !/registered|full|unavailable/i.test(o.description ?? '')
      )
    )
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
  const preset: Record<string, string | undefined> = {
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
  }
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
    const selected = list?.find(
      o => o.id === value || o.label.toLowerCase() === value.toLowerCase()
    )
    return {
      name,
      label: labels[name]!,
      type,
      options: list,
      value: type === 'select' ? (selected?.id ?? (list?.length === 1 ? list[0]!.id : '')) : value,
    }
  })
}

export function formError(fields: Fields, today = indiaDay(new Date())) {
  const values = Object.fromEntries(fields.map(f => [f.name, f.value]))
  for (const { type, name, label, value, options } of fields) {
    if (!value || /^-|[<>\u0000-\u001f\u007f]/.test(value)) return 'check ' + label
    if (type === 'select' && !options?.some(o => o.id === value)) return 'choose ' + label
    if (type === 'date' && (!z.iso.date().safeParse(value).success || value < today))
      return 'check the dates'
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
  if (command === 'facility')
    return rows.find(
      row => row.includes(label('facility') ?? '') && row.some(c => /^registered$/i.test(c))
    )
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
    return [values.fromDate!, values.toDate!].every(date =>
      dateForms(date).some(d => row.includes(d))
    )
  })
}
