import { asRecord, asText } from '@/lib/hub/guards'
import { toJsonValue } from '@/lib/json'
import { prisma } from '@/lib/prisma'
import type { VtopProxyResult } from '@/lib/vtop-proxy'
import type { CampusPart } from './types'
import { syncCampus } from './sync'
import { normalizePart, snapshotCommand } from './normalize'
import { partStatus } from './store'

export async function queryCampus(
  userId: string,
  part: CampusPart,
  force?: boolean,
  signal?: AbortSignal
): Promise<VtopProxyResult> {
  const read = async () => {
    const row = await prisma.vTOPSnapshot.findFirst({
      where: {
        userId,
        command: snapshotCommand(part),
        user: { vtopCredential: { isNot: null }, campusSync: { is: { pausedAt: null } } },
      },
      select: { data: true, fetchedAt: true },
    })
    if (!row || partStatus(part, row.fetchedAt, null, Date.now()).stale) return null
    const data = asRecord(row.data)
    if (!data || !normalizePart(part, data, row.fetchedAt)) return null
    return {
      success: true,
      data: asText(data.summary) ?? JSON.stringify(data.structured_data),
      structured_data: toJsonValue(data.structured_data),
      meta: { fetchedAt: row.fetchedAt.toISOString() },
    }
  }
  if (!force) {
    const cached = await read()
    if (cached) return cached
  }
  const code = await syncCampus(userId, { parts: [part], force, signal })
  if (code === 'ok') {
    const stored = await read()
    if (stored) return stored
  }
  return {
    success: false,
    requiresCredentials: code === 'link',
    errorKind:
      code === 'link' ? 'missing_credentials' : code === 'busy' ? 'busy' : 'vtop_unavailable',
    error:
      code === 'link'
        ? 'link your account to continue'
        : code === 'busy'
          ? 'sync already in progress'
          : 'could not refresh this part',
  }
}
