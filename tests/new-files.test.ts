import assert from 'node:assert/strict'
import test from 'node:test'
import { waitForFile } from '../worker/new-files'

const ask = (path: string, method = 'GET') => {
  const url = new URL(path, 'https://app.test')
  return waitForFile(new Request(url, { method }), url, 0)
}

test('a new file that has not arrived is asked for again a few times, then reported missing', async () => {
  let path = '/_next/static/chunks/page-a1b2.js'
  let asked = 0
  for (let answer = await ask(path); answer; answer = await ask(path)) {
    assert.equal(answer.status, 307)
    assert.equal(answer.headers.get('Cache-Control'), 'no-store')
    path = answer.headers.get('Location')!
    assert.ok(path.startsWith('/_next/static/chunks/page-a1b2.js?'))
    assert.ok(++asked < 20)
  }
  assert.equal(asked, 8)
})

test('pages, other methods and odd counts are not held up', async () => {
  assert.equal(await ask('/chat/1'), null)
  assert.equal(await ask('/_next/static/a.js', 'POST'), null)
  assert.equal(await ask('/_next/static/a.js?again=x'), null)
  assert.equal(await ask('/_next/static/a.js?again=-4'), null)
})
