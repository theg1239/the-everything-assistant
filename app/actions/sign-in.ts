'use server'

import { cookies, headers } from 'next/headers'
import * as z from 'zod'
import {
  checkSignInCode,
  emailAddress,
  nameFromEmail,
  newSessionToken,
  sendSignInCode,
} from '@/lib/email-sign-in'
import { verifyTurnstileToken } from '@/lib/guest-turnstile'
import {
  EMAIL_CODE_TTL_SECONDS,
  hashSessionToken,
  recordSessionVerification,
} from '@/lib/mfa-state'
import { prisma } from '@/lib/prisma'
import { featureOn } from '@/lib/settings'
import {
  clearSessionVerificationForToken,
  getMfaKv,
  readSessionToken,
  requestIp,
  sessionCookie,
} from '@/lib/session'

const TICKET = 'tea_sign_in'
const SESSION_DAYS = 30

type SendResult = 'sent' | 'invalid' | 'cooldown' | 'limited' | 'unavailable' | 'check_failed'
type CheckResult = 'ok' | 'wrong' | 'limited' | 'unavailable'

export async function requestSignInCode(input: {
  email: string
  proof: string | null
}): Promise<SendResult> {
  const parsed = z
    .object({ email: emailAddress, proof: z.string().max(2048).nullable() })
    .safeParse(input)
  if (!parsed.success) return 'invalid'
  const kv = getMfaKv()
  if (!kv || !(await featureOn('emailSignIn'))) return 'unavailable'
  try {
    const { email, proof } = parsed.data
    const ip = requestIp({ headers: await headers() })
    const secret = process.env.TURNSTILE_SECRET_KEY?.trim()
    if (secret && !(await verifyTurnstileToken(secret, proof, ip === 'unknown' ? null : ip)))
      return 'check_failed'
    const jar = await cookies()
    const result = await sendSignInCode(kv, { email, ip, held: jar.get(TICKET)?.value })
    if (typeof result === 'string') return result
    jar.set(TICKET, result.ticket, {
      httpOnly: true,
      secure: sessionCookie().secure,
      sameSite: 'lax',
      path: '/',
      maxAge: EMAIL_CODE_TTL_SECONDS,
    })
    return 'sent'
  } catch (error) {
    console.error(
      '[sign-in] could not send a code',
      error instanceof Error ? error.name : 'unknown'
    )
    return 'unavailable'
  }
}

export async function signInWithCode(input: { email: string; code: string }): Promise<CheckResult> {
  const parsed = z
    .object({ email: emailAddress, code: z.string().regex(/^\d{6}$/) })
    .safeParse(input)
  const jar = await cookies()
  const ticket = jar.get(TICKET)?.value
  if (!parsed.success || !ticket || ticket.length > 80) return 'wrong'
  const kv = getMfaKv()
  if (!kv) return 'unavailable'
  try {
    const { email, code } = parsed.data
    const checked = await checkSignInCode(kv, { email, ticket, code })
    if (checked !== 'ok') return checked

    const now = new Date()
    const user = await prisma.user.upsert({
      where: { email },
      create: { email, name: nameFromEmail(email), emailVerified: now },
      update: { emailVerified: now },
      select: { id: true, mfaEnabled: true, mfaMethod: true },
    })
    const sessionToken = newSessionToken()
    const expires = new Date(now.getTime() + SESSION_DAYS * 24 * 60 * 60 * 1000)
    // An emailed code is this person's second step too, so they are not sent another one.
    // Every other second step is still asked for.
    if (user.mfaEnabled && user.mfaMethod === 'email')
      await recordSessionVerification(kv, hashSessionToken(sessionToken), {
        userId: user.id,
        factor: 'email',
        now: now.getTime(),
        sessionExpiresAt: expires.getTime(),
      })
    await prisma.session.create({ data: { sessionToken, userId: user.id, expires } })

    const previous = await readSessionToken()
    if (previous) {
      await prisma.session.deleteMany({ where: { sessionToken: previous } })
      await clearSessionVerificationForToken(previous)
    }
    const { name, secure } = sessionCookie()
    jar.set(name, sessionToken, { httpOnly: true, secure, sameSite: 'lax', path: '/', expires })
    jar.delete(TICKET)
    return 'ok'
  } catch (error) {
    console.error('[sign-in] could not finish', error instanceof Error ? error.name : 'unknown')
    return 'unavailable'
  }
}
