import assert from 'node:assert/strict'
import test from 'node:test'
import { Resend } from 'resend'
import { createMemoryAccessStore } from '../lib/access-state'
import { briefingRequest, deliverBriefing } from '../lib/hub/briefing-email'

test('briefing accepts only a nearby ISO schedule, never a recipient or client copy', () => {
  for (const value of [
    { email: 'a@example.com' },
    { messages: [] },
    { scheduledAt: 'tomorrow' },
    { scheduledAt: new Date(Date.now() + 90_000_000).toISOString() },
  ]) {
    assert.equal(briefingRequest.safeParse(value).success, false)
  }
})

test('parallel sends share a student quota and reserve a scheduled day once', async t => {
  const store = createMemoryAccessStore()
  const client = new Resend('fake')
  const send = t.mock.method(client.emails, 'send', async () => ({
    data: { id: 'fake' },
    error: null,
  }))
  const actor = { id: 'one', email: 'one@example.com' }
  const read = async (id: string) => {
    assert.equal(id, actor.id)
    return { snapshots: [], lastSyncedAt: null }
  }
  const schedule = { scheduledAt: new Date(Date.now() + 60000).toISOString() }
  const race = (input: { scheduledAt?: string }) =>
    Promise.all(
      Array.from({ length: 10 }, () => deliverBriefing(actor, input, store, client, read))
    )
  assert.equal((await race(schedule)).filter(r => r.ok).length, 1)
  assert.equal((await race({})).filter(r => r.ok).length, 2)
  assert.equal(send.mock.callCount(), 3)
  for (const call of send.mock.calls) {
    const [payload] = call.arguments
    assert.ok(payload?.text)
    assert.equal(payload.to, actor.email)
    assert.match(payload.text, /Link your account/)
    assert.doesNotMatch(payload.text, /—|\bVIT\b|gradient/i)
  }
})
