import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { extractTool, searchTool } from '@parallel-web/ai-sdk-tools'
import { getToolExecutor } from '../app/api/chat/lib/tool-helpers'
import { getArtifactConfig } from '../components/artifacts/results'
import { finders } from '../components/hub/finder'
import { createVITTools } from '../lib/tools'

const lookup = (name: string) => getToolExecutor(createVITTools('', { webEnabled: true }), name)!
const card = async (name: string, args: object) => getArtifactConfig(await lookup(name)(args), name)

async function placement(args: object) {
  const result = await card('getPlacementInfo', args)
  assert.equal(result.type, 'placements')
  return result.data
}

test('company searches include other offers held by the same students', async () => {
  const worldline = await placement({ companyFilter: 'Worldline', year: '2024' })
  assert.equal(worldline.rows.find(row => row.title === 'total offers')?.value, '20')
  assert.equal(worldline.rows.find(row => row.title === 'average ctc')?.value, '7.88 LPA')
  const honeywell = await placement({ companyFilter: 'Honeywell' })
  assert.equal(honeywell.rows.find(row => row.title === 'distinct students')?.value, '79')
})

test('TCS campus counts keep the offers with no campus, and together match the offer count', async () => {
  const companyFilter = 'TCS'
  const all = await placement({ companyFilter })
  const counts = await Promise.all(
    ['Vellore', 'Chennai', 'Amaravati', 'Bhopal'].map(async campus => {
      const { rows } = await placement({ companyFilter, campus })
      return Number(rows.find(row => row.title === 'total offers')?.value)
    })
  )
  const unknown = Number(all.rows.find(row => row.title === 'unknown campus')?.value)
  assert.deepEqual(counts, [1387, 1460, 975, 798])
  assert.equal(unknown, 452)
  assert.equal(
    Number(all.rows.find(row => row.title === 'total offers')?.value),
    counts.reduce((sum, count) => sum + count - unknown, unknown)
  )
  assert.equal(all.rows.find(row => row.title === 'distinct students')?.value, '3263')
})

test('a branch gets its own numbers, and long lists of companies do not add an offer list', async () => {
  const all = await placement({ year: '2025' })
  const core = await placement({ year: '2025', branch: 'BCE' })
  const total = (data: typeof all) =>
    Number(data.rows.find(row => row.title === 'total offers')?.value)
  assert.ok(total(core) > 0 && total(core) < total(all))
  assert.match(core.rows[0]!.title, /^BCE/)
  assert.equal(core.tables?.length, 1)
  assert.match((await placement({ year: '2025', branch: 'QQQ' })).rows[0]!.title, /no QQQ/)
})

test('employer names use consistent spaces for grouping and matching', async () => {
  for (const companyFilter of ['Bajaj', 'bajaj finserv health']) {
    const { tables } = await placement({ companyFilter })
    assert.deepEqual(
      tables?.[0]?.rows.filter(row => row[0]?.includes('Finserv')).map(row => row.slice(0, 2)),
      [['Bajaj Finserv Health', '9']]
    )
  }
})

test('missing periods and companies do not show unrelated or zero salaries', async () => {
  const missing = await placement({ companyFilter: 'Worldline', year: '2026' })
  assert.match(missing.rows[0]!.title, /no .*2026/)
  assert.doesNotMatch(JSON.stringify(missing), /LPA/)
  const empty = await placement({ companyFilter: 'ZZZZ902Q' })
  assert.deepEqual(empty.rows, [{ title: 'no offers found' }])
})

test('a slot matches its class and tutorial together and shows the room', async t => {
  t.mock.method(globalThis, 'fetch', async (url: unknown) => {
    const name = String(url instanceof Request ? url.url : url)
      .split('/')
      .at(-1)!
    return new Response(await readFile('public/ffcs/' + name, 'utf8'))
  })
  for (const [school, courseQuery, slot, room] of [
    ['scope', 'BCSE202L', 'b1', 'SJT311'],
    ['scope', 'BCSE205L', 'E1', 'SJT311'],
  ] as const) {
    const result = await card('getCourseInfo', { school, courseQuery, slot })
    assert.equal(result.type, 'records')
    assert.ok(result.data.rows.some(row => row.detail?.includes(room)))
    const sections = result.data.rows.filter(row => row.value)
    assert.ok(sections.every(row => row.value!.split('+').includes(slot.toUpperCase())))
    assert.match(result.data.rows[0]!.group!, /, joined /)
  }
})

test('the finder asks for a course before submitting an exam or year', () => {
  const query = finders['past papers'].args
  for (const term of ['cat 1', '2023', 'FAT 2023-2024']) assert.equal(query(term), null)
  assert.deepEqual(query('BCSE202L CAT-1 2023'), {
    course: 'BCSE202L',
    examType: 'cat1',
    year: '2023',
  })
})

test('paper filters include older papers and distinguish files before pagination', async t => {
  delete process.env.PAPERS_DATABASE_URL
  delete process.env.EXAMCOOKER_API_KEY
  process.env.SHARED_PAPERS_URL = 'https://shared.test/api/papers'
  const papers = Array.from({ length: 23 }, (_, i) => ({
    subject: 'Data Structures and Algorithms [BCSE202L]',
    file_url: 'https://example.test/' + i + '.pdf',
    exam: i < 20 ? 'FAT' : 'CAT-1',
    year: i < 20 ? '2024-2025' : '2023-2024',
    semester: i === 20 ? 'Fall Semester' : 'Winter Semester',
    slot: 'B2',
  }))
  t.mock.method(globalThis, 'fetch', async () => Response.json({ data: { papers } }))
  const result = await card('findPastPapers', { course: 'BCSE202L' })
  assert.equal(result.type, 'papers')
  const older = result.data.items.filter(p => p.exam === 'CAT-1' && p.year === '2023-2024')
  assert.equal(older.length, 3)
  assert.deepEqual(
    older.map(p => p.archive.toLowerCase()),
    ['fall', 'winter · file 1', 'winter · file 2']
  )
  const count = async (filters: object) => {
    const found = await card('findPastPapers', { course: 'BCSE202L', ...filters })
    return found.type === 'papers' ? found.data.items.length : 0
  }
  assert.equal(await count({ year: '2024' }), 2)
  assert.equal(await count({ year: '2023', lastYear: '2024' }), 3)
  assert.equal(await count({ year: '2025', term: 'winter' }), 20)
  assert.equal(await count({ year: '2025', term: 'fall' }), 0)
  const missed = await lookup('findPastPapers')({ course: 'BCSE202L', year: '2019' })
  assert.partialDeepStrictEqual(missed, {
    papers: [],
    instead: ['2025 FAT: 20', '2024 CAT-1: 2', '2023 CAT-1: 1'],
  })
})

test('model papers appear only when they are asked for', async t => {
  delete process.env.PAPERS_DATABASE_URL
  delete process.env.EXAMCOOKER_API_KEY
  process.env.SHARED_PAPERS_URL = 'https://shared.test/api/papers'
  const papers = ['CAT-1', 'Model CAT-1', 'Model FAT'].map((exam, i) => ({
    subject: 'Data Structures and Algorithms [BCSE202L]',
    file_url: `https://example.test/${i}.pdf`,
    exam,
    year: '2024',
  }))
  t.mock.method(globalThis, 'fetch', async () => Response.json({ data: { papers } }))
  const exams = async (filters: object) => {
    const found = await card('findPastPapers', { course: 'BCSE202L', ...filters })
    return found.type === 'papers' ? found.data.items.map(p => p.exam) : []
  }
  assert.deepEqual(await exams({}), ['CAT-1'])
  assert.deepEqual(await exams({ model: true, examType: 'fat' }), ['MODEL FAT'])
})

test('one dish lookup searches beyond a week and stops at the last published day', async t => {
  const menu = [
    { date: '2026-12-20', menu: [{ type: 2, menu: 'Rice' }] },
    { date: '2026-12-31', menu: [{ type: 4, menu: 'Paneer masala, Rice' }] },
  ]
  const fetch = t.mock.method(globalThis, 'fetch', async () =>
    Response.json({ mess: 2, hostel: 1, menu })
  )
  const args = { hostelType: 'mens', messType: 'veg', date: '2026-12-20' }
  const match = await card('getMessMenu', { ...args, dish: 'paneer' })
  assert.match(JSON.stringify(match), /thursday 31 december/)
  assert.match(JSON.stringify(match), /Paneer masala/i)
  const missing = await card('getMessMenu', { ...args, dish: 'pizza' })
  assert.equal(missing.type, 'records')
  assert.equal(missing.data.rows.length, 1)
  assert.match(missing.data.rows[0]!.title, /31 dec$/)
  const day = await card('getMessMenu', args)
  assert.equal(day.type, 'records')
  assert.deepEqual(day.data.rows[0], {
    title: 'sunday 20 december',
    detail: 'men’s hostel · veg mess',
  })
  const week = await card('getMessMenu', { ...args, week: true })
  assert.equal(week.type, 'records')
  assert.deepEqual(
    week.data.rows.map(row => row.title),
    ['sunday 20 december', 'lunch']
  )
  assert.equal(fetch.mock.callCount(), 1)
})

test('at the end of a month a dish is looked for in the whole menu that is out', async t => {
  const menu = [
    { date: '2026-11-03', menu: [{ type: 2, menu: 'Paneer Tikka' }] },
    { date: '2026-11-30', menu: [{ type: 2, menu: 'Rice' }] },
  ]
  t.mock.method(globalThis, 'fetch', async () => Response.json({ mess: 1, hostel: 2, menu }))
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-11-30T06:00:00Z') })
  const found = await card('getMessMenu', {
    hostelType: 'ladies',
    messType: 'special',
    date: '2026-11-30',
    dish: 'paneer',
  })
  assert.match(JSON.stringify(found), /3 november/i)
  assert.match(JSON.stringify(found), /ladies’ hostel · special mess/)
})

test(
  'a stalled PDF cannot hold back a completed page after twenty seconds',
  { timeout: 2000 },
  async t => {
    t.mock.timers.enable({ apis: ['setTimeout'] })
    const url = 'https://example.test/done'
    const slow = 'https://example.test/slow.pdf'
    let signal: AbortSignal | undefined
    t.mock.method(
      extractTool,
      'execute',
      async ({ urls }: { urls: string[] }, options: { abortSignal: AbortSignal }) => {
        if (urls.includes(slow)) {
          signal = options.abortSignal
          return new Promise(() => {})
        }
        return { results: [{ url, excerpts: ['chapter one'] }] }
      }
    )
    const pending = lookup('webExtract')({ urls: [slow, url] })
    await new Promise(resolve => setImmediate(resolve))
    t.mock.timers.tick(20_000)
    const output = await pending
    assert.ok(signal?.aborted)
    assert.match(JSON.stringify(output), /chapter one/)
    assert.match(JSON.stringify(output), /1 page/)
  }
)

test(
  'web reads stop when chat stops, even if the provider ignores cancellation',
  { timeout: 2000 },
  async t => {
    for (const [name, tool, input] of [
      ['webSearch', searchTool, { search_queries: ['courses'] }],
      ['webExtract', extractTool, { urls: ['https://example.test/paper'] }],
    ] as const) {
      const controller = new AbortController()
      let signal: AbortSignal | undefined
      t.mock.method(tool, 'execute', (_: unknown, options: { abortSignal: AbortSignal }) => {
        signal = options.abortSignal
        return new Promise(() => {})
      })
      const pending = lookup(name)(input, 'id', controller.signal)
      await new Promise(resolve => setImmediate(resolve))
      controller.abort()
      await assert.rejects(pending, { name: 'AbortError' })
      assert.ok(signal?.aborted)
    }
  }
)

test(
  'web search and student lookups time out even if a source never responds',
  { timeout: 2000 },
  async t => {
    t.mock.timers.enable({ apis: ['setTimeout'] })
    const stalled = () => new Promise(() => {})
    t.mock.method(searchTool, 'execute', stalled)
    t.mock.method(globalThis, 'fetch', stalled)
    const pending = Promise.all([
      lookup('webSearch')({ search_queries: ['course'] }),
      lookup('getSyllabus')({ query: 'german' }),
    ])
    await new Promise(resolve => setImmediate(resolve))
    t.mock.timers.tick(20_000)
    for (const output of await pending) assert.match(JSON.stringify(output), /timed out/)
  }
)
