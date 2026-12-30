import * as z from 'zod'
import { getAccessStore } from '@/lib/access-store'
import { sendEmail } from '@/lib/email/send'
import { emailBinding } from '@/lib/runtime'
import { buildDailyBriefingContext } from './daily-briefing'
import { readHubSnapshots } from './snapshots'
import { HUB_BRIEFING_TRIGGER_PARAM, HUB_BRIEFING_TRIGGER_VALUE } from './constants'

export function campusTime(now: Date) {
  return new Date(now.getTime() + (330 + now.getTimezoneOffset()) * 60_000)
}

export async function deliverBriefing(
  { id, email }: { id: string; email: string | null },
  store = getAccessStore(),
  binding = emailBinding(),
  read = readHubSnapshots
) {
  if (!email || !z.email().safeParse(email).success) return 'forbidden' as const
  if (!store || !binding || !process.env.EMAIL_DAILY_LIMIT) return 'unavailable' as const
  const count = await store
    .getByName(`briefing-rate:${id}`)
    .consumeWindow({ max: 3, windowSeconds: 3600 })
  if (!count) return 'user_limit' as const
  const { snapshots } = await read(id)
  const { messages } = buildDailyBriefingContext(snapshots, campusTime(new Date()))
  const lines = snapshots.length
    ? messages.slice(0, 5).map(({ primary, supporting }) =>
        [primary, supporting]
          .filter(Boolean)
          .join(' ')
          .toLowerCase()
          .replace(/\bvit\b/g, '')
          .replace(/—/g, ', ')
          .replace(/\s+/g, ' ')
          .trim()
          .slice(0, 200)
      )
    : ['link your account in the hub to see your schedule.']
  const url = new URL('/', process.env.NEXT_PUBLIC_BASE_URL || 'https://everything-assistant.com')
  url.searchParams.set(HUB_BRIEFING_TRIGGER_PARAM, HUB_BRIEFING_TRIGGER_VALUE)
  lines.push(`open your hub: ${url.href}`)
  return sendEmail(store, 'briefing', email, 'your daily briefing', lines, binding)
}
