import { prisma } from '@/lib/prisma'
import { isRecord } from '@/lib/json'
import { omitVtopCredentials } from '@/lib/sanitize-tools'
import { callVtopSync } from '@/lib/vtop-proxy'
import { listVTOPSnapshots } from '@/lib/vtop-snapshots'
import { AUTH_REJECTED_ERROR_KINDS } from '@/lib/vtop-errors'
import type { HubVTOPCommand } from '@/types/hub'
import { campusPart, normalizePart, resultShape, snapshotCommand } from './normalize'
import { withCampusLogin, pauseLogin, type Login } from './login'
import { shouldRead } from './pace'
import { historyMs, partStatus } from './store'
import { campusChanges } from './changes'
import { campusSnapshot } from './snapshot'
import { CAMPUS_PARTS, type CampusPart, type PartStatus } from './types'

export type SyncOptions = {
  /** Defaults to stale batch commands. Course pages run separately through refreshLectures. */
  parts?: readonly CampusPart[]
  /** The student asked. Reads again unless the saved copy is only minutes old. */
  force?: boolean
  onPart?: (part: CampusPart, status: PartStatus) => void
  signal?: AbortSignal
}

type Outcome = 'ok' | 'link' | 'busy' | 'unavailable' | 'captcha_failed'

function proxyCommand(part: CampusPart): HubVTOPCommand | null {
  const command = snapshotCommand(part)
  return command === 'lectures' ? null : command
}

export function proxyParts(parts: readonly CampusPart[]): HubVTOPCommand[] {
  return parts.flatMap(part => proxyCommand(part) ?? [])
}

export function syncCampus(userId: string, options: SyncOptions = {}): Promise<Outcome> {
  return syncSnapshots(userId, proxyParts(options.parts ?? CAMPUS_PARTS), options)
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
    const [saved, last] = await Promise.all([
      listVTOPSnapshots(userId, [...commands]),
      prisma.campusSync.findUnique({
        where: { userId },
        select: { updatedAt: true, pausedAt: true, errors: true },
      }),
    ])
    const previous = new Map(saved.map(row => [campusPart(row.command) ?? row.command, row]))
    const pending = new Set(
      commands.filter(command => {
        const part = campusPart(command)
        if (!part) return true
        const row = previous.get(part)
        const at = row && normalizePart(part, row.data, row.fetchedAt) ? row.fetchedAt : null
        return shouldRead(part, { at, visited: last?.updatedAt, asked: options.force }, Date.now())
      })
    )
    // Decide before claiming the login, so a page that needs nothing never signs in.
    if (!pending.size && !last?.pausedAt) {
      if (isRecord(last?.errors) && last.errors.login === 'captcha_failed') return 'captcha_failed'
      return 'ok'
    }
    return await withCampusLogin<Outcome>(userId, async login => {
      const { claimedAt, errors } = login
      delete errors.login
      let stored = 0

      async function fail(parts: CampusPart[], error: string) {
        if (!parts.length) return
        for (const part of parts) errors[part] = error
        await prisma.campusSync.update({ where: { userId, claimedAt }, data: { errors } })
        for (const part of parts) {
          pending.delete(proxyCommand(part)!)
          options.onPart?.(
            part,
            partStatus(part, previous.get(part)?.fetchedAt, error, Date.now(), claimedAt)
          )
        }
      }

      const extras = new Map<HubVTOPCommand, unknown>()
      let complete = false
      try {
        const response = await callVtopSync(login.credentials, [...pending], options)
        for await (const entries of streamBatches(response)) {
          const batch = new Map<CampusPart, Record<string, unknown>>()
          let rejected: string | undefined
          for (const entry of entries) {
            const kinds = [entry.errorKind, isRecord(entry.result) && entry.result.errorKind]
            rejected = kinds.find(
              (kind): kind is string =>
                typeof kind === 'string' && AUTH_REJECTED_ERROR_KINDS.has(kind)
            )
            if (rejected) break
            if (kinds.includes('captcha_failed')) {
              errors.login = 'captcha_failed'
              break
            }
            if (!response.ok || entry.type === 'error') {
              console.warn('[campus] sync refused', response.status, entry.errorKind, entry.field)
              break
            }
            if (entry.type === 'done') {
              complete = true
              break
            }
            const command = commands.find(c => c === entry.command)
            if (entry.type !== 'entry' || !command || !pending.has(command)) continue
            const part = campusPart(command)
            if (part) batch.set(part, entry)
            else if (entry.success === true) extras.set(command, entry.result)
          }
          if (batch.size) {
            const at = new Date()
            const snapshots = []
            const changes = []
            for (const [part, entry] of batch) {
              const value = entry.success === true && campusSnapshot(part, entry.result, at)
              if (!value) {
                if (entry.success === true)
                  console.warn(
                    '[campus] unreadable',
                    part,
                    JSON.stringify(resultShape(entry.result))
                  )
                errors[part] =
                  entry.success === true
                    ? 'could not read this result'
                    : 'could not refresh this part'
                continue
              }
              const row = previous.get(part)
              changes.push(
                ...campusChanges(
                  row ? normalizePart(part, row.data, row.fetchedAt) : null,
                  value.parsed
                )
              )
              snapshots.push(value.snapshot)
              delete errors[part]
            }
            if (!(await commitBatch(login, at, snapshots, changes))) return 'busy'
            stored += snapshots.length
            for (const part of batch.keys()) {
              pending.delete(proxyCommand(part)!)
              const synced = errors[part] ? previous.get(part)?.fetchedAt : at
              options.onPart?.(part, partStatus(part, synced, errors[part], +at, claimedAt))
            }
          }
          if (rejected) {
            await pauseLogin(login, rejected)
            pending.clear()
            return 'link'
          }
          if (errors.login === 'captcha_failed') return 'captcha_failed'
          if (complete || !response.ok) break
        }
      } finally {
        await fail(
          [...pending].flatMap(command => campusPart(command) ?? []),
          errors.login === 'captcha_failed'
            ? 'the sign-in check failed. try again later.'
            : 'sync interrupted'
        )
      }
      if (extra) {
        for (const [command, result] of extras) {
          try {
            await extra(command, result)
            stored++
          } catch {
            // A failed optional lookup stays out of the hub's updated list.
          }
        }
      }
      await prisma.campusChange.deleteMany({
        where: { userId, at: { lt: new Date(Date.now() - historyMs) } },
      })
      return complete && stored ? 'ok' : 'unavailable'
    })
  } catch (error) {
    console.warn('[campus] sync unavailable', error instanceof Error ? error.name : 'unknown')
    return 'unavailable'
  }
}

// Flush all complete lines from this network read together. Never wait for the next
// chunk. The owning lease fences both writes against a re-link or a takeover.
async function commitBatch(
  { userId, claimedAt, errors }: Login,
  at: Date,
  snapshots: NonNullable<ReturnType<typeof campusSnapshot>>['snapshot'][],
  changes: ReturnType<typeof campusChanges>
) {
  const saved = await prisma.$queryRaw<{ userId: string }[]>`
    WITH owner AS (
      UPDATE campus_syncs SET errors=${JSON.stringify(errors)}::jsonb, "updatedAt"=${at}
      WHERE "userId"=${userId} AND "claimedAt"=${claimedAt} AND "pausedAt" IS NULL
      RETURNING "userId"
    ), snapshots AS (
      INSERT INTO vtop_snapshots (id,"userId",command,data,"fetchedAt")
      SELECT gen_random_uuid()::STRING,"userId",item->>'command',item,${at}
      FROM owner CROSS JOIN jsonb_array_elements(${JSON.stringify(snapshots)}::jsonb) AS items(item)
      ON CONFLICT ("userId",command) DO UPDATE SET data=excluded.data, "fetchedAt"=excluded."fetchedAt"
      RETURNING id
    ), changes AS (
      INSERT INTO campus_changes (id,"userId",kind,course,text,at)
      SELECT gen_random_uuid()::STRING,"userId",item->>'kind',item->>'course',item->>'text',${at}
      FROM owner CROSS JOIN jsonb_array_elements(${JSON.stringify(changes)}::jsonb) AS items(item)
      RETURNING id
    ) SELECT "userId" FROM owner`
  return saved.length === 1
}

async function* streamBatches(response: Response) {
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
      const entries = []
      for (const line of lines) {
        if (!line.trim()) continue
        try {
          const entry: unknown = JSON.parse(line, omitVtopCredentials)
          if (isRecord(entry)) entries.push(entry)
        } catch {
          // A malformed line leaves its part pending. Other complete lines remain usable.
        }
      }
      if (entries.length) yield entries
      if (done) break
    }
  } finally {
    await reader.cancel().catch(() => {})
  }
}
