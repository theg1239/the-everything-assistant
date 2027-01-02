import { asRecord, asText } from '@/lib/hub/guards'
import { toJsonValue } from '@/lib/json'
import { prisma } from '@/lib/prisma'
import { lifetime } from '@/worker/lifetime'
import type { VtopProxyResult } from '@/lib/vtop-schema'
import type { CampusPart } from './types'
import { whenFree } from './login'
import { partErrors, syncCampus } from './sync'
import { normalizePart, snapshotCommand } from './normalize'
import { askGap, outdated } from './pace'
import { indiaClock, indiaDay, timeLabel } from './time'

const restMs = 25_000
const slowRestMs = 12_000
const patienceMs = 8_000
const freshPatienceMs = 30_000
const noteMs = 10_000

type Ask = {
  fresh?: boolean
  signal?: AbortSignal
  patience?: number
  progress?: (message: string) => void
}

function readAt(at: Date) {
  const clock = indiaClock(at)
  return `${indiaDay(at)}, ${timeLabel(clock.getUTCHours() * 60 + clock.getUTCMinutes())}`
}

function readFirst(userId: string, part: CampusPart, visit: AbortController, answered: () => void) {
  return new Promise<Awaited<ReturnType<typeof syncCampus>>>(resolve => {
    let rest: ReturnType<typeof setTimeout> | undefined
    const task = syncCampus(userId, {
      parts: [part],
      force: true,
      also: true,
      signal: visit.signal,
      onPart(read, { error }) {
        if (read !== part || rest || (error && !Object.values(partErrors).includes(error))) return
        answered()
        rest = setTimeout(() => visit.abort(), restMs)
        resolve(error ? 'unavailable' : 'ok')
      },
    }).then(code => {
      clearTimeout(rest)
      answered()
      resolve(code)
    })
    lifetime.getStore()?.waitUntil(task)
  })
}

export async function queryCampus(
  userId: string,
  part: CampusPart,
  { fresh, signal, patience = fresh ? freshPatienceMs : patienceMs, progress }: Ask = {}
): Promise<VtopProxyResult> {
  const asked = Date.now()
  const visit = new AbortController()
  const stop = () => visit.abort()
  const answered = () => signal?.removeEventListener('abort', stop)
  if (signal?.aborted) stop()
  signal?.addEventListener('abort', stop, { once: true })
  const read = async (old?: 'slow' | 'done') => {
    const row = await prisma.vTOPSnapshot.findFirst({
      where: {
        userId,
        command: snapshotCommand(part),
        user: { vtopCredential: { isNot: null }, campusSync: { is: { pausedAt: null } } },
      },
      select: {
        data: true,
        fetchedAt: true,
        user: { select: { campusSync: { select: { errors: true } } } },
      },
    })
    if (!row || (!old && outdated(part, row.fetchedAt, Date.now()))) return null
    const data = asRecord(row.data)
    if (!data || !normalizePart(part, data, row.fetchedAt)) return null
    const minutes = Math.round((asked - +row.fetchedAt) / 60_000)
    const failed = !!asRecord(row.user.campusSync?.errors)?.[part]
    const why =
      old === 'slow'
        ? 'VTOP is slow right now and is still being read, so it may be there if they ask again in a minute'
        : fresh && !failed && minutes * 60_000 <= askGap
          ? `VTOP was already checked ${minutes < 1 ? 'less than a minute' : minutes + ' min'} ago and is read at most every 10 minutes`
          : 'VTOP did not give this record just now. other records may still work, and this one can be tried again in about 3 minutes'
    const kept = fresh ? +row.fetchedAt < asked : outdated(part, row.fetchedAt, asked)
    return {
      success: true,
      message: kept
        ? `not refreshed: ${why}. this copy was read on ${readAt(row.fetchedAt)}. tell the student both.`
        : 'records ready',
      data: asText(data.summary) ?? JSON.stringify(data.structured_data),
      structured_data: toJsonValue(data.structured_data),
      meta: { fetchedAt: row.fetchedAt.toISOString() },
    }
  }
  const reading = whenFree(
    async () => (!fresh && (await read()) ? 'ok' : readFirst(userId, part, visit, answered)),
    visit.signal
  )
  const note = setTimeout(
    () => progress?.('still waiting for vtop'),
    Math.min(noteMs, patience / 2)
  )
  let timer: ReturnType<typeof setTimeout> | undefined
  const late = new Promise<'late'>(resolve => {
    timer = setTimeout(() => resolve('late'), patience)
  })
  const first = await Promise.race([reading, late])
  clearTimeout(timer)
  const older = first === 'late' && (await read('slow'))
  if (older) {
    clearTimeout(note)
    const leave = setTimeout(stop, slowRestMs)
    lifetime.getStore()?.waitUntil(reading.finally(() => clearTimeout(leave)))
    return older
  }
  const code = await reading
  clearTimeout(note)
  if (!fresh || code === 'ok' || code === 'unavailable') {
    const stored = await read('done')
    if (stored) return stored
  }
  if (code === 'captcha_failed')
    return { success: false, errorKind: code, error: 'the sign-in check failed. try again later.' }
  return {
    success: false,
    requiresCredentials: code === 'link',
    errorKind:
      code === 'link'
        ? 'missing_credentials'
        : code === 'busy'
          ? 'busy'
          : code === 'ok'
            ? 'recent_failure'
            : 'vtop_unavailable',
    error:
      code === 'link'
        ? 'link VTOP to continue'
        : code === 'busy'
          ? 'sync already in progress'
          : 'could not refresh this part',
  }
}
