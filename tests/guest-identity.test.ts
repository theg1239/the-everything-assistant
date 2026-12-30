import assert from 'node:assert/strict'
import test from 'node:test'
import { getClientIp } from '../lib/client-ip'
import { createGuestId, signGuestId, verifyGuestCookie } from '../lib/guest-identity'

test('getClientIp trusts only the platform-set header', () => {
  const spoofed = new Headers({
    'x-forwarded-for': '6.6.6.6, 203.0.113.1',
    'cf-connecting-ip': '7.7.7.7',
    'x-real-ip': '198.51.100.2',
  })
  assert.equal(getClientIp(spoofed, 'cloudflare'), '7.7.7.7')
  // Elsewhere the nearest proxy's (rightmost) hop wins over the client-controlled leftmost.
  assert.equal(getClientIp(spoofed, 'other'), '203.0.113.1')
  assert.equal(getClientIp(new Headers({ 'cf-connecting-ip': 'not an ip' }), 'cloudflare'), null)
  assert.equal(getClientIp(new Headers(), 'cloudflare'), null)
})

test('guest cookie round-trips and rejects tampering', async () => {
  const secret = 'test-secret'
  const id = createGuestId()
  const cookie = await signGuestId(id, secret)
  assert.equal(await verifyGuestCookie(cookie, secret), id)
  assert.equal(await verifyGuestCookie(cookie, 'other-secret'), null)
  const [, signature] = cookie.split('.')
  assert.equal(await verifyGuestCookie(`${createGuestId()}.${signature}`, secret), null)
  assert.equal(await verifyGuestCookie(`${id}.`, secret), null)
  assert.equal(await verifyGuestCookie(`${id}`, secret), null)
  assert.equal(await verifyGuestCookie(`${cookie}.extra`, secret), null)
  assert.equal(await verifyGuestCookie(undefined, secret), null)
})
