import assert from 'node:assert/strict'
import test from 'node:test'
import { GET } from '../app/api/papers/[...path]/route'
import { ownPaperLinks } from '../lib/papers/files'

process.env.NEXT_PUBLIC_BASE_URL = 'https://app.test'
process.env.SHARED_PAPERS_FILES = 'https://files.test/shared/'

test('saved links open from our own address and other links stay', () => {
  assert.deepEqual(
    ownPaperLinks([
      { url: 'https://files.test/shared/papers/a.pdf', source: 'Old name' },
      'https://files.test/b.pdf',
    ]),
    [{ url: 'https://app.test/api/papers/papers/a.pdf', source: '' }, 'https://files.test/b.pdf']
  )
  assert.equal(
    ownPaperLinks('see [FAT](https://files.test/shared/a.pdf)'),
    'see [FAT](https://app.test/api/papers/a.pdf)'
  )
  assert.equal(ownPaperLinks(undefined), undefined)
})

test('only PDF files in the shared folder can be opened', async t => {
  const fetch = t.mock.method(globalThis, 'fetch', async (url: string) =>
    url.endsWith('/gone.pdf') ? new Response(null, { status: 404 }) : new Response('%PDF-1.7')
  )
  const open = (...path: string[]) =>
    GET(new Request('https://app.test/api/papers/x'), { params: Promise.resolve({ path }) })
  const found = await open('papers', '1-a.pdf')
  assert.equal(await found.text(), '%PDF-1.7')
  assert.equal(found.headers.get('Content-Type'), 'application/pdf')
  assert.equal(fetch.mock.calls[0]!.arguments[0], 'https://files.test/shared/papers/1-a.pdf')
  assert.equal((await open('papers', 'gone.pdf')).status, 404)
  const asked = fetch.mock.callCount()
  for (const path of [
    ['..', 'secret.pdf'],
    ['a.html'],
    ['a%2f..%2fb.pdf'],
    ['', 'a.pdf'],
    ['a.pdf?x=.pdf'],
  ])
    assert.equal((await open(...path)).status, 404)
  assert.equal(fetch.mock.callCount(), asked)
})
