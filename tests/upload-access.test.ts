import test from 'node:test'
import assert from 'node:assert/strict'
import { createMemoryAccessStore } from '../lib/access-state'
import {
  reserveUpload,
  modelUploadUrl,
  modelReadKey,
  temporaryId,
  uploadKey,
  uploadPrefixes,
} from '../lib/upload-access'

test('concurrent upload reservations enforce both student windows', async () => {
  let now = 0
  const store = createMemoryAccessStore(() => now)
  const race = async (user: string, size: number) =>
    (await Promise.all(Array.from({ length: 30 }, () => reserveUpload(store, user, size)))).filter(
      Boolean
    ).length
  assert.equal(await race('one', 1), 20)
  assert.equal(await race('two', 25 * 1024 * 1024), 4)
  now += 3600000
  assert.equal(await race('one', 1), 20)
  assert.equal(await race('two', 1), 0)
  now += 86400000
  assert.equal(await race('two', 25 * 1024 * 1024), 4)
})

test('model access grants expire and bind the file and owner without modifying the stored URL', t => {
  const env = process.env
  process.env = { ...env, NEXTAUTH_URL: 'https://example.test', NEXTAUTH_SECRET: 'test' }
  t.after(() => {
    process.env = env
  })
  const id = 'a'.repeat(21)
  const url = new URL('/api/files/upload?id=' + id, process.env.NEXTAUTH_URL)
  const signed = modelUploadUrl(url, 'one')
  assert.equal(modelReadKey(url), null)
  assert.equal(modelReadKey(signed), uploadKey('one', id))
  const temporary = temporaryId()
  const download = modelUploadUrl(new URL('/api/files/upload?id=' + temporary, url), 'one')
  assert.equal(modelReadKey(download), uploadKey('one', temporary))
  assert.match(uploadKey('one', temporary), /^temp\//)
  const prefixes = uploadPrefixes('one')
  assert.ok(prefixes.some(prefix => uploadKey('one', id).startsWith(prefix)))
  assert.ok(prefixes.some(prefix => uploadKey('one', temporary).startsWith(prefix)))
  for (const [name, value] of [
    ['id', 'b'.repeat(21)],
    ['owner', '0'.repeat(64)],
    ['expires', '9999999999999'],
  ] as const) {
    const tampered = new URL(signed)
    tampered.searchParams.set(name, value)
    assert.equal(modelReadKey(tampered), null)
  }
  t.mock.method(Date, 'now', () => Number(signed.searchParams.get('expires')))
  assert.equal(modelReadKey(signed), null)
})
