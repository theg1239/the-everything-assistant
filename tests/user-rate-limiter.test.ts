import assert from 'node:assert/strict'
import test, { afterEach, beforeEach } from 'node:test'
import { classifyChatError } from '../lib/chat-errors'
import { enforceUserRateLimit } from '../lib/user-rate-limiter'

let savedEnabled: string | undefined

beforeEach(() => {
  savedEnabled = process.env.USER_RATE_LIMITING_ENABLED
  delete process.env.USER_RATE_LIMITING_ENABLED
})

afterEach(() => {
  if (savedEnabled === undefined) delete process.env.USER_RATE_LIMITING_ENABLED
  else process.env.USER_RATE_LIMITING_ENABLED = savedEnabled
})

test('enforceUserRateLimit fails closed without AccessState for real users, no-op when disabled or anonymous', async () => {
  await assert.rejects(enforceUserRateLimit('user-1'), /AccessState Durable Object required/)
  for (const userId of ['', null, undefined]) {
    await assert.doesNotReject(enforceUserRateLimit(userId), String(userId))
  }
  process.env.USER_RATE_LIMITING_ENABLED = 'false'
  await assert.doesNotReject(enforceUserRateLimit('user-1'))
})

test('a personal limit supplies the retry time without displaying the error code', () => {
  const resetTime = Date.now() + 60_000
  const error = new Error(
    JSON.stringify({
      error: 'RATE_LIMIT_EXCEEDED',
      type: 'user_rate_limit',
      resetTime,
    })
  )
  const info = classifyChatError(error)
  assert.ok(info.kind === 'rate_limit' && info.scope === 'user')
  assert.equal(info.resetTime, resetTime)
  assert.equal(info.message, undefined)
})
