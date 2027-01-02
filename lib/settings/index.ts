import type { Prisma } from '@/prisma/generated/client'
import { loadGuestPolicyConfig } from '@/lib/guest-policy'
import { modelRegistry } from '@/lib/model-registry'
import { prisma } from '@/lib/prisma'
import { requestResource } from '@/lib/request-resource'
import { databaseUrl } from '@/lib/runtime'
import type { Flags } from '@/contexts/flags-context'
import { indiaDay } from '@/lib/campus/time'
import { lifetime } from '@/worker/lifetime'
import { keepSeen, lastSeen } from './last-seen'
import {
  featureNames,
  isSection,
  noticeFor,
  plannerOpen,
  sections,
  type Feature,
  type Section,
  type Settings,
} from './schema'

const KEPT_FOR = 15_000

const whole = (value: string | undefined, fallback: number) => {
  const parsed = Number(value)
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : fallback
}

export function defaultSettings(env: Record<string, string | undefined> = process.env): Settings {
  const guest = loadGuestPolicyConfig(env)
  return {
    planner: {
      show: 'season',
      seasons: [{ name: 'winter 2026-27', from: '2026-10-01', to: '2026-12-04' }],
    },
    features: Object.fromEntries(featureNames.map(name => [name, true])) as Settings['features'],
    limits: {
      perMinute: whole(env.USER_RATE_LIMIT_REQUESTS_PER_MINUTE, 10),
      perHour: whole(env.USER_RATE_LIMIT_REQUESTS_PER_HOUR, 100),
      perDay: whole(env.USER_RATE_LIMIT_REQUESTS_PER_DAY, 1000),
      guestEach: guest.perGuestLimit,
      guestNetwork: guest.perIpLimit,
      guestTotal: guest.globalDailyLimit,
      guestSearches: guest.perGuestWebSearchLimit,
      guestSearchTotal: guest.globalWebSearchDailyLimit,
      overnight: whole(env.DREAM_DAILY_LIMIT, 0),
      letters: whole(env.EMAIL_DAILY_LIMIT, 0),
      signInEmails: 500,
    },
    models: { ...modelRegistry },
    notice: { on: false, text: '', until: null },
    paused: [],
  }
}

export function mergeSettings(defaults: Settings, rows: { key: string; value: unknown }[]) {
  const merged: Settings = { ...defaults }
  for (const { key, value } of rows) {
    if (!isSection(key)) continue
    const start = defaults[key]
    const whole =
      Array.isArray(start) || !value || typeof value !== 'object' ? value : { ...start, ...value }
    const parsed = sections[key].safeParse(whole)
    if (parsed.success) Object.assign(merged, { [key]: parsed.data })
    else console.error('[settings] ignored a saved section', key)
  }
  return merged
}

let kept: { at: number; settings: Settings } | undefined
const request = requestResource<{ pending?: Promise<Settings> }>(() => ({}))

async function readRows() {
  const rows = await prisma.appSetting.findMany({ select: { key: true, value: true } })
  const settings = mergeSettings(defaultSettings(), rows)
  kept = { at: Date.now(), settings }
  const saving = keepSeen(rows)
  lifetime.getStore()?.waitUntil(saving)
  return settings
}

async function load() {
  try {
    return await readRows()
  } catch (error) {
    console.error('[settings] using the last known ones', error instanceof Error ? error.name : '')
    return kept?.settings ?? defaultSettings()
  }
}

export async function readSettings({ fresh = false } = {}): Promise<Settings> {
  if (!databaseUrl('app')) return defaultSettings()
  if (fresh) return readRows()
  if (kept && Date.now() - kept.at < KEPT_FOR) return kept.settings
  const state = request()
  return (state.pending ??= load().finally(() => {
    state.pending = undefined
  }))
}

export type Shown = Pick<Settings, 'features' | 'planner' | 'notice'>

export async function shownSettings(): Promise<Shown> {
  if (!databaseUrl('app')) return defaultSettings()
  if (kept && Date.now() - kept.at < KEPT_FOR) return kept.settings
  const rows = kept ? null : await lastSeen()
  const before = kept?.settings ?? (rows && mergeSettings(defaultSettings(), rows))
  const now = readSettings()
  if (!before) return now
  lifetime.getStore()?.waitUntil(now)
  return before
}

export function flagsFor(
  { features, planner, notice }: Shown,
  email: string | null | undefined,
  today = indiaDay(new Date())
): Flags {
  const admin = process.env.RATE_LIMIT_ADMIN_EMAIL?.trim()
  return {
    admin: !!admin && email === admin,
    planner: plannerOpen(planner, today),
    notice: noticeFor(notice, today),
    guests: features.guests,
    emailSignIn: features.emailSignIn,
    uploads: features.uploads,
    thinkHarder: features.thinkHarder,
    music: features.music,
    rooms: features.rooms,
    agentTools: features.agentTools,
  }
}

export const featureOn = async (name: Feature) => (await readSettings()).features[name]

export async function writeSection<Name extends Section>(
  key: Name,
  value: Settings[Name],
  updatedBy: string
) {
  const json = value as Prisma.InputJsonValue
  await prisma.appSetting.upsert({
    where: { key },
    create: { key, value: json, updatedBy },
    update: { value: json, updatedBy },
    select: { key: true },
  })
  kept = undefined
  delete request().pending
  await readSettings()
}

export async function changePaused(userId: string, on: boolean, updatedBy: string) {
  await prisma.$transaction(
    async tx => {
      const row = await tx.appSetting.findUnique({ where: { key: 'paused' } })
      const before = sections.paused.catch([]).parse(row?.value ?? [])
      const value = before.filter(id => id !== userId).concat(on ? userId : [])
      await tx.appSetting.upsert({
        where: { key: 'paused' },
        create: { key: 'paused', value, updatedBy },
        update: { value, updatedBy },
      })
    },
    { isolationLevel: 'Serializable' }
  )
  kept = undefined
  delete request().pending
  await readSettings()
}
