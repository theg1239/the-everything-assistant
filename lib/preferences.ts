import { Prisma } from '@/prisma/generated/client'
import { prisma } from '@/lib/prisma'
import { userPreferencesSchema, type UserPreferences } from '@/types/preferences'

export function projectPreferences(value: unknown): UserPreferences {
  const prefs = userPreferencesSchema.catch({}).parse(value)
  const { dailyBriefing, backgroundConfig, auroraBackground = false } = prefs
  return {
    followUpSuggestions: prefs.followUpSuggestions ?? true,
    auroraBackground,
    backgroundConfig: {
      type: backgroundConfig?.type ?? 'aurora',
      enabled: backgroundConfig?.enabled ?? auroraBackground,
    },
    dailyBriefing: {
      overnight: dailyBriefing?.overnight ?? dailyBriefing?.emailEnabled ?? false,
      wish: dailyBriefing?.wish ?? '',
      dismissTime: dailyBriefing?.dismissTime || '07:30',
      emailEnabled: dailyBriefing?.emailEnabled ?? false,
      emailTime: dailyBriefing?.emailTime || dailyBriefing?.dismissTime || '07:30',
    },
  }
}

export async function getPreferences(id: string) {
  const row = await prisma.user.findUnique({ where: { id }, select: { preferences: true } })
  return row && projectPreferences(row.preferences)
}

export async function mergePreferences(id: string, patch: UserPreferences) {
  const { dailyBriefing, backgroundConfig, ...root } = patch
  // JSONB concatenation is shallow. Only merge the subobjects present in this edit.
  const daily = dailyBriefing
    ? Prisma.sql`|| jsonb_build_object('dailyBriefing',
    COALESCE(NULLIF(preferences->'dailyBriefing', 'null'::jsonb), '{}'::jsonb) || ${JSON.stringify(dailyBriefing)}::jsonb)`
    : Prisma.empty
  const background = backgroundConfig
    ? Prisma.sql`|| jsonb_build_object('backgroundConfig',
    COALESCE(NULLIF(preferences->'backgroundConfig', 'null'::jsonb), '{}'::jsonb) || ${JSON.stringify(backgroundConfig)}::jsonb)`
    : Prisma.empty
  const [row] = await prisma.$queryRaw<{ preferences: unknown }[]>`
    UPDATE users SET preferences = COALESCE(NULLIF(preferences, 'null'::jsonb), '{}'::jsonb)
      || ${JSON.stringify(root)}::jsonb ${daily} ${background}, updated_at = now()
    WHERE id = ${id}
    RETURNING preferences
  `
  return row && projectPreferences(row.preferences)
}
