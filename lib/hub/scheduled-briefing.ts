import { prisma } from '@/lib/prisma'
import { formatLocalDateKey } from './daily-briefing'
import { campusTime, deliverBriefing } from './briefing-email'

export async function runBriefingBatch(now: Date, deliver = deliverBriefing) {
  const campus = campusTime(now)
  const day = formatLocalDateKey(campus)
  const time = campus.toTimeString().slice(0, 5)
  const due = await prisma.$queryRaw<{ id: string; email: string }[]>`
    SELECT id, email FROM users WHERE email IS NOT NULL
      AND preferences->'dailyBriefing'->'emailEnabled' = 'true'::jsonb
      AND coalesce(preferences->'dailyBriefing'->>'emailTime',
                   preferences->'dailyBriefing'->>'dismissTime','07:30') <= ${time}
      AND coalesce(preferences->>'briefingDay','') < ${day}
    ORDER BY coalesce(preferences->>'briefingAttempt',''), id LIMIT 25
  `
  for (const user of due) {
    // Claim before crossing the provider boundary. An interrupted send must never be replayed.
    const claimed = await prisma.$executeRaw`
      UPDATE users SET preferences = preferences || jsonb_build_object(
        'briefingDay', ${day}::text, 'briefingAttempt', ${now.toISOString()}::text)
      WHERE id = ${user.id} AND email = ${user.email}
        AND preferences->'dailyBriefing'->'emailEnabled' = 'true'::jsonb
        AND coalesce(preferences->'dailyBriefing'->>'emailTime',
                     preferences->'dailyBriefing'->>'dismissTime','07:30') <= ${time}
        AND coalesce(preferences->>'briefingDay','') < ${day}
    `
    if (!claimed) continue
    const result = await deliver(user).catch(() => 'unavailable' as const)
    if (result === 'sent') continue
    await prisma.$executeRaw`
      UPDATE users SET preferences = preferences - 'briefingDay'
      WHERE id = ${user.id} AND preferences->>'briefingDay' = ${day}
    `
    if (result === 'limited') break
  }
}
