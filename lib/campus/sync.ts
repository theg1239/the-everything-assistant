import { prisma } from '@/lib/prisma'
import { isRecord } from '@/lib/json'
import { omitVtopCredentials } from '@/lib/sanitize-tools'
import { callVtopSync } from '@/lib/vtop-proxy'
import { listVTOPSnapshots } from '@/lib/vtop-snapshots'
import { classifyVtopFailure } from '@/lib/vtop-errors'
import type { HubVTOPCommand } from '@/types/hub'
import { campusPart, normalizePart } from './normalize'
import { withCampusLogin, pauseLogin } from './login'
import { historyMs, partStatus } from './store'
import { campusChanges } from './changes'
import { campusSnapshot } from './snapshot'
import { CAMPUS_PARTS, type CampusPart, type PartStatus } from './types'

export type SyncOptions = {
  /** Defaults to every part whose data is older than its own limit. */
  parts?: readonly CampusPart[]
  /** Refresh even when the stored data is still fresh. */
  force?: boolean
  onPart?: (part: CampusPart, status: PartStatus) => void
  signal?: AbortSignal
}

type Outcome = 'ok' | 'link' | 'busy' | 'unavailable'

export function syncCampus(userId: string, options: SyncOptions = {}): Promise<Outcome> {
  return syncSnapshots(userId, options.parts ?? CAMPUS_PARTS, options)
}

type Extra = (command: HubVTOPCommand, result: unknown) => Promise<void>

/** Non-campus hub commands can ride along in the same login. */
export async function syncSnapshots(
  userId: string,
  commands: readonly HubVTOPCommand[],
  options: SyncOptions,
  extra?: Extra
): Promise<Outcome> {
  try {
    return await withCampusLogin<Outcome>(userId, async login => {
      const saved = await listVTOPSnapshots(userId, [...commands])
      const previous = new Map(saved.map(row => [row.command, row]))
      const pending = new Set(
        commands.filter(command => {
          const part = campusPart(command)
          const row = previous.get(command)
          return (
            !part ||
            options.force ||
            !row ||
            partStatus(part, row.fetchedAt, null, Date.now()).stale ||
            !normalizePart(part, row.data, row.fetchedAt)
          )
        })
      )
      if (!pending.size) return 'ok'
      const { claimedAt, errors } = login
      let stored = 0

      async function fail(parts: CampusPart[], error: string) {
        if (!parts.length) return
        for (const part of parts) errors[part] = error
        await prisma.campusSync.update({ where: { userId, claimedAt }, data: { errors } })
        for (const part of parts) {
          pending.delete(part)
          options.onPart?.(part, partStatus(part, previous.get(part)?.fetchedAt, error, Date.now()))
        }
      }

      try {
        const response = await callVtopSync(login.credentials, [...pending], options)
        for await (const entry of streamEntries(response)) {
          if (
            classifyVtopFailure(entry) === 'auth_rejected' ||
            classifyVtopFailure(entry.result) === 'auth_rejected'
          ) {
            await pauseLogin(login)
            pending.clear()
            return 'link'
          }
          if (!response.ok || entry.type === 'error') return 'unavailable'
          if (entry.type === 'done') break
          const command = commands.find(c => c === entry.command)
          if (entry.type !== 'entry' || !command || !pending.has(command)) continue
          const part = campusPart(command)
          if (!part) {
            pending.delete(command)
            if (entry.success === true && extra) {
              await extra(command, entry.result)
              stored++
            }
            continue
          }
          const at = new Date()
          const value = entry.success === true && campusSnapshot(part, entry.result, at)
          if (!value) {
            await fail(
              [part],
              entry.success === true ? 'could not read this result' : 'could not refresh this part'
            )
            continue
          }
          const row = previous.get(part)
          const changes = campusChanges(
            row ? normalizePart(part, row.data, row.fetchedAt) : null,
            value.parsed
          )
          delete errors[part]
          // The claim, saved value and its changes commit in one round trip. A late
          // response after a re-link or lease takeover has no owner and writes nothing.
          const saved = await prisma.$queryRaw<{ id: string }[]>`
            WITH owner AS (
              UPDATE campus_syncs SET errors=${JSON.stringify(errors)}::jsonb, "updatedAt"=${at}
              WHERE "userId"=${userId} AND "claimedAt"=${claimedAt} AND "pausedAt" IS NULL
              RETURNING "userId"
            ), snapshot AS (
              INSERT INTO vtop_snapshots (id,"userId",command,data,"fetchedAt")
              SELECT gen_random_uuid()::STRING,"userId",${part},${JSON.stringify(value.snapshot)}::jsonb,${at} FROM owner
              ON CONFLICT ("userId",command) DO UPDATE SET data=excluded.data, "fetchedAt"=excluded."fetchedAt"
              RETURNING id
            ), changes AS (
              INSERT INTO campus_changes (id,"userId",kind,course,text,at)
              SELECT gen_random_uuid()::STRING,"userId",item->>'kind',item->>'course',item->>'text',${at}
              FROM owner CROSS JOIN jsonb_array_elements(${JSON.stringify(changes)}::jsonb) AS items(item) RETURNING id
            ) SELECT id FROM snapshot`
          if (!saved.length) return 'busy'
          pending.delete(command)
          stored++
          options.onPart?.(part, partStatus(part, at, null, +at))
        }
      } finally {
        await fail(
          [...pending].flatMap(command => campusPart(command) ?? []),
          'sync interrupted'
        )
      }
      await prisma.campusChange.deleteMany({
        where: { userId, at: { lt: new Date(Date.now() - historyMs) } },
      })
      return stored ? 'ok' : 'unavailable'
    })
  } catch (error) {
    console.warn('[campus] sync unavailable', error instanceof Error ? error.name : 'unknown')
    return 'unavailable'
  }
}

async function* streamEntries(response: Response) {
  if (!response.body) return
  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  try {
    while (true) {
      const { done, value } = await reader.read()
      buffer += decoder.decode(value, { stream: !done })
      const lines = buffer.split('\n')
      buffer = done ? '' : lines.pop()!
      for (const line of lines) {
        if (!line.trim()) continue
        const entry: unknown = JSON.parse(line, omitVtopCredentials)
        if (isRecord(entry)) yield entry
      }
      if (done) break
    }
  } finally {
    await reader.cancel().catch(() => {})
  }
}
