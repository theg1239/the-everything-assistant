import assert from 'node:assert/strict'
import test from 'node:test'
import { createMemoryAccessStore } from '../lib/access-state'
import { deliverBriefing } from '../lib/hub/briefing-email'
import { sendEmail, type EmailBinding } from '../lib/email/send'

test('parallel briefings share a student quota and leave room for login mail', async t => {
  const env = process.env
  process.env = { ...env, EMAIL_DAILY_LIMIT: '8' }
  t.after(() => {
    process.env = env
  })
  const store = createMemoryAccessStore()
  const messages: Parameters<EmailBinding['send']>[0][] = []
  const binding: EmailBinding = {
    async send(message) {
      messages.push(message)
      return { messageId: 'local' }
    },
  }
  const read = async () => ({ snapshots: [], lastSyncedAt: null })
  for (const id of ['one', 'two']) {
    const actor = { id, email: id + '@example.com' }
    const results = await Promise.all(
      Array.from({ length: 10 }, () => deliverBriefing(actor, store, binding, read))
    )
    assert.equal(results.filter(r => r === 'sent').length, 3)
    assert.equal(messages.filter(m => m.to === actor.email).length, 3)
  }
  assert.equal(
    await deliverBriefing({ id: 'three', email: 'three@example.com' }, store, binding, read),
    'limited'
  )
  assert.equal(messages.length, 6)
  for (const message of messages) {
    assert.match(message.text, /link your account/)
    assert.doesNotMatch(message.html, /—|\bVIT\b|gradient/i)
  }
  assert.equal(await sendEmail(store, 'login', 'a@example.com', 'code', ['123'], binding), 'sent')
})

test('only provider quota errors pause the batch, and a missing binding disables delivery', async () => {
  const store = createMemoryAccessStore()
  const send = (binding: EmailBinding | null) =>
    sendEmail(store, 'login', 'one@example.com', 'code', ['123'], binding)
  assert.equal(await send(null), 'unavailable')
  for (const [code, result] of [
    ['E_DAILY_LIMIT_EXCEEDED', 'limited'],
    ['E_RATE_LIMIT_EXCEEDED', 'limited'],
    ['E_SENDER_DOMAIN_NOT_AVAILABLE', 'unavailable'],
    ['E_RECIPIENT_SUPPRESSED', 'unavailable'],
  ]) {
    const outcome = await send({
      async send() {
        throw Object.assign(new Error('fixture'), { code })
      },
    })
    assert.equal(outcome, result)
  }
})
