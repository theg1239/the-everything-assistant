import assert from 'node:assert/strict'
import test from 'node:test'
import { createMemoryAccessStore } from '../lib/access-state'
import { consumeGuestQuota, loadGuestQuotaConfig } from '../lib/guest-quota'
import {
  issueEmailLoginCode,
  recordSessionVerification,
  storeWebAuthnChallenge,
  takeWebAuthnChallenge,
} from '../lib/mfa-state'
import { DEFAULT_USER_RATE_LIMITS, UserRateLimiter } from '../lib/user-rate-limiter'

const race = <T>(fn: () => Promise<T>) => Promise.all(Array.from({ length: 32 }, fn))

test('parallel chats admit exactly the minute capacity and charge other buckets on denial', async () => {
  const store = createMemoryAccessStore(() => 1000)
  const limiter = new UserRateLimiter(DEFAULT_USER_RATE_LIMITS, store)
  const chats = await race(() => limiter.checkRateLimit('a'))
  assert.equal(chats.filter(chat => chat.allowed).length, 10)
  assert.deepEqual(chats.at(-1)?.limits, {
    minute: { remaining: 0, resetTime: 61_000 },
    hour: { remaining: 68, resetTime: 0 },
    day: { remaining: 968, resetTime: 0 },
  })
  assert.equal((await limiter.getUserUsageStats('b')).minute.remaining, 10)
  await limiter.resetUserLimits('a')
  assert.equal((await limiter.getUserUsageStats('a')).day.remaining, 1000)
})

test('fractional refill, read-only usage and hour/day limits survive a minute refill', async () => {
  let now = 0
  const limiter = new UserRateLimiter(
    { enabled: true, requestsPerMinute: 2, requestsPerHour: 3, requestsPerDay: 4 },
    createMemoryAccessStore(() => now)
  )
  const send = () => limiter.checkRateLimit('user')
  await send()
  await send()
  now = 29_999
  assert.equal((await limiter.getUserUsageStats('user')).minute.remaining, 0)
  now++
  assert.equal((await send()).allowed, true)
  now += 30_000
  assert.match((await send()).error ?? '', /per hour/)
  now += 3600_000
  assert.match((await send()).error ?? '', /per day/)
})

test('parallel feedback submissions share a first-use window that denials cannot extend', async () => {
  let now = 0
  const store = createMemoryAccessStore(() => now)
  const send = () =>
    store.getByName('feedback_rate:a').consumeWindow({ max: 5, windowSeconds: 3600 })
  assert.equal((await race(send)).filter(Boolean).length, 5)
  now = 3599_999
  assert.equal(await send(), null)
  now++
  assert.equal(await send(), 1)
})

test('guest and IP caps hold across concurrent requests and guest rate resets', async () => {
  const store = createMemoryAccessStore()
  const guest = { guestId: 'a', ip: '192.0.2.8' }
  const config = loadGuestQuotaConfig({ GUEST_IP_DAILY_LIMIT: '3' })
  const send = (guestId: string) =>
    consumeGuestQuota(store, { ...guest, guestId }, config, DEFAULT_USER_RATE_LIMITS)
  const results = await race(() => send('a'))
  assert.equal(results.filter(r => r.allowed).length, 2)
  await new UserRateLimiter(DEFAULT_USER_RATE_LIMITS, store).resetUserLimits('guest:a')
  assert.deepEqual(await send('a'), { allowed: false, reason: 'guest' })
  const peers = await race(() => send(crypto.randomUUID()))
  assert.equal(peers.filter(r => r.allowed).length, 1)
})

test('an IP denial still charges the cookie, even when chat rate limits are disabled', async () => {
  const store = createMemoryAccessStore()
  const send = (guestId: string, ip: string) =>
    consumeGuestQuota(
      store,
      { guestId, ip },
      { perGuestLimit: 1, perIpLimit: 1, windowSeconds: 60 },
      { ...DEFAULT_USER_RATE_LIMITS, enabled: false }
    )
  assert.equal((await send('a', '192.0.2.1')).allowed, true)
  assert.deepEqual(await send('b', '192.0.2.1'), { allowed: false, reason: 'ip' })
  assert.deepEqual(await send('b', '192.0.2.2'), { allowed: false, reason: 'guest' })
})

test('only one concurrent email send clears the cooldown', async () => {
  const store = createMemoryAccessStore()
  const results = await race(() =>
    issueEmailLoginCode(store, { userId: 'a', codeHash: 'aa11' }, async () => true)
  )
  assert.equal(results.filter(r => r === 'issued').length, 1)
  assert.equal(results.filter(r => r === 'cooldown').length, 31)
})

test('parallel WebAuthn takes return the challenge once', async () => {
  const store = createMemoryAccessStore()
  await storeWebAuthnChallenge(store, 'session', { userId: 'a', challenge: 'nonce' })
  const results = await race(() => takeWebAuthnChallenge(store, 'session', 'a'))
  assert.equal(results.filter(r => r === 'nonce').length, 1)
})

test('a known expired session cannot acquire a new verification lifetime', async () => {
  const store = createMemoryAccessStore()
  await assert.rejects(
    recordSessionVerification(store, 'session', {
      userId: 'a',
      factor: 'email',
      now: 50,
      sessionExpiresAt: 49,
    }),
    /expired session/
  )
})
