import { getRawText, asRecord } from '@/lib/hub/guards'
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
