import { emailBinding } from '@/lib/runtime'
import type { AccessStore } from '@/lib/access-state'
import { sender } from './sender.mjs'

export type EmailBinding = {
  send(message: {
    from: typeof sender
    to: string
    subject: string
    text: string
    html: string
  }): Promise<{ messageId: string }>
}

export function emailText(value: string) {
  return value
    .toLowerCase()
    .replace(/\b(?:vit|vellore institute of technology)\b/g, '')
    .replace(/—/g, ', ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 200)
}

function escapeHtml(text: string) {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

export async function sendEmail(
  store: AccessStore,
  kind: 'briefing' | 'login',
  to: string,
  subject: string,
  lines: string[],
  binding = emailBinding()
) {
  if (!binding) return 'unavailable'
  const daily = Number(process.env.EMAIL_DAILY_LIMIT)
  const configured = Number.isSafeInteger(daily) && daily > 0
  if ((!configured || daily < 2) && kind === 'briefing') return 'unavailable'
  if (configured) {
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
      text: lines.join('\n\n'),
      html: lines.map(line => `<p>${escapeHtml(line)}</p>`).join(''),
    })
    return messageId ? 'sent' : 'unavailable'
  } catch (error) {
    const code = error instanceof Error && 'code' in error ? error.code : null
    return code === 'E_DAILY_LIMIT_EXCEEDED' || code === 'E_RATE_LIMIT_EXCEEDED'
      ? 'limited'
      : 'unavailable'
  }
}
