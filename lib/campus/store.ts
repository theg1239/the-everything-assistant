import { prisma } from '@/lib/prisma'
import { isRecord } from '@/lib/json'
import { joinCampus, normalizePart, type CampusData } from './normalize'
import {
  CAMPUS_PARTS,
  type CampusPart,
  type CampusState,
  type PartStatus,
  type PageMarks,
} from './types'
import { dayMs } from './time'

const freshnessMinutes: Record<CampusPart, number> = {
  timetable: 360,
  attendance: 30,
  da: 30,
  exams: 180,
  marks: 60,
  profile: 7 * 1440,
  cgpa: 1440,
  'library-dues': 720,
  leave: 15,
}

export const claimMs = 6 * 60_000
export const historyMs = 30 * dayMs

export function partStatus(
  part: CampusPart,
  at: Date | undefined,
  error: unknown,
  now: number
): PartStatus {
  return {
    syncedAt: at?.toISOString() ?? null,
    stale: !at || now - +at >= freshnessMinutes[part] * 60_000,
    error: typeof error === 'string' ? error : null,
  }
}

function pageMarks(value: unknown): PageMarks {
  const marks = isRecord(value) ? value : {}
  return {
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

/** A single joined read, including only the existence of a credential. */
export async function readCampus(userId: string): Promise<CampusState> {
  const now = Date.now()
  const user = await prisma.user.findUniqueOrThrow({
    relationLoadStrategy: 'join',
    where: { id: userId },
    select: {
      vtopCredential: { select: { userId: true } },
      campusSync: { select: { claimedAt: true, pausedAt: true, errors: true } },
      vtopSnapshots: {
        where: { command: { in: [...CAMPUS_PARTS] } },
        select: { command: true, data: true, fetchedAt: true },
      },
      campusChanges: {
        where: { at: { gte: new Date(now - historyMs) } },
        orderBy: { at: 'desc' },
        select: { id: true, at: true, course: true, kind: true, text: true },
      },
      hubPages: {
        where: { retiredAt: null },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        select: {
          id: true,
          key: true,
          title: true,
          body: true,
          writtenBy: true,
          marks: true,
          createdAt: true,
        },
      },
      dreams: { orderBy: { day: 'desc' }, take: 1, select: { id: true } },
      memories: {
        where: { OR: [{ dreamId: { not: null } }, { retiredBy: { not: null } }] },
        select: { id: true, content: true, dreamId: true, retiredBy: true, retiredAt: true },
      },
    },
  })
  const sync = user.campusSync
  const errors = isRecord(sync?.errors) ? sync.errors : {}
  const data: CampusData[] = []
  const parts = {} as CampusState['sync']['parts']
  for (const part of CAMPUS_PARTS) {
    const saved = user.vtopSnapshots.find(s => s.command === part)
    const parsed = saved && normalizePart(part, saved.data, saved.fetchedAt)
    if (parsed) data.push(parsed)
    parts[part] = partStatus(
      part,
      parsed ? saved?.fetchedAt : undefined,
      errors[part] ?? (saved && !parsed ? 'could not read saved data' : null),
      now
    )
  }
  const keys = new Set<string>()
  const pages: CampusState['pages'] = []
  for (const page of user.hubPages) {
    if (keys.has(page.key)) continue
    keys.add(page.key)
    pages.push({
      ...page,
      writtenBy: page.writtenBy === 'dream' ? 'dream' : 'student',
      marks: pageMarks(page.marks),
      createdAt: page.createdAt.toISOString(),
    })
  }
  const last = user.dreams[0]?.id
  return {
    linked: !!user.vtopCredential,
    sync: {
      state: sync?.pausedAt
        ? 'paused'
        : sync?.claimedAt && +sync.claimedAt > now - claimMs
          ? 'syncing'
          : 'idle',
      parts,
    },
    ...joinCampus(data),
    changes: user.campusChanges.map(c => ({
      ...c,
      kind: c.kind as CampusState['changes'][number]['kind'],
      at: c.at.toISOString(),
    })),
    pages: pages.sort((a, b) => Number(b.key === 'today') - Number(a.key === 'today')),
    learned: user.memories
      .filter(m => last && (m.retiredAt ? m.retiredBy === last : m.dreamId === last))
      .map(m => ({ memoryId: m.id, text: m.content, retired: !!m.retiredAt })),
  }
}
