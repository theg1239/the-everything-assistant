import { sendEmail } from './email/send'
import { emailBinding } from '@/lib/runtime'
import { generateEmailCode, getMfaPepper, hashEmailCode } from './mfa'
import { issueEmailLoginCode, type MfaKv } from './mfa-state'

export async function sendMfaEmail(
  kv: MfaKv,
  user: { id: string; name: string | null; email: string },
  purpose: 'setup' | 'login',
  binding = emailBinding()
) {
  if (!binding) return 'unavailable'
  const code = generateEmailCode()
  const codeHash = hashEmailCode(purpose === 'setup' ? `setup:${code}` : code, getMfaPepper())
  const action = purpose === 'setup' ? 'set up verification' : 'sign in'
  const issued = await issueEmailLoginCode(kv, { userId: user.id, codeHash }, async () => {
    const result = await sendEmail(
      kv,
      'login',
      user.email,
      'your verification code',
      [
        `hello${user.name ? ' ' + user.name : ''},`,
        `use ${code} to ${action}. it expires in 10 minutes.`,
        'ignore this email if you did not request a code.',
      ],
      binding
    )
    return result === 'sent'
  })
  return issued === 'issued' ? { codeHash } : issued
}
