import assert from 'node:assert/strict'
import test from 'node:test'
import {
  GUEST_PROOF_TTL_SECONDS,
  TURNSTILE_TEST_SECRET_KEY_PASS,
  TURNSTILE_TEST_SITE_KEY_PASS,
  getPublicTurnstileSiteKey,
  loadTurnstileConfig,
  signGuestProof,
  verifyGuestProof,
  verifyTurnstileToken,
} from '../lib/guest-turnstile'

test('loadTurnstileConfig fails closed in production when TURNSTILE_SECRET_KEY is missing', () => {
  const prodMissing = loadTurnstileConfig({ NODE_ENV: 'production' })
  assert.equal(prodMissing.secretKey, null)
  assert.equal(prodMissing.isProduction, true)
  assert.equal(getPublicTurnstileSiteKey({ NODE_ENV: 'production' }), null)

  const prodConfigured = loadTurnstileConfig({
    NODE_ENV: 'production',
    TURNSTILE_SECRET_KEY: '0xreal-secret',
  })
  assert.equal(prodConfigured.secretKey, '0xreal-secret')
  assert.equal(prodConfigured.isTestKey, false)
  assert.equal(
    getPublicTurnstileSiteKey({
      NODE_ENV: 'production',
      NEXT_PUBLIC_TURNSTILE_SITE_KEY: '0xreal-site',
    }),
    '0xreal-site'
  )

  // Development falls back to Cloudflare's documented test keys.
  const devDefault = loadTurnstileConfig({ NODE_ENV: 'development' })
  assert.equal(devDefault.secretKey, TURNSTILE_TEST_SECRET_KEY_PASS)
  assert.equal(devDefault.isTestKey, true)
  assert.equal(getPublicTurnstileSiteKey({ NODE_ENV: 'development' }), TURNSTILE_TEST_SITE_KEY_PASS)
})

test('verifyTurnstileToken rejects missing secret, missing token, failed siteverify, and network errors', async () => {
  // Missing secret in production fails closed without calling fetch.
  let fetchCalled = false
  const spyFetch = async () => {
    fetchCalled = true
    return new Response(JSON.stringify({ success: true }), { status: 200 })
  }
  const missingSecret = await verifyTurnstileToken({
    token: 'some-token',
    config: { secretKey: null, isTestKey: false, isProduction: true },
    fetchImpl: spyFetch,
  })
  assert.deepEqual(missingSecret, { ok: false, reason: 'missing_secret' })
  assert.equal(fetchCalled, false)

  // Missing token rejects without hitting network.
  const missingToken = await verifyTurnstileToken({
    token: '   ',
    config: { secretKey: 'secret', isTestKey: false, isProduction: true },
    fetchImpl: spyFetch,
  })
  assert.deepEqual(missingToken, { ok: false, reason: 'missing_token' })
  assert.equal(fetchCalled, false)

  // Cloudflare rejection returns ok: false + error codes.
  const rejected = await verifyTurnstileToken({
    token: 'bad-token',
    remoteIp: '203.0.113.1',
    config: { secretKey: 'secret', isTestKey: false, isProduction: true },
    fetchImpl: async () =>
      new Response(JSON.stringify({ success: false, 'error-codes': ['invalid-input-response'] }), {
        status: 200,
      }),
  })
  assert.deepEqual(rejected, { ok: false, reason: 'rejected', codes: ['invalid-input-response'] })

  // Network error fails closed.
  const netErr = await verifyTurnstileToken({
    token: 'some-token',
    config: { secretKey: 'secret', isTestKey: false, isProduction: true },
    fetchImpl: async () => {
      throw new Error('ECONNREFUSED')
    },
  })
  assert.deepEqual(netErr, { ok: false, reason: 'network_error' })

  // Valid response passes and sends expected form body.
  let receivedBody = ''
  const ok = await verifyTurnstileToken({
    token: 'good-token',
    remoteIp: '203.0.113.2',
    config: { secretKey: 'real-secret', isTestKey: false, isProduction: true },
    fetchImpl: async (_url, init) => {
      receivedBody = String(init?.body ?? '')
      return new Response(JSON.stringify({ success: true }), { status: 200 })
    },
  })
  assert.deepEqual(ok, { ok: true })
  const params = new URLSearchParams(receivedBody)
  assert.equal(params.get('secret'), 'real-secret')
  assert.equal(params.get('response'), 'good-token')
  assert.equal(params.get('remoteip'), '203.0.113.2')
})

test('short-lived signed guest proof binds to guestId, expires, and rejects tampering', async () => {
  const secret = 'proof-signing-secret'
  const now = 1_800_000_000_000
  const { token, expiresAtMs } = await signGuestProof('guest-123', secret, { nowMs: now })

  assert.equal(expiresAtMs, Math.floor(now / 1000) * 1000 + GUEST_PROOF_TTL_SECONDS * 1000)
  assert.equal(await verifyGuestProof(token, 'guest-123', secret, now + 60_000), true)

  // Bound to guestId: cannot be replayed by another guest.
  assert.equal(await verifyGuestProof(token, 'guest-999', secret, now + 60_000), false)

  // Wrong secret fails.
  assert.equal(await verifyGuestProof(token, 'guest-123', 'other-secret', now + 60_000), false)

  // Expired proof fails.
  assert.equal(await verifyGuestProof(token, 'guest-123', secret, expiresAtMs + 1000), false)

  // Tampered expiry fails.
  const [id, exp, sig] = token.split('.')
  const extended = `${id}.${Number(exp) + 9999}.${sig}`
  assert.equal(await verifyGuestProof(extended, 'guest-123', secret, now + 60_000), false)
  assert.equal(await verifyGuestProof(undefined, 'guest-123', secret, now), false)
})
