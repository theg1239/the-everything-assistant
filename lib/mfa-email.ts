import { codeMail } from './email/layout'
import { sendEmail } from './email/send'
import { emailBinding } from '@/lib/runtime'
import { generateEmailCode, getMfaPepper, hashEmailCode } from './mfa'
import { issueEmailLoginCode, type MfaKv } from './mfa-state'

export async function sendMfaEmail(
  kv: MfaKv,
  user: { id: string; email: string },
  purpose: 'setup' | 'login',
  binding = emailBinding()
) {
  if (!binding) return 'unavailable'
  const code = generateEmailCode()
  const codeHash = hashEmailCode(purpose === 'setup' ? `setup:${code}` : code, getMfaPepper())
  const reason =
    purpose === 'setup' ? 'use this code to finish setting up' : 'use this code to sign in'
  const issued = await issueEmailLoginCode(kv, { userId: user.id, codeHash }, async () => {
    const result = await sendEmail(
      kv,
      'login',
      user.email,
      'your sign-in code',
      codeMail(reason, code),
      binding
    )
    return result === 'sent'
  })
  return issued === 'issued' ? { codeHash } : issued
}
