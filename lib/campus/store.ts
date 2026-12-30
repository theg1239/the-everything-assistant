import { prisma } from '@/lib/prisma'
import { isRecord } from '@/lib/json'
import { Prisma } from '@/prisma/generated/client'
import { joinCampus, normalizePart, snapshotCommand, type CampusData } from './normalize'
import { CAMPUS_PARTS, type CampusPart, type CampusState, type PartStatus } from './types'
import { dayMs } from './time'
import { shouldRead } from './pace'

export const claimMs = 6 * 60_000
export const historyMs = 30 * dayMs

export function partStatus(
  part: CampusPart,
  at: Date | undefined,
  error: unknown,
  now: number,
  visited?: Date | null
): PartStatus {
  return {
    syncedAt: at?.toISOString() ?? null,
    stale: shouldRead(part, { at, visited }, now),
    error: typeof error === 'string' ? error : null,
  }
}

function pageMarks(value: unknown) {
  const marks = isRecord(value) ? value : {}
  return {
    answers: Object.fromEntries(
      Object.entries(isRecord(marks.answers) ? marks.answers : {}).filter(
        (pair): pair is [string, string] => typeof pair[1] === 'string'
      )
    ),
    ticks: Object.fromEntries(
      Object.entries(isRecord(marks.ticks) ? marks.ticks : {}).filter(
        (pair): pair is [string, boolean] => typeof pair[1] === 'boolean'
      )
    ),
    inputs: Object.fromEntries(
      Object.entries(isRecord(marks.inputs) ? marks.inputs : {}).filter(
        (pair): pair is [string, number] => typeof pair[1] === 'number'
      )
    ),
  }
}

type Stored = {
  linked: boolean
  claimedAt: Date | null
  pausedAt: Date | null
  visitedAt: Date | null
  errors: unknown
  snapshots: { command: string; data: unknown; at: string }[] | null
  pages: CampusState['pages'] | null
  changes: CampusState['changes'] | null
  learned: CampusState['learned'] | null
}

/** Only transfer the latest body per page and the last dream's relevant memories. */
export async function readCampus(userId: string): Promise<CampusState> {
  const now = Date.now()
  // Prisma stores UTC timestamps without a zone, so the JSON dates below need a UTC suffix.
  const [user] = await prisma.$queryRaw<Stored[]>`
    WITH pages AS (
      SELECT DISTINCT ON (key) id,key,title,body,"writtenBy",marks,"createdAt"
      FROM hub_pages WHERE "userId"=${userId} AND "retiredAt" IS NULL
      ORDER BY key,"createdAt" DESC,id DESC
    ), latest AS (
      SELECT id FROM dreams WHERE "userId"=${userId} ORDER BY day DESC LIMIT 1
    )
    SELECT EXISTS (SELECT 1 FROM vtop_credentials WHERE "userId"=${userId}) AS linked,
      s."claimedAt",s."pausedAt",s.errors,s."updatedAt" AS "visitedAt",
      (SELECT jsonb_agg(jsonb_build_object('command',command,'data',data,'at',"fetchedAt"))
        FROM vtop_snapshots WHERE "userId"=${userId} AND command IN (${Prisma.join(CAMPUS_PARTS.map(snapshotCommand))})) AS snapshots,
      (SELECT jsonb_agg(jsonb_build_object('id',id,'at',at,'kind',kind,'course',course,'text',text) ORDER BY at DESC,id)
        FROM campus_changes WHERE "userId"=${userId} AND at >= ${new Date(now - historyMs)}) AS changes,
      (SELECT jsonb_agg(to_jsonb(p) ORDER BY (key='today') DESC,"createdAt" DESC) FROM pages p) AS pages,
      (SELECT jsonb_agg(jsonb_build_object('memoryId',m.id,'text',m.content,'retired',m."retiredAt" IS NOT NULL))
        FROM memories m JOIN latest d ON (CASE WHEN m."retiredAt" IS NULL THEN m."dreamId" ELSE m."retiredBy" END) = d.id
        WHERE m."userId"=${userId} AND NOT EXISTS (
          SELECT 1 FROM memory_settings WHERE "userId"=${userId} AND NOT "isEnabled"
        )) AS learned
    FROM users u LEFT JOIN campus_syncs s ON u.id=s."userId" WHERE u.id=${userId}`
  if (!user) throw new Error('student not found')
  const errors = isRecord(user.errors) ? user.errors : {}
  const data: CampusData[] = []
  const parts = {} as CampusState['sync']['parts']
  for (const part of CAMPUS_PARTS) {
    const saved = user.snapshots?.find(s => s.command === snapshotCommand(part))
    const at = saved && new Date(saved.at + 'Z')
    const parsed =
      saved && at && normalizePart(part, saved.data, part === 'lectures' ? new Date(now) : at)
    if (parsed) data.push(parsed)
    parts[part] = partStatus(
      part,
      parsed ? at : undefined,
      errors[part] ?? (saved && !parsed ? 'could not read saved data' : null),
      now,
      user.visitedAt
    )
  }
  return {
    linked: user.linked,
    sync: {
      state: user.pausedAt
        ? 'paused'
        : user.claimedAt && +user.claimedAt > now - claimMs
          ? 'syncing'
          : 'idle',
      // Linking again sets the epoch, which means not visited since.
      visitedAt: user.visitedAt && +user.visitedAt ? user.visitedAt.toISOString() : null,
      parts,
    },
    ...joinCampus(data),
    changes: (user.changes ?? []).map(c => ({ ...c, at: new Date(c.at + 'Z').toISOString() })),
    pages: (user.pages ?? []).map(p => ({
      ...p,
      marks: pageMarks(p.marks),
      createdAt: new Date(p.createdAt + 'Z').toISOString(),
    })),
    learned: user.learned ?? [],
  }
}
