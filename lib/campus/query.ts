import { asRecord, asText } from '@/lib/hub/guards'
import { toJsonValue } from '@/lib/json'
import { prisma } from '@/lib/prisma'
import { lifetime } from '@/worker/lifetime'
import type { VtopProxyResult } from '@/lib/vtop-schema'
import type { CampusPart } from './types'
import { whenFree } from './login'
import { partErrors, syncCampus } from './sync'
import { normalizePart, snapshotCommand } from './normalize'
import { outdated } from './pace'

const restMs = 25_000

function readFirst(userId: string, part: CampusPart, signal?: AbortSignal) {
  const visit = new AbortController()
  const stop = () => visit.abort()
  if (signal?.aborted) stop()
  signal?.addEventListener('abort', stop, { once: true })
  return new Promise<Awaited<ReturnType<typeof syncCampus>>>(resolve => {
    let rest: ReturnType<typeof setTimeout> | undefined
    const task = syncCampus(userId, {
      parts: [part],
      force: true,
      also: true,
      signal: visit.signal,
      onPart(read, { error }) {
        if (read !== part || rest || (error && !Object.values(partErrors).includes(error))) return
        signal?.removeEventListener('abort', stop)
        rest = setTimeout(stop, restMs)
        resolve(error ? 'unavailable' : 'ok')
      },
    }).then(code => {
      clearTimeout(rest)
      signal?.removeEventListener('abort', stop)
      resolve(code)
    })
    lifetime.getStore()?.waitUntil(task)
  })
}

export async function queryCampus(
  userId: string,
  part: CampusPart,
  force?: boolean,
  signal?: AbortSignal
): Promise<VtopProxyResult> {
  const asked = Date.now()
  const read = async (old = false) => {
    const row = await prisma.vTOPSnapshot.findFirst({
      where: {
        userId,
        command: snapshotCommand(part),
        user: { vtopCredential: { isNot: null }, campusSync: { is: { pausedAt: null } } },
      },
      select: { data: true, fetchedAt: true },
    })
    if (!row || (!old && outdated(part, row.fetchedAt, Date.now()))) return null
    const data = asRecord(row.data)
    if (!data || !normalizePart(part, data, row.fetchedAt)) return null
    const minutes = Math.round((asked - +row.fetchedAt) / 60_000)
    const message =
      old && !force && outdated(part, row.fetchedAt, asked)
        ? 'not refreshed: VTOP did not answer. tell the student when this was read.'
        : force && +row.fetchedAt < asked
          ? `not refreshed: VTOP was already checked ${minutes < 1 ? 'less than a minute' : minutes + ' min'} ago and is read at most every 10 minutes. tell the student when this was read.`
          : 'records ready'
    return {
      success: true,
      message,
      data: asText(data.summary) ?? JSON.stringify(data.structured_data),
      structured_data: toJsonValue(data.structured_data),
      meta: { fetchedAt: row.fetchedAt.toISOString() },
    }
  }
  if (!force) {
    const cached = await read()
    if (cached) return cached
  }
  const code = await whenFree(() => readFirst(userId, part, signal), signal)
  if (code === 'ok' || !force) {
    const stored = await read(true)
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
        ? 'link your account to continue'
        : code === 'busy'
          ? 'sync already in progress'
          : 'could not refresh this part',
  }
}
