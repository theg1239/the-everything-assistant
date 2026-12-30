import { prisma } from '../prisma'

export const idleLimit = 14 * 86400000

// Only authenticated opens and confirmed interactions count. Mail scanners must not extend the window.
export async function recordHubOpen(userId: string) {
  const now = new Date().toISOString()
  await prisma.$executeRaw`
    UPDATE users SET preferences = coalesce(nullif(preferences,'null'::jsonb), '{}'::jsonb)
      || jsonb_build_object('hubOpenedAt', ${now}::text)
    WHERE id = ${userId} AND coalesce(preferences->>'hubOpenedAt','') < ${now}
  `
}
