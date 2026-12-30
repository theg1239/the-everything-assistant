import * as z from 'zod'
import type { Result } from '@/lib/action'
import { getAccessStore } from '@/lib/access-store'
import { resendClient, resendFrom } from '@/lib/email/resend'
import { buildDailyBriefingContext } from './daily-briefing'
import { readHubSnapshots } from './snapshots'
import { HUB_BRIEFING_TRIGGER_PARAM, HUB_BRIEFING_TRIGGER_VALUE } from './constants'

const day = 86_400_000
export const briefingRequest = z.strictObject({
  scheduledAt: z.iso
    .datetime()
    .max(24)
    .refine(value => Math.abs(Date.parse(value) - Date.now()) < day)
    .optional(),
})

function briefingLink() {
  const base =
    process.env.BRIEFING_APP_URL ||
    process.env.RESEND_BRIEFING_APP_URL ||
    process.env.NEXT_PUBLIC_BASE_URL ||
    process.env.MAIN_APP_URL ||
    process.env.APP_URL ||
    'https://everything-assistant.com'
  const url = new URL('/', /^https?:\/\//i.test(base) ? base : `https://${base}`)
  url.searchParams.set(HUB_BRIEFING_TRIGGER_PARAM, HUB_BRIEFING_TRIGGER_VALUE)
  return url.href
}

export async function deliverBriefing(
  { id, email }: { id: string; email: string | null },
  { scheduledAt }: z.output<typeof briefingRequest>,
  store = getAccessStore(),
  client = resendClient,
  read = readHubSnapshots
): Promise<Result<null>> {
  if (!email || !z.email().safeParse(email).success) return { ok: false, code: 'forbidden' }
  if (!store || !client) return { ok: false, code: 'unavailable' }

  const target = scheduledAt ? new Date(scheduledAt) : new Date()
  const date = target.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })
  const key = scheduledAt ? `briefing:${id}:${date}` : undefined
  const schedule = key ? store.getByName(key) : undefined
  if (schedule && !(await schedule.consumeWindow({ max: 1, windowSeconds: (2 * day) / 1000 }))) {
    return { ok: false, code: 'conflict' }
  }

  let sent = false
  try {
    const count = await store
      .getByName(`briefing-rate:${id}`)
      .consumeWindow({ max: 3, windowSeconds: 3600 })
    if (!count) return { ok: false, code: 'limited' }
    const { snapshots } = await read(id)
    const campusTime = new Date(target.getTime() + (330 + target.getTimezoneOffset()) * 60_000)
    const { messages } = buildDailyBriefingContext(snapshots, campusTime)
    const lines = snapshots.length
      ? messages.slice(0, 5).map(({ primary, supporting }) =>
          [primary, supporting]
            .filter(Boolean)
            .join(' ')
            .replace(/\bVIT\b/gi, '')
            .replace(/—/g, ', ')
            .replace(/\s+/g, ' ')
            .trim()
            .slice(0, 200)
        )
      : ['Link your account in the hub to see your schedule.']
    const { data, error } = await client.emails.send(
      {
        from: resendFrom,
        to: email,
        subject: 'Your daily briefing',
        text: [...lines, '', `Open your hub: ${briefingLink()}`].join('\n'),
        scheduledAt: target.getTime() > Date.now() ? scheduledAt : undefined,
      },
      { idempotencyKey: key }
    )
    if (error || !data?.id) return { ok: false, code: 'unavailable' }
    sent = true
    return { ok: true, data: null }
  } finally {
    if (!sent) await schedule?.resetWindow()
  }
}
