import assert from 'node:assert/strict'
import test from 'node:test'
import pg from 'pg'
import { MockLanguageModelV4 } from 'ai/test'
import { inBatches, readThreads, type StudentNote } from '../lib/student-notes/read'
import {
  createNoteTables,
  nearestNotes,
  saveThread,
  threadHash,
  unreadThreads,
} from '../lib/student-notes/store'
import { threadLink, threadText, type Thread } from '../lib/student-notes/thread'

const thread = (id: string, change: Partial<Thread> = {}): Thread => ({
  id,
  forum: 'Vit',
  postedAt: new Date('2025-09-14T10:00:00Z'),
  title: 'Which gym is good?',
  body: 'asking for a friend',
  imageText: '',
  comments: [{ depth: 0, score: 4, body: 'the one by the gate' }],
  ...change,
})

const note: StudentNote = {
  question: 'which gym is good',
  claim: 'The gym by the gate is the better one.',
  campus: 'vellore',
  agree: 1,
  disagree: 0,
}

const answering = (discussions: { number: number; notes: StudentNote[] }[]) =>
  new MockLanguageModelV4({
    doGenerate: async () => ({
      content: [{ type: 'text', text: JSON.stringify({ discussions }) }],
      finishReason: { unified: 'stop', raw: 'stop' },
      usage: {
        inputTokens: { total: 1, noCache: 1, cacheRead: 0, cacheWrite: 0 },
        outputTokens: { total: 1, text: 1, reasoning: 0 },
      },
      warnings: [],
    }),
  })

test('a thread is read without names, contacts or links', () => {
  const text = threadText(
    thread('t3_a', {
      body: 'ask u/some-one or me@mail.com, 25BCE1234, +91 98765 43210, https://x.y/z',
    })
  )
  assert.doesNotMatch(text, /some-one|mail\.com|25BCE1234|98765|x\.y/)
  assert.match(text, /Posted 2025-09: Which gym is good\?/)
  assert.match(text, /Comment, 4 votes: the one by the gate/)
  assert.equal(threadLink('t3_a'), 'https://www.reddit.com/comments/a')
})

test('each note goes to the thread it came from, and quiet threads get none', async () => {
  const threads = [thread('t3_a'), thread('t3_b')]
  const notes = await readThreads(answering([{ number: 2, notes: [note] }]), threads)
  assert.deepEqual(
    [...notes],
    [
      ['t3_a', []],
      ['t3_b', [note]],
    ]
  )
  await assert.rejects(readThreads(answering([{ number: 3, notes: [note] }]), threads))
})

test('batches keep every thread once and give a long one its own', () => {
  const long = thread('t3_long', { body: 'x'.repeat(20_000) })
  const batches = inBatches([thread('t3_a'), thread('t3_b'), long, thread('t3_c')])
  assert.deepEqual(
    batches.map(batch => batch.map(({ id }) => id)),
    [['t3_a', 't3_b'], ['t3_long'], ['t3_c']]
  )
})

test('a thread is read again for a new comment, not for new votes', () => {
  const before = threadHash(thread('t3_a'))
  const comment = { depth: 0, score: 4, body: 'the one by the gate' }
  assert.equal(threadHash(thread('t3_a', { comments: [{ ...comment, score: 90 }] })), before)
  assert.notEqual(threadHash(thread('t3_a', { comments: [comment, comment] })), before)
})

test('saving starts over when another writer got in the way, and gives up on other errors', async () => {
  const failing = (codes: string[]) => {
    const calls: string[] = []
    return {
      calls,
      query: async (sql: string) => {
        calls.push(sql.trim())
        const code = sql === 'COMMIT' && codes.shift()
        if (code) throw Object.assign(new Error('failed'), { code })
        return { rows: [] }
      },
    }
  }
  const busy = failing(['40001', '40001'])
  await saveThread(busy as never, thread('t3_a'), [{ ...note, vector: [1] }])
  assert.equal(busy.calls.filter(call => call === 'BEGIN').length, 3)
  assert.equal(busy.calls.at(-1), 'COMMIT')
  const broken = failing(['23505'])
  await assert.rejects(saveThread(broken as never, thread('t3_a'), []))
  assert.equal(broken.calls.at(-1), 'ROLLBACK')
})

const url = process.env.CAMPUS_TEST_DATABASE_URL

test(
  'saved notes come back nearest first, and a thread read again replaces its own',
  { skip: !url && 'set CAMPUS_TEST_DATABASE_URL to a local throwaway database' },
  async t => {
    assert.ok(url && new URL(url).hostname === '127.0.0.1')
    const client = new pg.Client({ connectionString: url })
    await client.connect()
    t.after(() => client.end())
    await client.query('SET CLUSTER SETTING feature.vector_index.enabled = true')
    await client.query('DROP TABLE IF EXISTS student_notes, student_threads')
    await createNoteTables(client, 2)
    const gym = thread('t3_gym')
    const taxi = thread('t3_taxi')
    await saveThread(client, gym, [{ ...note, claim: 'old', vector: [1, 0] }])
    await saveThread(client, gym, [{ ...note, vector: [1, 0] }])
    await saveThread(client, taxi, [{ ...note, claim: 'A taxi is ₹250.', vector: [0, 1] }])

    const found = await nearestNotes(client, [0.1, 0.9], 5)
    assert.deepEqual(
      found.map(({ claim }) => claim),
      ['A taxi is ₹250.', note.claim]
    )
    assert.deepEqual(found[1], {
      claim: note.claim,
      campus: 'vellore',
      agree: 1,
      disagree: 0,
      month: '2025-09',
      link: 'https://www.reddit.com/comments/gym',
    })
    const changed = thread('t3_gym', { body: 'edited' })
    assert.deepEqual(await unreadThreads(client, [changed, taxi]), [changed])
  }
)
