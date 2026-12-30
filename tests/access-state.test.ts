import assert from 'node:assert/strict'
import test from 'node:test'
import { createMemoryAccessStore } from '../lib/access-state'
import {
  issueEmailLoginCode,
  recordSessionVerification,
  storeWebAuthnChallenge,
  takeWebAuthnChallenge,
} from '../lib/mfa-state'
import { UserRateLimiter } from '../lib/user-rate-limiter'

const race = <T>(fn: () => Promise<T>) => Promise.all(Array.from({ length: 32 }, fn))

test('parallel chats admit exactly the minute capacity and charge other buckets on denial', async () => {
  const store = createMemoryAccessStore(() => 1000)
  const limiter = new UserRateLimiter(
    { enabled: true, requestsPerMinute: 10, requestsPerHour: 100, requestsPerDay: 1000 },
    store
  )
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
