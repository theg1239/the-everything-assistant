import assert from 'node:assert/strict'
import test, { type TestContext } from 'node:test'
import { NextRequest } from 'next/server'
import { Pool } from 'pg'
import { GET } from '../app/api/public/papers/search/route'
import { POST } from '../app/api/lyrics/route'

process.env.PAPERS_DATABASE_URL = 'postgres://fixture@127.0.0.1:1/fixture'
process.env.EXAMCOOKER_API_KEY = 'fixture'
process.env.SHARED_PAPERS_URL = 'https://shared.test/api/papers'

function fakeCache(t: TestContext) {
  const entries = new Map<string, Response>()
  const cache = {
    match: async (key: string) => entries.get(key)?.clone(),
    put: async (key: string, response: Response) => entries.set(key, response),
  }
  const original = Object.getOwnPropertyDescriptor(globalThis, 'caches')
  Object.defineProperty(globalThis, 'caches', {
    configurable: true,
    value: { open: async () => cache },
  })
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'caches', original)
    else Reflect.deleteProperty(globalThis, 'caches')
  })
  return { cache, entries }
}

const get = (query: string) =>
  GET(new NextRequest('https://example.test/api/public/papers/search?' + query))
const post = (body: unknown) =>
  POST(
    new NextRequest('https://example.test/api/lyrics', {
      method: 'POST',
      body: JSON.stringify(body),
    })
  )

function emptySources(url: string) {
  return Response.json(
    url.startsWith('https://shared.test/') ? { data: { papers: [] } } : { success: true, papers: [] }
  )
}

test('reject invalid, conflicting, oversized and injected queries before I/O, preserve ambiguity', async t => {
  const db = t.mock.method(Pool.prototype, 'query', async () => ({ rows: [] }))
  const fetch = t.mock.method(globalThis, 'fetch', emptySources)
  for (const query of [
    '',
    'course=+++',
    'course=BCSE302L&year=2024.5',
    'q=BCSE302L&year=0000',
    'course=BCSE302L&year=2024%20OR%201=1',
    "q=BCSE302L'%20OR%201=1--",
    'course=%25',
    'q=BCSE302L&exam=cat_1',
    'q=BCSE302L&examType=quiz&exam=fat',
    'q=BCSE302L&limit=100000',
    'q=BCSE302L&q=BCSE303L',
    'q=BCSE302L&year=2023&year=2024',
    'query=' + 'A'.repeat(101),
    'course=BCSE302L&exam=' + 'A'.repeat(10000),
  ])
    assert.equal((await get(query)).status, 400, query)
  const ambiguous = await get('query=database')
  assert.equal(ambiguous.status, 400)
  const body = await ambiguous.json()
  assert.equal(body.error, 'ambiguous_course')
  assert.ok(body.candidates.length > 1)
  assert.equal(db.mock.callCount(), 0)
  assert.equal(fetch.mock.callCount(), 0)
})

test('normalized aliases share a three-hour result. Different filters miss', async t => {
  const { entries } = fakeCache(t)
  const db = t.mock.method(Pool.prototype, 'query', async () => ({
    rows: [
      {
        courseCode: 'BCSE302L',
        title: '2025 CAT-1',
        url: 'https://example.test/a.pdf',
        examType: 'CAT-1',
        year: '2025',
        metadata: '',
      },
    ],
  }))
  const fetch = t.mock.method(globalThis, 'fetch', emptySources)
  for (const query of [
    'subject=bcse+302l&exam=CAT-1',
    'courseCode=BCSE302L&examType=cat1',
    'q=BCSE302L&exam=Cat+1',
  ]) {
    const response = await get(query + '&year=2025')
    assert.equal(response.status, 200)
    assert.equal((await response.json()).totalFound, 1)
  }
  assert.equal(db.mock.callCount(), 1)
  assert.equal(fetch.mock.callCount(), 2)
  assert.equal(entries.size, 1)
  assert.equal([...entries.values()][0]?.headers.get('Cache-Control'), 'public, max-age=10800')
  await get('course=BCSE302L&examType=cat1&year=2024')
  await get('course=BCSE302L&examType=cat2&year=2025')
  await get('course=BCSE303L&examType=cat1&year=2025')
  assert.equal(db.mock.callCount(), 4)
})

test('an incomplete empty search is retried. Only a confirmed miss is cached for five minutes', async t => {
  const { entries } = fakeCache(t)
  const db = t.mock.method(Pool.prototype, 'query', async () => ({ rows: [] }))
  let failed = true
  t.mock.method(globalThis, 'fetch', (url: string) =>
    failed && url.startsWith('https://shared.test/')
      ? Response.json({ error: 'offline' })
      : emptySources(url)
  )
  const query = 'course=BCSE302L'
  assert.equal((await get(query)).status, 503)
  assert.equal(entries.size, 0)
  failed = false
  assert.equal((await (await get(query)).json()).totalFound, 0)
  assert.equal((await get(query)).status, 200)
  assert.equal(db.mock.callCount(), 2)
  assert.equal([...entries.values()][0]?.headers.get('Cache-Control'), 'public, max-age=300')
})

test('cache failures do not hide partial results', async t => {
  const { cache } = fakeCache(t)
  t.mock.method(cache, 'match', async () => {
    throw new Error('cache down')
  })
  t.mock.method(cache, 'put', async () => {
    throw new Error('cache down')
  })
  t.mock.method(Pool.prototype, 'query', async () => {
    throw new Error('private')
  })
  t.mock.method(globalThis, 'fetch', (url: string) =>
    url.includes('examcooker')
      ? Response.json({
          papers: [
            {
              title: 'test',
              fileUrl: 'https://example.test/1',
              course: { code: 'BCSE302L' },
              examLabel: null,
              year: null,
              semester: null,
              campus: 'VELLORE',
              slot: null,
              hasAnswerKey: false,
              questionPaper: null,
            },
          ],
        })
      : emptySources(url)
  )
  const result = await (await get('q=BCSE302L')).json()
  assert.equal(result.totalFound, 1)
  assert.deepEqual(result.unavailable, ['Archive'])
})

test('lyrics bound track fields and body, retry failures, and cache by title, artist and album', async t => {
  const { entries } = fakeCache(t)
  let failed = true
  const fetch = t.mock.method(globalThis, 'fetch', async () =>
    failed ? new Response(null, { status: 502 }) : Response.json([{ plainLyrics: 'fixture' }])
  )
  for (const body of [
    {},
    { title: ' ' },
    { artist: 1 },
    { title: 'a'.repeat(201) },
    { title: 'abc', album: 'b'.repeat(201) },
    { extra: 'x'.repeat(4097) },
  ]) {
    assert.equal((await post(body)).status, 400)
  }
  assert.equal(fetch.mock.callCount(), 0)
  assert.equal((await post({ title: 'track' })).status, 503)
  assert.equal(entries.size, 0)
  failed = false
  for (const title of ['track', ' track '])
    assert.equal((await (await post({ title })).json()).lyrics, 'fixture')
  await post({ title: 'track', artist: 'artist' })
  await post({ title: 'track', artist: 'artist', album: 'album' })
  assert.equal(fetch.mock.callCount(), 4)
  assert.equal(entries.size, 3)
})
