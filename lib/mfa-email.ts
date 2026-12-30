import { layout, lead } from './email/layout'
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
  const rest = 'it works for 10 minutes. if you did not ask for it, ignore this email.'
  const issued = await issueEmailLoginCode(kv, { userId: user.id, codeHash }, async () => {
    const result = await sendEmail(
      kv,
      'login',
      user.email,
      'your sign-in code',
      {
        text: `${reason}: ${code}\n\n${rest}`,
        html: layout({
          title: reason,
          body:
            lead(reason) +
            `<p style="margin:0 0 20px;font-size:44px;line-height:52px;letter-spacing:.08em;font-variant-numeric:tabular-nums">${code}</p>` +
            `<p style="margin:0">${rest}</p>`,
        }),
      },
      binding
    )
    return result === 'sent'
  })
  return issued === 'issued' ? { codeHash } : issued
}
