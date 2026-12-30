import assert from 'node:assert/strict'
import test from 'node:test'
import { createMemoryAccessStore } from '../lib/access-state'
import { detectPersonalVtopIntent } from '../lib/guest-personal'
import {
  guestPolicyStore,
  loadGuestPolicyConfig,
  normalizeClientIpForQuota,
  readGuestQuotaStatus,
  reserveGuestQuota,
  reserveGuestSearch,
} from '../lib/guest-policy'

const config = {
  ...loadGuestPolicyConfig({}),
  perGuestLimit: 2,
  perIpLimit: 3,
  globalDailyLimit: 4,
}
const race = <T>(fn: () => Promise<T>) => Promise.all(Array.from({ length: 32 }, fn))

test('guest policy requires a store and shares quotas across equivalent addresses', () => {
  assert.equal(guestPolicyStore(null), null)
  assert.equal(normalizeClientIpForQuota('::ffff:203.0.113.5'), '203.0.113.5')
  assert.equal(
    normalizeClientIpForQuota('2001:db8:0:1::3'),
    normalizeClientIpForQuota('2001:0db8::1:0:0:0:1')
  )
  assert.equal(normalizeClientIpForQuota('bad'), normalizeClientIpForQuota(null))
})

test('parallel requests respect all three caps and denied attempts release earlier slots', async () => {
  const store = guestPolicyStore(createMemoryAccessStore())!
  const send = (id: string, ip = '2001:db8::a') => reserveGuestQuota(store, id, ip, config)
  const requests = await race(() => send('a'))
  assert.equal(requests.filter(r => r.allowed).length, 2)
  const peers = await race(() => send(crypto.randomUUID(), '2001:db8::b'))
  assert.equal(peers.filter(r => r.allowed).length, 1)
  assert.equal((await send('other')).allowed, false)
  assert.equal((await send('other', '192.0.2.1')).allowed, true)
  assert.equal((await send('fresh', '192.0.2.2')).allowed, false)
  assert.equal((await readGuestQuotaStatus(store, 'fresh', config)).remaining, 2)
})

test('overlapping failure callbacks refund once, without reducing a new window', async () => {
  let now = 0
  const store = guestPolicyStore(createMemoryAccessStore(() => now))!
  const send = () => reserveGuestQuota(store, 'a', null, config)
  const first = await send()
  const second = await send()
  assert.ok(first.allowed && second.allowed)
  await race(first.refund)
  assert.equal((await readGuestQuotaStatus(store, 'a', config)).remaining, 1)
  now = second.status.resetAt
  assert.ok((await send()).allowed)
  await second.refund()
  assert.equal((await readGuestQuotaStatus(store, 'a', config)).remaining, 1)
})

test('a store failure rolls back reservations and refuses the request', async () => {
  const store = guestPolicyStore(createMemoryAccessStore())!
  const broken = {
    ...store,
    increment: async (...args: Parameters<typeof store.increment>) => {
      if (args[0].includes(':ip:')) throw new Error('unavailable')
      return store.increment(...args)
    },
  }
  await assert.rejects(reserveGuestQuota(broken, 'a', null, config), /unavailable/)
  assert.equal((await readGuestQuotaStatus(store, 'a', config)).remaining, 2)
})

test('parallel turns cannot share a final search slot, unused slots return', async () => {
  const store = guestPolicyStore(createMemoryAccessStore())!
  const send = () =>
    reserveGuestSearch(store, crypto.randomUUID(), { ...config, globalWebSearchDailyLimit: 1 })
  const results = await race(send)
  const admitted = results.filter(r => r.allowed)
  assert.equal(admitted.length, 1)
  await admitted[0]!.refund()
  assert.ok((await send()).allowed)
})

test('personal records need sign-in while policy questions are public', () => {
  assert.ok(detectPersonalVtopIntent('check my attendance'))
  assert.ok(detectPersonalVtopIntent('show grades'))
  assert.equal(detectPersonalVtopIntent('what is the minimum attendance rule?'), null)
  assert.equal(detectPersonalVtopIntent('how does relative grading work?'), null)
})
