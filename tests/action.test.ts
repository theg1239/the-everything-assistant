import assert from 'node:assert/strict'
import test, { afterEach } from 'node:test'
import * as z from 'zod'
import { runAction } from '../lib/action'

const originalAdmin = process.env.RATE_LIMIT_ADMIN_EMAIL
afterEach(() => {
  if (originalAdmin === undefined) delete process.env.RATE_LIMIT_ADMIN_EMAIL
  else process.env.RATE_LIMIT_ADMIN_EMAIL = originalAdmin
})

const signedIn = (email = 'a@example.invalid') => async () => ({ user: { id: 'owner', email } })
const schema = z.string().trim().min(1)
const echo = async (actor: { id: string }, value: string) =>
  ({ ok: true, data: `${actor.id}:${value}` }) as const

test('rejects signed-out callers and invalid input before running', async () => {
  let ran = false
  const run = async () => {
    ran = true
    return { ok: true, data: null } as const
  }
  const spec = { role: 'user', schema, limit: null } as const
  assert.deepEqual(await runAction({ ...spec, getSession: async () => null }, 'x', run), {
    ok: false,
    code: 'unauthorized',
  })
  assert.deepEqual(await runAction({ ...spec, getSession: signedIn() }, ' ', run), {
    ok: false,
    code: 'invalid',
  })
  assert.equal(ran, false)
})

test('passes the session user and the parsed input to the action', async () => {
  const spec = { role: 'user', schema, limit: null, getSession: signedIn() } as const
  assert.deepEqual(await runAction(spec, ' x ', echo), { ok: true, data: 'owner:x' })
})

test('admin actions fail closed without a configured admin and refuse other users', async () => {
  const spec = { role: 'admin', schema, limit: null, getSession: signedIn() } as const
  delete process.env.RATE_LIMIT_ADMIN_EMAIL
  assert.deepEqual(await runAction(spec, 'x', echo), { ok: false, code: 'unavailable' })
  process.env.RATE_LIMIT_ADMIN_EMAIL = 'b@example.invalid'
  assert.deepEqual(await runAction(spec, 'x', echo), { ok: false, code: 'forbidden' })
  process.env.RATE_LIMIT_ADMIN_EMAIL = 'a@example.invalid'
  assert.deepEqual(await runAction(spec, 'x', echo), { ok: true, data: 'owner:x' })
})

test('a denied quota stops the action, and thrown details never reach the caller', async () => {
  const denied = { ok: false, code: 'limited', resetTime: 123 } as const
  const spec = { role: 'user', schema, getSession: signedIn() } as const
  assert.deepEqual(await runAction({ ...spec, limit: async () => denied }, 'x', echo), denied)
  const failing = async () => Promise.reject(new Error('sensitive'))
  assert.deepEqual(await runAction({ ...spec, limit: null }, 'x', failing), {
    ok: false,
    code: 'internal',
  })
})
