import assert from 'node:assert/strict'
import test from 'node:test'
import { readSignInRequest, signInCookie } from '@/lib/sign-in-request'

const valueOf = (cookie: string) => decodeURIComponent(cookie.split(';')[0]!.split('=')[1]!)

test('a reload comes back at the code until the code has run out', () => {
  const asked = { email: 'neha+1@example.invalid', at: Date.now() }
  assert.deepEqual(readSignInRequest(valueOf(signInCookie(asked))), asked)
  const old = { ...asked, at: Date.now() - 11 * 60 * 1000 }
  assert.equal(readSignInRequest(valueOf(signInCookie(old))), null)
})

test('a cleared, broken or odd cookie starts from the beginning', () => {
  assert.equal(readSignInRequest(valueOf(signInCookie(null))), null)
  for (const value of [undefined, '{', '[]', '{"email":1,"at":2}', '{"email":"a@b.c"}'])
    assert.equal(readSignInRequest(value), null)
})
