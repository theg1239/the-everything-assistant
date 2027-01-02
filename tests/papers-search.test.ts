import { searchCourseCatalog } from '../lib/course-map'
import assert from 'node:assert/strict'
import test from 'node:test'
import { Pool } from 'pg'
import { searchPapers } from '../lib/papers/search'
import { yearsHeld } from '../lib/papers/held-in'

process.env.PAPERS_DATABASE_URL = 'postgres://fixture@127.0.0.1:1/fixture'
process.env.EXAMCOOKER_API_KEY = 'fixture'
process.env.SHARED_PAPERS_URL = 'https://shared.test/api/papers'

const archived = {
  courseCode: 'BCSE302L',
  title: 'Database Systems',
  examType: 'FAT',
  year: '2024',
  metadata: 'A1 Fall',
  url: 'https://example.test/paper.pdf',
}
const shared = (...papers: object[]) => Response.json({ status: 'success', data: { papers } })
const examCooker = (...papers: object[]) =>
  Response.json({
    papers: papers.map(paper => ({
      title: '',
      examLabel: null,
      year: null,
      semester: null,
      campus: 'VELLORE',
      slot: null,
      hasAnswerKey: false,
      questionPaper: null,
      ...paper,
    })),
  })
const course = (code: string) => ({ code, title: '' })

test('every source is searched and a duplicate link keeps the archive record', async t => {
  t.mock.method(Pool.prototype, 'query', async () => ({ rows: [archived] }))
  t.mock.method(globalThis, 'fetch', async (url: string) =>
    url.startsWith('https://shared.test/')
      ? shared({ subject: 'Database Systems [BCSE302L]', file_url: archived.url, exam: 'FAT' })
      : examCooker({ course: course('BCSE302L'), fileUrl: archived.url })
  )
  const result = await searchPapers('bcse 302l')
  assert.deepEqual(result.papers, [{ ...archived, source: 'Archive' }])
  assert.equal(result.sources.length, 3)
  assert.deepEqual(result.unavailable, [])
})

test('a course name finds papers for each matching course and drops other courses', async t => {
  t.mock.method(Pool.prototype, 'query', async () => ({ rows: [] }))
  t.mock.method(globalThis, 'fetch', async (url: string) =>
    url.startsWith('https://shared.test/')
      ? shared(
          { subject: 'Operating Systems [BCSE303L]', file_url: 'https://example.test/1', exam: 'FAT' },
          { subject: 'Operating Systems [BITE303L]', file_url: 'https://example.test/2', exam: 'FAT' },
          { subject: 'Operating Systems [BITE303L]', file_url: 'https://example.test/3', exam: 'CAT-1' },
          { subject: 'Cooking [XXXX100L]', file_url: 'https://example.test/4', exam: 'FAT' }
        )
      : examCooker()
  )
  const { papers } = await searchPapers('operating systems', 'fat')
  assert.deepEqual(
    papers.map(paper => paper.courseCode),
    ['BCSE303L', 'BITE303L']
  )
})

test('a course name also finds papers the collections file under another spelling', async t => {
  t.mock.method(Pool.prototype, 'query', async () => ({ rows: [] }))
  t.mock.method(globalThis, 'fetch', async (url: string) => {
    const { searchParams } = new URL(url)
    const byCode = (searchParams.get('subject') ?? searchParams.get('q')) === 'BECE102L'
    if (!byCode) return url.startsWith('https://shared.test/') ? shared() : examCooker()
    return url.startsWith('https://shared.test/')
      ? shared({ subject: 'Digital Systems Design [BECE102L]', file_url: 'https://example.test/1', exam: 'CAT-2' })
      : examCooker({
          course: course('BECE102L'),
          fileUrl: 'https://example.test/2',
          examLabel: 'CAT-2',
          hasAnswerKey: true,
        })
  })
  const { papers } = await searchPapers('digital system design', 'cat2')
  assert.deepEqual(
    papers.map(paper => [paper.examType, paper.note]),
    [
      ['CAT-2', undefined],
      ['CAT-2', 'with answers'],
    ]
  )
})

test('a calendar year keeps the term held in it, not the whole academic year', async t => {
  t.mock.method(Pool.prototype, 'query', async () => ({ rows: [] }))
  const paper = (semester: string) => ({
    subject: 'Linear Algebra [BMAT201L]',
    file_url: 'https://example.test/' + semester.split(' ')[0],
    year: '2024-2025',
    exam: 'UNKNOWN',
    semester,
  })
  t.mock.method(globalThis, 'fetch', async (url: string) =>
    url.startsWith('https://shared.test/')
      ? shared(paper('Fall Semester'), paper('Winter Semester'))
      : examCooker()
  )
  for (const [year, term] of [
    ['2024', 'Fall'],
    ['2025', 'Winter'],
  ] as const) {
    const { papers } = await searchPapers('BMAT201L', undefined, year)
    assert.deepEqual(
      papers.map(paper => [paper.metadata, paper.examType]),
      [[term, '']]
    )
  }
})

test('failed sources are named, never mistaken for "no papers", and leak no error text', async t => {
  t.mock.method(Pool.prototype, 'query', async () => {
    throw new Error('private db error')
  })
  t.mock.method(globalThis, 'fetch', async (url: string) =>
    url.startsWith('https://shared.test/') ? Response.json({ papers: [] }) : new Response(null, { status: 503 })
  )
  const result = await searchPapers('BCSE302L')
  assert.deepEqual(result.unavailable, ['Archive', 'Shared', 'ExamCooker'])
  assert.doesNotMatch(JSON.stringify(result), /private db/)
})

test('each collection says when a paper was added, and a missing date is left out', async t => {
  t.mock.method(Pool.prototype, 'query', async () => ({ rows: [{ ...archived, createdAt: new Date('2025-03-04T06:00:00Z') }] }))
  t.mock.method(globalThis, 'fetch', async (url: string) =>
    url.startsWith('https://shared.test/')
      ? shared(
          { _id: '69a1f0800000000000000000', subject: 'DB [BCSE302L]', file_url: 'https://example.test/s', exam: 'FAT' },
          { _id: 'not-an-id', subject: 'DB [BCSE302L]', file_url: 'https://example.test/t', exam: 'FAT' }
        )
      : examCooker({
          course: course('BCSE302L'),
          fileUrl: 'https://example.test/e',
          createdAt: '2026-05-07T23:33:28.523Z',
        })
  )
  const { papers } = await searchPapers('BCSE302L')
  assert.deepEqual(
    papers.map(paper => paper.added),
    ['2025-03-04', '2026-02-28', undefined, '2026-05-08']
  )
})

test('links that are not web addresses are dropped', async t => {
  t.mock.method(Pool.prototype, 'query', async () => ({
    rows: [{ ...archived, url: 'javascript:alert(1)' }],
  }))
  t.mock.method(globalThis, 'fetch', async (url: string) =>
    url.startsWith('https://shared.test/') ? shared() : examCooker()
  )
  assert.deepEqual((await searchPapers('BCSE302L')).papers, [])
})

test('a source that ignores cancellation cannot hold the search open', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  t.mock.method(Pool.prototype, 'query', async () => ({ rows: [archived] }))
  t.mock.method(globalThis, 'fetch', () => new Promise(() => {}))
  const pending = searchPapers('BCSE302L')
  await new Promise(resolve => setImmediate(resolve))
  t.mock.timers.tick(5000)
  const result = await pending
  assert.equal(result.papers.length, 1)
  assert.deepEqual(result.unavailable, ['Shared', 'ExamCooker'])
})

test('a paper from a winter term shows the year it was sat, and never one still to come', async t => {
  t.mock.method(Pool.prototype, 'query', async () => ({ rows: [] }))
  t.mock.method(globalThis, 'fetch', async (url: string) =>
    url.startsWith('https://shared.test/')
      ? shared()
      : examCooker({
          course: course('BITE402L'),
          fileUrl: archived.url,
          title: 'Distributed Computing CAT-1 2025-2026',
          semester: 'WINTER',
          year: 2025,
        })
  )
  assert.equal((await searchPapers('BITE402L')).papers[0]?.year, '2026')
  assert.deepEqual(yearsHeld('2098-2099 winter'), [])
})

test('one unanswered word search keeps what the others found and says so', async t => {
  t.mock.method(Pool.prototype, 'query', async () => ({ rows: [] }))
  t.mock.method(globalThis, 'fetch', async (url: string) =>
    url.startsWith('https://shared.test/')
      ? shared()
      : url.includes('q=BGER101L')
        ? examCooker({ course: course('BGER101L'), fileUrl: archived.url })
        : new Response(null, { status: 503 })
  )
  const { papers, unavailable } = await searchPapers(['BGER101L', 'UGER101L'])
  assert.equal(papers.length, 1)
  assert.deepEqual(unavailable, ['ExamCooker'])
})

test('a code typed beside a course name finds that course', () => {
  for (const query of ['operating systems BCSE303L', 'BCSE303 operating systems', 'bcse303l']) {
    assert.ok(searchCourseCatalog(query).results.some(({ code }) => code === 'BCSE303L'), query)
  }
  assert.equal(searchCourseCatalog('operating systems BCSE303L').total, 1)
  assert.match(searchCourseCatalog('data structres').results[0]!.name, /^data structures/i)
  assert.equal(searchCourseCatalog('zzzznonexistent').total, 0)
})

test('model papers are not counted as past papers of that exam', async t => {
  t.mock.method(Pool.prototype, 'query', async () => ({ rows: [] }))
  const exam = (exam: string) => ({
    subject: 'Complex Variables [BMAT201L]',
    file_url: 'https://example.test/' + encodeURIComponent(exam),
    exam,
  })
  t.mock.method(globalThis, 'fetch', async (url: string) =>
    url.startsWith('https://shared.test/')
      ? shared(exam('FAT'), exam('MODEL FAT'))
      : examCooker(
          { course: course('BMAT201L'), examLabel: 'Model FAT', fileUrl: 'https://example.test/model' },
          { course: course('BMAT201L'), examLabel: 'FAT', fileUrl: 'https://example.test/past' },
          { course: course('BMAT201L'), fileUrl: 'https://example.test/unlabelled' }
        )
  )
  const names = async (exam?: string) =>
    (await searchPapers('BMAT201L', exam)).papers.map(paper => paper.examType)
  assert.deepEqual(await names('fat'), ['FAT', 'FAT'])
  assert.deepEqual(await names(), ['FAT', 'MODEL FAT', 'Model FAT', 'FAT', ''])
})
