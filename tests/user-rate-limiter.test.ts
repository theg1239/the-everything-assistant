import assert from 'node:assert/strict'
import test, { afterEach, beforeEach } from 'node:test'
import { enforceUserRateLimit, loadUserRateLimitConfig } from '../lib/user-rate-limiter'

const ENV_KEYS = [
  'USER_RATE_LIMITING_ENABLED',
  'USER_RATE_LIMIT_REQUESTS_PER_MINUTE',
  'USER_RATE_LIMIT_REQUESTS_PER_HOUR',
  'USER_RATE_LIMIT_REQUESTS_PER_DAY',
  'NODE_ENV',
] as const

let savedEnv: Record<string, string | undefined> = {}

beforeEach(() => {
  savedEnv = Object.fromEntries(ENV_KEYS.map(key => [key, process.env[key]]))
  for (const key of ENV_KEYS) delete process.env[key]
})

afterEach(() => {
  for (const key of ENV_KEYS) {
    const value = savedEnv[key]
    if (value === undefined) delete process.env[key]
    else Object.assign(process.env, { [key]: value })
  }
})

test('loadUserRateLimitConfig reads env with defaults', () => {
  assert.deepEqual(loadUserRateLimitConfig(), {
    requestsPerMinute: 10,
    requestsPerHour: 100,
    requestsPerDay: 1000,
    enabled: true,
  })
  process.env.USER_RATE_LIMITING_ENABLED = 'false'
  process.env.USER_RATE_LIMIT_REQUESTS_PER_MINUTE = '3'
  assert.equal(loadUserRateLimitConfig().enabled, false)
  assert.equal(loadUserRateLimitConfig().requestsPerMinute, 3)
})

test('is a no-op without AccessState when USER_RATE_LIMITING_ENABLED=false', async () => {
  process.env.USER_RATE_LIMITING_ENABLED = 'false'
  await assert.doesNotReject(enforceUserRateLimit('user-1'))
})

test('is a no-op without AccessState for anonymous users', async () => {
  for (const userId of ['', null, undefined]) {
    await assert.doesNotReject(enforceUserRateLimit(userId), String(userId))
  }
})

test('fails closed without AccessState when enabled for a real user', async () => {
  await assert.rejects(enforceUserRateLimit('user-1'), /AccessState Durable Object required/)
  process.env.USER_RATE_LIMITING_ENABLED = 'false'
  await assert.doesNotReject(enforceUserRateLimit('user-1'))
})
