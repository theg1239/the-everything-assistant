import test from 'node:test'
import assert from 'node:assert/strict'
import { signGuestProof, verifyGuestProof, GUEST_PROOF_TTL_SECONDS } from '../lib/guest-identity'
import { verifyTurnstileToken } from '../lib/guest-turnstile'

test('a proof expires and applies only to the verified guest', () => {
  const proof = signGuestProof('alice', 'secret', 1000)
  assert.ok(verifyGuestProof(proof, 'alice', 'secret', 1001))
  assert.equal(verifyGuestProof(proof, 'bob', 'secret', 1001), false)
  assert.equal(
    verifyGuestProof(proof, 'alice', 'secret', (GUEST_PROOF_TTL_SECONDS + 1) * 1000),
    false
  )
  assert.equal(verifyGuestProof(proof + 'x', 'alice', 'secret', 1001), false)
})

test('configured Turnstile requires a valid challenge', async t => {
  const request = t.mock.method(globalThis, 'fetch', async () => Response.json({ success: false }))
  assert.equal(await verifyTurnstileToken('secret', null, null), false)
  assert.equal(request.mock.callCount(), 0)
  assert.equal(await verifyTurnstileToken('secret', 'invalid', null), false)
  request.mock.mockImplementation(async () => Response.json({ success: true }))
  assert.equal(await verifyTurnstileToken('secret', 'valid', null), true)
})
