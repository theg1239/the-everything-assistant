import assert from 'node:assert/strict'
import test from 'node:test'
import { Pool } from 'pg'
import { searchPapers } from '../lib/papers/search'

process.env.PAPERS_DATABASE_URL = 'postgres://fixture@127.0.0.1:1/fixture'
process.env.EXAMCOOKER_API_KEY = 'fixture'

const paper = {
  title: 'BCSE302L FAT 2024',
  examType: 'FAT',
  year: '2024',
  metadata: 'A1 Fall',
  url: 'https://example.test/paper.pdf',
}

test('public uses four sources and chat skips Vault. Duplicate URLs keep the archive record', async t => {
  t.mock.method(Pool.prototype, 'query', async () => ({ rows: [paper] }))
  const calls: string[] = []
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    calls.push(new URL(url).hostname)
    assert.ok(init.signal)
    assert.notEqual(init.method, 'HEAD')
    if (url.includes('vitpapervault')) return Response.json({ data: [] })
    return Response.json({ success: true, papers: [{ ...paper, finalUrl: paper.url }] })
  })
  for (const audience of ['public', 'chat'] as const) {
    calls.length = 0
    const result = await searchPapers(audience, 'BCSE302L')
    assert.deepEqual(result.papers, [{ ...paper, source: 'VIT Papers Archive' }])
    assert.deepEqual(result.sourceErrors, [])
    assert.equal(result.sources.length, audience === 'public' ? 4 : 3)
    assert.equal(calls.includes('api.vitpapervault.in'), audience === 'public')
    assert.equal(calls.length, audience === 'public' ? 5 : 4)
  }
})

test('a rejected archive and a failed ExamCooker alias preserve available results without leaking errors', async t => {
  t.mock.method(Pool.prototype, 'query', async () => {
    throw new Error('private db error')
  })
  t.mock.method(globalThis, 'fetch', async (url: string) => {
    if (url.includes('codechef'))
      return Response.json({ papers: [{ finalUrl: 'javascript:alert(1)' }] })
    if (url.includes('subject=BCSE302L')) return new Response(null, { status: 502 })
    return Response.json({ success: true, papers: [paper] })
  })
  const result = await searchPapers('chat', 'BCSE302L')
  assert.deepEqual(
    result.papers.map(p => p.url),
    [paper.url]
  )
  assert.deepEqual(
    result.sourceErrors.map(e => e.source),
    ['VIT Papers Archive', 'CodeChef', 'ExamCooker']
  )
  assert.doesNotMatch(JSON.stringify(result), /private db/)
})

test('an upstream ignoring cancellation cannot hold the whole search open', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  t.mock.method(Pool.prototype, 'query', async () => ({ rows: [paper] }))
  const signals: AbortSignal[] = []
  t.mock.method(globalThis, 'fetch', (_: string, init: RequestInit) => {
    if (init.signal) signals.push(init.signal)
    return new Promise(() => {})
  })
  const pending = searchPapers('public', 'BCSE302L')
  await new Promise(resolve => setImmediate(resolve))
  t.mock.timers.tick(5000)
  const result = await pending
  assert.equal(result.papers.length, 1)
  assert.equal(result.sourceErrors.length, 3)
  assert.equal(signals.length, 5)
  assert.ok(signals.every(signal => signal.aborted))
})
