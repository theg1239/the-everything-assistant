import assert from 'node:assert/strict'
import test from 'node:test'
import { fetchDirect } from '../lib/fetch-direct'

test('a file is fetched with an option Workers accept, and a redirect is refused', async t => {
  let answer = new Response('ok')
  const fetch = t.mock.method(globalThis, 'fetch', async () => answer)
  assert.equal(await (await fetchDirect('https://files.test/a')).text(), 'ok')
  assert.deepEqual(fetch.mock.calls[0]!.arguments, ['https://files.test/a', { redirect: 'manual' }])
  answer = new Response(null, { status: 302, headers: { location: 'https://other.test' } })
  await assert.rejects(fetchDirect('https://files.test/a'), /redirect/)
})
