import { prisma } from '../prisma'

export const idleLimit = 14 * 86400000

export async function recordHubOpen(userId: string) {
  const now = new Date().toISOString()
  await prisma.$executeRaw`
    UPDATE users SET preferences = coalesce(nullif(preferences,'null'::jsonb), '{}'::jsonb)
      || jsonb_build_object('hubOpenedAt', ${now}::text)
    WHERE id = ${userId} AND coalesce(preferences->>'hubOpenedAt','') < ${now}
  `
}
