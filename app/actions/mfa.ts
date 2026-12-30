'use server'

import { headers } from 'next/headers'
import * as z from 'zod'
import {
  generateRegistrationOptions,
  verifyRegistrationResponse,
  type PublicKeyCredentialCreationOptionsJSON,
  type WebAuthnCredential,
} from '@simplewebauthn/server'
import { runAction, type Result } from '@/lib/action'
import { prisma } from '@/lib/prisma'
import {
  generateBackupCodes,
  generateQRCode,
  generateTOTPSecret,
  getMfaPepper,
  hashBackupCodes,
  hashEmailCode,
  logSecurityEvent,
  matchTOTP,
} from '@/lib/mfa'
import { sendMfaEmail } from '@/lib/mfa-email'
import { encryptTotpSecret, readTotpSecret } from '@/lib/mfa-secret'
import { webAuthnRelyingParty } from '@/lib/mfa-challenge'
import {
  claimTotpTimeStep,
  consumeEmailLoginCode,
  consumeRateLimit,
  consumeVerificationAttempt,
  EMAIL_CODE_TTL_SECONDS,
  hashSessionToken,
  resetVerificationAttempts,
  type MfaKv,
} from '@/lib/mfa-state'
import {
  clearSessionVerificationForToken,
  getMfaKv,
  hasFreshMfa,
  readSessionToken,
  recordCurrentSessionVerification,
  requestIp,
} from '@/lib/session'
import { confirmMfaSchema, startMfaSchema, type ConfirmMfa, type StartMfa } from '@/types/api/mfa'

type Pending =
  | { method: 'authenticator'; manualEntryKey: string; qrCode: string }
  | { method: 'security_key'; options: PublicKeyCredentialCreationOptionsJSON }
  | { method: 'email' }

type Factor =
  | { method: 'authenticator'; secret: string }
  | { method: 'security_key'; key: WebAuthnCredential }
  | { method: 'email' }

async function readUser(id: string) {
  return prisma.user.findUnique({
    where: { id },
    select: {
      id: true,
      email: true,
      name: true,
      mfaEnabled: true,
      mfaMethod: true,
      tempMfaMethod: true,
      tempMfaSecret: true,
      tempMfaExpires: true,
    },
  })
}

type Context = {
  user: NonNullable<Awaited<ReturnType<typeof readUser>>>
  kv: MfaKv
  token: string
  tokenHash: string
  headers: Headers
}

function runMfa<S extends z.ZodType, T>(
  schema: S,
  input: unknown,
  run: (ctx: Context, value: z.output<S>) => Promise<Result<T>>
) {
  return runAction<S, T>({ role: 'user', schema, limit: null }, input, async ({ id }, value) => {
    const kv = getMfaKv()
    const token = await readSessionToken()
    if (!kv || !token) return { ok: false, code: 'unavailable' }
    const user = await readUser(id)
    if (!user) return { ok: false, code: 'not_found' }
    if (!(await hasFreshMfa({ userId: id, mfaEnabled: user.mfaEnabled }))) {
      return { ok: false, code: 'step_up_required' }
    }
    try {
      return await run(
        { user, kv, token, tokenHash: hashSessionToken(token), headers: await headers() },
        value
      )
    } catch {
      // Database errors can contain the attempted write, including the session token.
      return { ok: false, code: 'unavailable' }
    }
  })
}

function currentFactor({ user, token }: Context) {
  return {
    id: user.id,
    mfaEnabled: user.mfaEnabled,
    mfaMethod: user.mfaMethod,
    sessions: { some: { sessionToken: token, expires: { gt: new Date() } } },
  }
}

export async function startMfa(input: StartMfa): Promise<Result<Pending>> {
  return runMfa<typeof startMfaSchema, Pending>(
    startMfaSchema,
    input,
    async (ctx, { method, changing }) => {
      const { user, kv } = ctx
      if (
        !user.email ||
        user.mfaEnabled !== changing ||
        (user.mfaEnabled && user.mfaMethod === method) ||
        (user.tempMfaExpires &&
          user.tempMfaExpires.getTime() > Date.now() &&
          !user.tempMfaSecret?.startsWith(`${ctx.tokenHash}$`))
      ) {
        return { ok: false, code: 'conflict' }
      }
      if (
        changing &&
        !(await consumeRateLimit(kv, `method-start:${user.id}`, { max: 5, windowSeconds: 900 }))
      ) {
        return { ok: false, code: 'limited' }
      }

      let pending: Pending
      let tempMfaSecret: string
      if (method === 'email') {
        const sent = await sendMfaEmail(
          kv,
          { id: user.id, name: user.name, email: user.email },
          'setup'
        )
        if (sent === 'unavailable') return { ok: false, code: 'unavailable' }
        if (sent === 'cooldown' || sent === 'rate_limited') return { ok: false, code: 'limited' }
        tempMfaSecret = sent.codeHash
        pending = { method }
      } else if (method === 'authenticator') {
        const secret = generateTOTPSecret()
        tempMfaSecret = await encryptTotpSecret(user.id, secret, ctx.tokenHash)
        pending = {
          method,
          manualEntryKey: secret,
          qrCode: await generateQRCode(secret, user.email),
        }
      } else {
        const options = await generateRegistrationOptions({
          rpName: 'The Everything Assistant',
          rpID: webAuthnRelyingParty().rpID,
          userID: new TextEncoder().encode(user.id),
          userName: user.email,
          userDisplayName: user.name || user.email,
          timeout: 120000,
          attestationType: 'none',
          authenticatorSelection: { userVerification: 'preferred', residentKey: 'discouraged' },
          supportedAlgorithmIDs: [-7, -257],
        })
        tempMfaSecret = options.challenge
        pending = { method, options }
      }
      const ttl = method === 'email' ? EMAIL_CODE_TTL_SECONDS : 900
      const { count } = await prisma.user.updateMany({
        where: { ...currentFactor(ctx), tempMfaSecret: user.tempMfaSecret },
        data: {
          tempMfaSecret: `${ctx.tokenHash}$${tempMfaSecret}`,
          tempMfaMethod: method,
          tempMfaExpires: new Date(Date.now() + ttl * 1000),
        },
      })
      if (!count) return { ok: false, code: 'conflict' }
      return { ok: true, data: pending }
    }
  )
}

async function verifyFactor(
  { user, kv, tokenHash }: Context,
  input: ConfirmMfa,
  stored: string
): Promise<Factor | null> {
  const { method } = input
  if (method === 'security_key') {
    const { origin, rpID } = webAuthnRelyingParty()
    const result = await verifyRegistrationResponse({
      response: {
        ...input.credential,
        clientExtensionResults: input.credential.clientExtensionResults ?? {},
      },
      expectedChallenge: stored,
      expectedOrigin: origin,
      expectedRPID: rpID,
      requireUserVerification: false,
    }).catch(() => null)
    const key = result?.registrationInfo?.credential
    return result?.verified && key && key.id === input.credential.id ? { method, key } : null
  }
  if (method === 'email') {
    const codeHash = hashEmailCode(`setup:${input.code}`, getMfaPepper())
    return stored === codeHash && (await consumeEmailLoginCode(kv, { userId: user.id, codeHash }))
      ? { method }
      : null
  }
  const { secret, replacement } = await readTotpSecret(user.id, stored, tokenHash)
  const match = matchTOTP(input.code, secret)
  if (
    !replacement ||
    !match ||
    !(await claimTotpTimeStep(kv, { userId: user.id, secret, timeStep: match.timeStep }))
  )
    return null
  return { method, secret: replacement }
}

async function commitFactor(
  ctx: Context,
  factor: Factor | null
): Promise<Result<{ backupCodes?: string[] }>> {
  const { user, token } = ctx
  const userId = user.id
  const method = factor?.method ?? null
  const backupCodes =
    factor && (!user.mfaEnabled || method === 'security_key') ? generateBackupCodes() : undefined
  const sessions = await prisma.$transaction(async tx => {
    const { count } = await tx.user.updateMany({
      where: {
        ...currentFactor(ctx),
        ...(factor
          ? {
              tempMfaMethod: method,
              tempMfaSecret: user.tempMfaSecret,
              tempMfaExpires: { gt: new Date() },
            }
          : {}),
      },
      data: {
        mfaEnabled: !!factor,
        mfaMethod: method,
        mfaSecret: factor?.method === 'authenticator' ? factor.secret : null,
        tempMfaSecret: null,
        tempMfaMethod: null,
        tempMfaExpires: null,
        backupCodes: backupCodes
          ? hashBackupCodes(backupCodes, getMfaPepper())
          : factor
            ? undefined
            : [],
      },
    })
    if (!count) return null
    await tx.webAuthnCredential.deleteMany({ where: { userId } })
    if (factor?.method === 'security_key') {
      const { key } = factor
      await tx.webAuthnCredential.create({
        data: {
          userId,
          credentialId: key.id,
          publicKey: Buffer.from(key.publicKey),
          counter: BigInt(key.counter),
          transports: key.transports ?? ['usb', 'nfc', 'ble', 'hybrid', 'internal'],
          name: 'Security Key',
        },
      })
    }
    const all = await tx.session.findMany({
      where: { userId },
      select: { sessionToken: true, expires: true },
    })
    await tx.session.deleteMany({ where: { userId, sessionToken: { not: token } } })
    return all
  })
  if (!sessions) return { ok: false, code: 'conflict' }
  await Promise.all(sessions.map(session => clearSessionVerificationForToken(session.sessionToken)))
  if (factor) {
    const current = sessions.find(session => session.sessionToken === token)
    await recordCurrentSessionVerification({
      userId,
      factor: factor.method,
      sessionExpires: current?.expires.toISOString(),
    }).catch(() => {
      // Enrollment committed. Return the recovery codes even if the next request needs a challenge.
      console.error('[mfa] could not record the new verification')
    })
  }
  const event = !factor ? 'MFA_DISABLED' : user.mfaEnabled ? 'MFA_METHOD_CHANGED' : 'MFA_ENABLED'
  await logSecurityEvent(userId, event, { method: method ?? user.mfaMethod }, ctx)
  return { ok: true, data: backupCodes ? { backupCodes } : {} }
}

export async function confirmMfa(input: ConfirmMfa): Promise<Result<{ backupCodes?: string[] }>> {
  return runMfa(confirmMfaSchema, input, async (ctx, value) => {
    const { user, kv } = ctx
    if (
      value.changing !== user.mfaEnabled ||
      user.tempMfaMethod !== value.method ||
      !user.tempMfaSecret?.startsWith(`${ctx.tokenHash}$`) ||
      !user.tempMfaExpires ||
      user.tempMfaExpires.getTime() <= Date.now()
    )
      return { ok: false, code: 'conflict' }
    const attempt = { userId: user.id, ip: requestIp(ctx) }
    if (!(await consumeVerificationAttempt(kv, attempt))) return { ok: false, code: 'limited' }
    const factor = await verifyFactor(
      ctx,
      value,
      user.tempMfaSecret.slice(ctx.tokenHash.length + 1)
    )
    if (!factor) {
      await logSecurityEvent(user.id, 'MFA_VERIFICATION_FAILED', { method: value.method }, ctx)
      return { ok: false, code: 'invalid' }
    }
    const result = await commitFactor(ctx, factor)
    if (result.ok) await resetVerificationAttempts(kv, attempt).catch(() => undefined)
    return result
  })
}

export async function disableMfa(): Promise<Result<null>> {
  return runMfa(z.undefined(), undefined, async ctx => {
    if (!ctx.user.mfaEnabled) return { ok: false, code: 'conflict' }
    const outcome = await commitFactor(ctx, null)
    return outcome.ok ? { ok: true, data: null } : outcome
  })
}

export async function regenerateBackupCodes(): Promise<Result<string[]>> {
  return runMfa(z.undefined(), undefined, async ctx => {
    const { user, kv } = ctx
    if (!user.mfaEnabled) return { ok: false, code: 'conflict' }
    if (!(await consumeRateLimit(kv, `backup-codes:${user.id}`, { max: 3, windowSeconds: 3600 })))
      return { ok: false, code: 'limited' }
    const codes = generateBackupCodes()
    const { count } = await prisma.user.updateMany({
      where: currentFactor(ctx),
      data: { backupCodes: hashBackupCodes(codes, getMfaPepper()) },
    })
    if (!count) return { ok: false, code: 'conflict' }
    await logSecurityEvent(user.id, 'MFA_BACKUP_CODES_REGENERATED', { method: 'backup_codes' }, ctx)
    return { ok: true, data: codes }
  })
}
