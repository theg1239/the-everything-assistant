import assert from 'node:assert/strict'
import test, { mock, type TestContext } from 'node:test'
import { createMemoryAccessStore } from '../lib/access-state'
import { generateTOTPSecret } from '../lib/mfa'
import {
  EMAIL_CODE_RESEND_COOLDOWN_MS,
  EMAIL_CODE_SEND_LIMIT,
  EMAIL_CODE_TTL_SECONDS,
  MFA_STEP_UP_MAX_AGE_MS,
  claimTotpTimeStep,
  clearSessionVerification,
  consumeEmailLoginCode,
  consumeVerificationAttempt,
  hashSessionToken,
  isStepUpFresh,
  issueEmailLoginCode,
  readSessionVerification,
  readSessionVerificationOrNull,
  recordSessionVerification,
  resetVerificationAttempts,
  storeWebAuthnChallenge,
  takeWebAuthnChallenge,
  type MfaKv,
} from '../lib/mfa-state'

function fakeStore(start = 1_800_000_000_000) {
  let now = start
  const kv = createMemoryAccessStore(() => now)
  return {
    kv,
    now: () => now,
    advance(ms: number) {
      now += ms
    },
  }
}

const USER = 'user-1'
const OTHER_USER = 'user-2'

test('session verification is bound to token and user, expires with the session, and clears on sign-out', async () => {
  const { kv, now, advance } = fakeStore()
  const token = hashSessionToken('session-a')
  assert.equal(await readSessionVerification(kv, token, USER), null)

  await recordSessionVerification(kv, token, {
    userId: USER,
    factor: 'authenticator',
    now: now(),
    sessionExpiresAt: now() + 60_000,
  })
  assert.deepEqual(await readSessionVerification(kv, token, USER), {
    userId: USER,
    verifiedAt: now(),
    factor: 'authenticator',
  })
  assert.equal(await readSessionVerification(kv, hashSessionToken('session-b'), USER), null)
  assert.equal(await readSessionVerification(kv, token, OTHER_USER), null)

  advance(59_999)
  assert.notEqual(await readSessionVerification(kv, token, USER), null)
  advance(1)
  assert.equal(await readSessionVerification(kv, token, USER), null)

  await recordSessionVerification(kv, token, { userId: USER, factor: 'security_key', now: now() })
  await clearSessionVerification(kv, token)
  assert.equal(await readSessionVerification(kv, token, USER), null)
})

test('fail closed: missing store, missing token, store error, or corrupt record read as unverified', async () => {
  const { kv, now } = fakeStore()
  const token = hashSessionToken('fail-closed')
  await recordSessionVerification(kv, token, { userId: USER, factor: 'authenticator', now: now() })

  assert.equal(await readSessionVerificationOrNull(null, token, USER), null)
  assert.equal(await readSessionVerificationOrNull(kv, null, USER), null)

  const broken: MfaKv = {
    getByName() {
      throw new Error('store down')
    },
  }
  const consoleError = mock.method(console, 'error', () => {})
  try {
    assert.equal(await readSessionVerificationOrNull(broken, token, USER), null)
  } finally {
    consoleError.mock.restore()
  }

  const corrupt: MfaKv = {
    getByName(name) {
      const subject = kv.getByName(name)
      subject.readSession = async () => JSON.parse('{"userId":"user-1","verifiedAt":"soon"}')
      return subject
    },
  }
  assert.equal(await readSessionVerificationOrNull(corrupt, token, USER), null)
  assert.notEqual(await readSessionVerificationOrNull(kv, token, USER), null)
})

test('step-up expires after 10 minutes, rejects future timestamps, and refreshes on re-verify', async () => {
  const { kv, now, advance } = fakeStore()
  const token = hashSessionToken('step-up')
  const verifiedAt = now()
  await recordSessionVerification(kv, token, { userId: USER, factor: 'authenticator', now: verifiedAt })

  const first = await readSessionVerification(kv, token, USER)
  assert.equal(isStepUpFresh(null, verifiedAt), false)
  assert.equal(isStepUpFresh(first, verifiedAt - 1), false)
  assert.equal(isStepUpFresh(first, verifiedAt + MFA_STEP_UP_MAX_AGE_MS), true)

  advance(MFA_STEP_UP_MAX_AGE_MS + 1)
  assert.equal(isStepUpFresh(await readSessionVerification(kv, token, USER), now()), false)

  await recordSessionVerification(kv, token, { userId: USER, factor: 'backup_code', now: now() })
  assert.equal(isStepUpFresh(await readSessionVerification(kv, token, USER), now()), true)
})

test('TOTP time step is accepted once per user/secret, rejects replays and older steps, and races cleanly', async () => {
  const { kv } = fakeStore()
  const secret = generateTOTPSecret()

  const raced = await Promise.all(
    Array.from({ length: 5 }, () => claimTotpTimeStep(kv, { userId: USER, secret, timeStep: 100 }))
  )
  assert.equal(raced.filter(Boolean).length, 1)
  assert.equal(await claimTotpTimeStep(kv, { userId: USER, secret, timeStep: 99 }), false)
  assert.equal(await claimTotpTimeStep(kv, { userId: USER, secret, timeStep: 101 }), true)
  assert.equal(await claimTotpTimeStep(kv, { userId: OTHER_USER, secret, timeStep: 100 }), true)
  assert.equal(
    await claimTotpTimeStep(kv, { userId: USER, secret: generateTOTPSecret(), timeStep: 100 }),
    true
  )
})

test('verification attempts enforce user+IP limits under concurrency and reset after window', async () => {
  const { kv, advance } = fakeStore()
  const input = { userId: USER, ip: '203.0.113.1' }

  const raced = await Promise.all(
    Array.from({ length: 20 }, () => consumeVerificationAttempt(kv, input))
  )
  assert.equal(raced.filter(Boolean).length, 5)
  assert.equal(await consumeVerificationAttempt(kv, { ...input, userId: OTHER_USER }), true)

  advance(15 * 60 * 1000)
  assert.equal(await consumeVerificationAttempt(kv, input), true)
})

test('per-user attempt ceiling holds across IPs and survives user+IP resets', async () => {
  const { kv } = fakeStore()
  let allowedAcrossIps = 0
  for (let i = 0; i < 30; i++) {
    if (await consumeVerificationAttempt(kv, { userId: USER, ip: `198.51.100.${i}` })) {
      allowedAcrossIps++
    }
  }
  assert.equal(allowedAcrossIps, 20)

  const { kv: kv2 } = fakeStore()
  const input = { userId: USER, ip: '203.0.113.2' }
  let allowedWithResets = 0
  for (let i = 0; i < 40; i++) {
    if (await consumeVerificationAttempt(kv2, input)) allowedWithResets++
    await resetVerificationAttempts(kv2, input)
  }
  assert.equal(allowedWithResets, 20)
})

test('emailed codes are single-use under concurrency, replaced by newer codes, expire, and enforce send limits', async () => {
  const { kv, advance } = fakeStore()
  assert.equal(await issueEmailLoginCode(kv, { userId: USER, codeHash: 'aa11' }, async () => true), 'issued')
  assert.equal(await consumeEmailLoginCode(kv, { userId: USER, codeHash: 'bb22' }), false)
  const raced = await Promise.all(
    Array.from({ length: 5 }, () => consumeEmailLoginCode(kv, { userId: USER, codeHash: 'aa11' }))
  )
  assert.equal(raced.filter(Boolean).length, 1)

  // Resend cooldown, replacement of old code, and expiry.
  assert.equal(await issueEmailLoginCode(kv, { userId: USER, codeHash: 'cc33' }, async () => true), 'issued')
  assert.equal(await issueEmailLoginCode(kv, { userId: USER, codeHash: 'dd44' }, async () => true), 'cooldown')
  advance(EMAIL_CODE_RESEND_COOLDOWN_MS)
  assert.equal(await issueEmailLoginCode(kv, { userId: USER, codeHash: 'dd44' }, async () => true), 'issued')
  assert.equal(await consumeEmailLoginCode(kv, { userId: USER, codeHash: 'cc33' }), false)
  advance(EMAIL_CODE_TTL_SECONDS * 1000)
  assert.equal(await consumeEmailLoginCode(kv, { userId: USER, codeHash: 'dd44' }), false)

  // Send limit across cooldowns.
  const { kv: kv2, advance: advance2 } = fakeStore()
  const outcomes = []
  for (let i = 0; i < EMAIL_CODE_SEND_LIMIT.max + 1; i++) {
    outcomes.push(await issueEmailLoginCode(kv2, { userId: USER, codeHash: `ff0${i}` }, async () => true))
    advance2(EMAIL_CODE_RESEND_COOLDOWN_MS)
  }
  assert.equal(outcomes.filter(o => o === 'issued').length, EMAIL_CODE_SEND_LIMIT.max)
  assert.equal(outcomes.at(-1), 'rate_limited')
})

test('WebAuthn assertion challenges are scoped to session and user and are single-use', async () => {
  const { kv } = fakeStore()
  const token = hashSessionToken('webauthn-session')
  await storeWebAuthnChallenge(kv, token, { userId: USER, challenge: 'challenge-1' })

  assert.equal(await takeWebAuthnChallenge(kv, hashSessionToken('other'), USER), null)
  assert.equal(await takeWebAuthnChallenge(kv, token, OTHER_USER), null)
  assert.equal(await takeWebAuthnChallenge(kv, token, USER), 'challenge-1')
  assert.equal(await takeWebAuthnChallenge(kv, token, USER), null)
})

async function emailProvider(t: TestContext) {
  const env = process.env
  process.env = { ...env, RESEND_API_KEY: 'test', MFA_BACKUP_CODE_PEPPER: 'test' }
  t.after(() => {
    process.env = env
  })
  const { resendClient } = await import('../lib/email/resend')
  const { sendMfaEmail } = await import('../lib/mfa-email')
  assert.ok(resendClient)
  return { resendClient, sendMfaEmail }
}

test('setup and login share the send quota and never send when the store fails', async t => {
  const { resendClient, sendMfaEmail } = await emailProvider(t)
  const send = t.mock.method(resendClient.emails, 'send', async () => ({
    data: { id: 'test' },
    error: null,
  }))
  const { kv, advance } = fakeStore()
  const user = { id: USER, email: 'student@example.test', name: '<student&>' }
  for (let i = 0; i < EMAIL_CODE_SEND_LIMIT.max; i++) {
    assert.equal(typeof (await sendMfaEmail(kv, user, 'setup')), 'object')
    assert.equal(await sendMfaEmail(kv, user, 'login'), 'cooldown')
    advance(EMAIL_CODE_RESEND_COOLDOWN_MS)
  }
  assert.equal(await sendMfaEmail(kv, user, 'setup'), 'rate_limited')
  await assert.rejects(
    sendMfaEmail(
      {
        getByName() {
          throw new Error('offline')
        },
      },
      user,
      'setup'
    )
  )
  assert.equal(send.mock.callCount(), EMAIL_CODE_SEND_LIMIT.max)
  assert.match(send.mock.calls[0]?.arguments[0]?.html ?? '', /&lt;student&amp;&gt;/)
})

test('a failed resend keeps the delivered code, allows retry and counts toward the limit', async t => {
  const { resendClient, sendMfaEmail } = await emailProvider(t)
  let fail = false
  t.mock.method(resendClient.emails, 'send', async () =>
    fail ? { error: { message: 'offline' } } : { data: { id: 'ok' }, error: null }
  )
  const { kv, advance } = fakeStore()
  const send = () => sendMfaEmail(kv, { id: USER, email: 'a@example.test', name: null }, 'login')
  const first = await send()
  assert.ok(typeof first === 'object')
  advance(EMAIL_CODE_RESEND_COOLDOWN_MS)
  fail = true
  for (let i = 1; i < EMAIL_CODE_SEND_LIMIT.max; i++) assert.equal(await send(), 'unavailable')
  assert.equal(await send(), 'rate_limited')
  assert.equal(await consumeEmailLoginCode(kv, { userId: USER, codeHash: first.codeHash }), true)
})

test('a late provider failure cannot undo a newer delivery', async t => {
  const { resendClient, sendMfaEmail } = await emailProvider(t)
  const started = Promise.withResolvers<void>()
  const stalled = Promise.withResolvers<never>()
  let first = true
  t.mock.method(resendClient.emails, 'send', async () => {
    if (!first) return { data: { id: 'ok' }, error: null }
    first = false
    started.resolve()
    return stalled.promise
  })
  const { kv, advance } = fakeStore()
  const send = () => sendMfaEmail(kv, { id: USER, email: 'a@example.test', name: null }, 'login')
  const delayed = send()
  await started.promise
  advance(EMAIL_CODE_RESEND_COOLDOWN_MS)
  const delivered = await send()
  assert.ok(typeof delivered === 'object')
  stalled.reject(new Error('offline'))
  assert.equal(await delayed, 'unavailable')
  assert.equal(await send(), 'cooldown')
  assert.equal(
    await consumeEmailLoginCode(kv, { userId: USER, codeHash: delivered.codeHash }),
    true
  )
})
