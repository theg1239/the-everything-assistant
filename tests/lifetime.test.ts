import assert from 'node:assert/strict'
import test from 'node:test'
import { RequestLifetime } from '../worker/lifetime'

test('one connection that will not close leaves no other open', async t => {
  t.mock.method(console, 'error', () => {})
  const scope = new RequestLifetime()
  let closed = false
  scope.cleanup.push(
    () => Promise.reject(new Error('gone')),
    async () => {
      await Promise.resolve()
      closed = true
    }
  )
  await scope.finish()
  assert.ok(closed)
})
