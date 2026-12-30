import assert from 'node:assert/strict'
import { test } from 'node:test'
import { safeReturnPath } from '../lib/safe-return-path'

test('keeps paths on this site', () => {
  assert.equal(safeReturnPath('/chat/abc?tab=files#last'), '/chat/abc?tab=files#last')
})

test('sends anything that leaves the site, or loops to sign-in, home', () => {
  for (const raw of [
    undefined,
    '',
    'https://evil.example',
    '//evil.example',
    '/\\evil.example',
    '/\t/evil.example',
    '/\n/evil.example',
    '/.//evil.example',
    '/a/..//evil.example',
    '/login',
    '/login?callbackUrl=/login',
    '/x/../login',
  ]) {
    assert.equal(safeReturnPath(raw), '/', JSON.stringify(raw))
  }
})
