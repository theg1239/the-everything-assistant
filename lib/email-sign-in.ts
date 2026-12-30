import { createHash, randomBytes, randomUUID } from 'node:crypto'
import * as z from 'zod'
import { codeMail } from './email/layout'
import { sendEmail } from './email/send'
import { emailBinding } from '@/lib/runtime'
import { generateEmailCode, getMfaPepper, hashEmailCode } from './mfa'
import {
  consumeEmailLoginCode,
  consumeRateLimit,
  EMAIL_CODE_TTL_SECONDS,
  issueEmailLoginCode,
  type MfaKv,
} from './mfa-state'

export const emailAddress = z.string().trim().toLowerCase().max(254).pipe(z.email())

/** Many students share the campus network, so its limit is only there to stop a flood. */
const SENDS_PER_NETWORK = { max: 200, windowSeconds: 60 * 60 }
const SENDS_PER_ADDRESS = { max: 12, windowSeconds: 24 * 60 * 60 }
const TRIES_PER_CODE = { max: 5, windowSeconds: EMAIL_CODE_TTL_SECONDS }

const digest = (value: string) => createHash('sha256').update(value).digest('hex')
const subject = (email: string) => 'sign-in:' + digest(email)

/** The code only works in the browser that asked for it, which holds `ticket` in a cookie. */
const codeHash = (email: string, ticket: string, code: string) =>
  hashEmailCode(['sign-in', email, ticket, code].join(':'), getMfaPepper())

const ticketFor = (email: string) => randomUUID() + '.' + digest(email).slice(0, 16)

export async function sendSignInCode(
  kv: MfaKv,
  { email, ip, held }: { email: string; ip: string; held?: string },
  binding = emailBinding()
): Promise<{ ticket: string } | 'cooldown' | 'limited' | 'unavailable'> {
  if (!binding) return 'unavailable'
  if (!(await consumeRateLimit(kv, 'sign-in-network:' + digest(ip), SENDS_PER_NETWORK)))
    return 'limited'
  const code = generateEmailCode()
  const ticket = ticketFor(email)
  let limited = false
  const issued = await issueEmailLoginCode(
    kv,
    { userId: subject(email), codeHash: codeHash(email, ticket, code) },
    async () => {
      limited = !(await consumeRateLimit(kv, subject(email), SENDS_PER_ADDRESS))
      if (limited) return false
      const sent = await sendEmail(
        kv,
        'sign-in',
        email,
        `${code} is your sign-in code`,
        codeMail('use this code to sign in', code),
        binding
      )
      limited = sent === 'limited'
      return sent === 'sent'
    }
  )
  if (issued === 'issued') return { ticket }
  if (limited || issued === 'rate_limited') return 'limited'
  if (issued === 'unavailable') return 'unavailable'
  // Asked again too soon. The code this browser already has still works.
  return held?.endsWith('.' + digest(email).slice(0, 16)) ? { ticket: held } : 'cooldown'
}

export async function checkSignInCode(
  kv: MfaKv,
  { email, ticket, code }: { email: string; ticket: string; code: string }
): Promise<'ok' | 'wrong' | 'limited'> {
  if (!(await consumeRateLimit(kv, 'sign-in-tries:' + digest(ticket), TRIES_PER_CODE)))
    return 'limited'
  const right = await consumeEmailLoginCode(kv, {
    userId: subject(email),
    codeHash: codeHash(email, ticket, code),
  })
  return right ? 'ok' : 'wrong'
}

/** "asha.rao2023@..." is shown as "asha rao" until something better is known. */
export function nameFromEmail(email: string) {
  const words = email
    .split('@')[0]!
    .split('+')[0]!
    .replace(/[^\p{L}]+/gu, ' ')
    .trim()
  return words.length > 2 ? words.slice(0, 60) : null
}

export const newSessionToken = () => randomBytes(32).toString('hex')
