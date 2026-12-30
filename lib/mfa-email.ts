import { resendClient, resendFrom } from './email/resend'
import { generateEmailCode, getMfaPepper, hashEmailCode } from './mfa'
import { issueEmailLoginCode, type MfaKv } from './mfa-state'

export async function sendMfaEmail(
  kv: MfaKv,
  user: { id: string; name: string | null; email: string },
  purpose: 'setup' | 'login'
) {
  const client = resendClient
  if (!client) return 'unavailable'
  const code = generateEmailCode()
  const codeHash = hashEmailCode(purpose === 'setup' ? `setup:${code}` : code, getMfaPepper())
  const name = user.name
    ?.replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
  const action = purpose === 'setup' ? 'set up verification' : 'sign in'
  const issued = await issueEmailLoginCode(kv, { userId: user.id, codeHash }, async () => {
    const { error } = await client.emails.send({
      from: resendFrom,
      to: user.email,
      subject: 'Your Everything Assistant verification code',
      html: `<p>Hello${name ? ' ' + name : ''},</p><p>Use this code to ${action} in The Everything Assistant.</p><h2>${code}</h2><p>It expires in 10 minutes. If you did not request it, ignore this email.</p>`,
    })
    return !error
  })
  return issued === 'issued' ? { codeHash } : issued
}
