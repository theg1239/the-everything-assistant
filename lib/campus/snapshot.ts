import { asArray, asRecord, asText, getRawText, isRecord } from '@/lib/hub/guards'
import { extractCliTables, stripAnsiCodes } from '@/lib/hub/parsers/utils'
import { timeLabel } from './time'
import { normalizePart, snapshotCommand } from './normalize'
import type { CampusPart } from './types'

export function campusSnapshot(part: CampusPart, raw: unknown, at: Date) {
  const parsed = normalizePart(part, raw, at)
  if (!parsed) return null
  const title = part === 'da' ? 'digital assignments' : part.replace('-', ' ')
  const structured = asRecord(asRecord(raw)?.structured_data) ?? {}
  const output = getRawText(raw)
  return {
    parsed,
    snapshot: {
      command: snapshotCommand(part),
      title,
      summary: output || title,
      formatted_content: '',
      structured_data: structured,
      meta: { fetchedAt: at.toISOString() },
    },
  }
}

type RecordRow = { heading?: string; title: string; details: string[] }
const days = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']

export function snapshotRows(result: {
  command: string
  summary: string
  structured_data?: unknown
  fetchedAt?: string
}): RecordRow[] {
  const { command, summary } = result
  if (command === 'timetable' || command === 'attendance' || command === 'marks') {
    const parsed = normalizePart(command, result, new Date(result.fetchedAt ?? Date.now()))
    if (parsed?.classes) {
      return parsed.classes.map(slot => ({
        heading: days[slot.weekday],
        title: slot.title,
        details: [
          timeLabel(slot.start) + (slot.end === null ? '' : ' to ' + timeLabel(slot.end)),
          ...(slot.room ? ['room ' + slot.room] : []),
        ],
      }))
    }
    if (parsed?.courses) {
      return parsed.courses.map(({ title, faculty, attendance, marks }) => ({
        title,
        details: [
          ...(attendance
            ? [attendance.attended + '/' + attendance.total + ' attended', attendance.percent + '%']
            : []),
          ...marks.map(
            mark =>
              mark.name + ' ' + (mark.scored === null ? 'pending' : mark.scored + '/' + mark.max)
          ),
          ...(faculty ? [faculty] : []),
        ],
      }))
    }
  }
  const tables = asArray(asRecord(result.structured_data)?.tables)?.filter(isRecord)
  const records = tables?.length ? tables : extractCliTables(summary)
  return records.flatMap(table => {
    const headers = asArray(table.headers)?.map(h => asText(h)?.trim().toLowerCase())
    if (!headers) return []
    return (asArray(table.rows) ?? []).filter(Array.isArray).flatMap(row => {
      const fields = headers.flatMap((header, i) => {
        const value = stripAnsiCodes(asText(row[i]) ?? '').trim()
        if (!header || header === 'index' || !value) return []
        let label = header
        if (command === 'da' && header === 'status' && /^\d+\s*\/\s*\d+$/.test(value))
          label = 'submitted'
        if (header === 'next pending da') label = 'next due'
        return [{ label, value }]
      })
      const [first, ...rest] = fields
      if (!first) return []
      return [
        {
          heading: asText(table.heading),
          title: first.value,
          details: rest.map(f => f.label + ' ' + f.value),
        },
      ]
    })
  })
}
