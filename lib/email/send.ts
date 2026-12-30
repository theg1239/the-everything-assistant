import { emailBinding } from '@/lib/runtime'
import type { AccessStore } from '@/lib/access-state'
import { readSettings } from '@/lib/settings'
import { sender } from './sender.mjs'

export type EmailBinding = {
  send(message: {
    from: typeof sender
    to: string
    subject: string
    text: string
    html: string
    headers?: Record<string, string>
  }): Promise<{ messageId: string }>
}

export async function sendEmail(
  store: AccessStore,
  kind: 'briefing' | 'login' | 'sign-in',
  to: string,
  subject: string,
  content: { text: string; html: string; headers?: Record<string, string> },
  binding = emailBinding()
) {
  if (!binding) return 'unavailable'
  const { features, limits } = await readSettings()
  // Anyone can ask for a sign-in code, so those have their own ceiling and can't use up the rest.
  if (kind === 'sign-in') {
    if (!limits.signInEmails) return 'limited'
    const today = new Date().toISOString().slice(0, 10)
    const count = await store
      .getByName(`email-budget:sign-in:${today}`)
      .consumeWindow({ max: limits.signInEmails, windowSeconds: 86400 })
    if (!count) return 'limited'
  }
  const daily = limits.letters
  if (kind === 'briefing' && (daily < 2 || !features.letters)) return 'unavailable'
  if (daily && kind !== 'sign-in') {
    const today = new Date().toISOString().slice(0, 10)
    const count = await store.getByName(`email-budget:${today}`).consumeWindow({
      max: kind === 'briefing' ? Math.floor(daily * 0.75) : daily,
      windowSeconds: 86400,
    })
    if (!count && kind === 'briefing') return 'limited'
  }
  try {
    const { messageId } = await binding.send({
      from: sender,
      to,
      subject,
      ...content,
    })
    return messageId ? 'sent' : 'unavailable'
  } catch (error) {
    const code = error instanceof Error && 'code' in error ? error.code : null
    // The message itself can hold the address or the letter.
    console.error('[email] not sent', code ?? (error instanceof Error ? error.name : 'unknown'))
    return code === 'E_DAILY_LIMIT_EXCEEDED' || code === 'E_RATE_LIMIT_EXCEEDED'
      ? 'limited'
      : 'unavailable'
  }
}
