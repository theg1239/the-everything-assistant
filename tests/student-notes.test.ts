import assert from 'node:assert/strict'
import test from 'node:test'
import pg from 'pg'
import { MockLanguageModelV4 } from 'ai/test'
import { inBatches, readThreads, type StudentNote } from '../lib/student-notes/read'
import { tipThread } from '../lib/student-notes/learn'
import { nearestNotes, noteLine } from '../lib/student-notes/search'
import {
  createNoteTables,
  savedThreads,
  saveThread,
  threadHash,
  unreadThreads,
} from '../lib/student-notes/store'
import { threadText, withoutPersonal, type Thread } from '../lib/student-notes/thread'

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
  assert.match(text, /Forum Vit, posted 2025-09: Which gym is good\?/)
  assert.match(text, /Comment, 4 votes: the one by the gate/)
  assert.equal(
    withoutPersonal('text 098-765 43210 no, (987) 654-3210, @some.one, wa.me/12, me at a@b.co'),
    'text 098-765 43210 no, [number], [person], [link] me at [email]'
  )
  assert.equal(
    withoutPersonal('fees 2024-25 and 2025-26 were 1,98,000'),
    'fees 2024-25 and 2025-26 were 1,98,000'
  )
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

test('a student’s answer becomes a thread that never points back to them', () => {
  const tip = { id: 'tip-of-asha', claim: 'A taxi is ₹250.', createdAt: new Date('2026-12-31') }
  const changed = tipThread({ ...tip, correction: 'now ₹400, call 98765 43210' })
  assert.match(changed.id, /^tip_[0-9a-f]{24}$/)
  assert.match(threadText(changed), /posted 2026-12: Is this still true\? A taxi is ₹250\./)
  assert.match(threadText(changed), /now ₹400, call \[number\]/)
  assert.match(threadText(tipThread({ ...tip, correction: null })), /Yes, this is still true\./)
})

test('batches keep every thread once and give a long one its own', () => {
  const long = thread('t3_long', { body: 'x'.repeat(20_000) })
  const batches = inBatches([thread('t3_a'), thread('t3_b'), long, thread('t3_c')])
  assert.deepEqual(
    batches.map(batch => batch.map(({ id }) => id)),
    [['t3_a', 't3_b'], ['t3_long'], ['t3_c']]
  )
})

test('a thread is read again for a new comment or model, not for new votes', () => {
  const comment = { depth: 0, score: 4, body: 'the one by the gate' }
  const before = threadHash(thread('t3_a'), 'one')
  const read = (comments: Thread['comments'], models = 'one') =>
    threadHash(thread('t3_a', { comments }), models)
  assert.equal(read([{ ...comment, score: 90 }]), before)
  assert.notEqual(read([comment, comment]), before)
  assert.notEqual(read([comment], 'two'), before)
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
  await saveThread(busy as never, thread('t3_a'), [{ ...note, vector: [1] }], 'one')
  assert.equal(busy.calls.filter(call => call === 'BEGIN').length, 3)
  assert.equal(busy.calls.at(-1), 'COMMIT')
  const broken = failing(['23505'])
  await assert.rejects(saveThread(broken as never, thread('t3_a'), [], 'one'))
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
    await saveThread(client, gym, [{ ...note, claim: 'old', vector: [1, 0] }], 'one')
    await saveThread(client, gym, [{ ...note, vector: [1, 0] }], 'one')
    await saveThread(client, taxi, [{ ...note, claim: 'A taxi is ₹250.', vector: [0, 1] }], 'one')

    const found = await nearestNotes(client, [0.1, 0.9], 5)
    assert.deepEqual(
      found.map(({ claim }) => claim),
      ['A taxi is ₹250.', note.claim]
    )
    assert.equal(noteLine(found[1]!), `2025-09, campus vellore, 1 agree, 0 disagree: ${note.claim}`)
    const changed = thread('t3_gym', { body: 'edited' })
    assert.deepEqual(await unreadThreads(client, [changed, taxi], 'one'), [changed])
  }
)

test(
  'saved threads keep replies under their comment and never repeat the post',
  { skip: !url && 'set CAMPUS_TEST_DATABASE_URL to a local throwaway database' },
  async t => {
    assert.ok(url && new URL(url).hostname === '127.0.0.1')
    const client = new pg.Client({ connectionString: url })
    await client.connect()
    t.after(() => client.end())
    await client.query('DROP TABLE IF EXISTS reddit_posts, reddit_comments')
    await client.query(
      `CREATE TABLE reddit_posts (reddit_id text, subreddit text, title text, content text,
         extracted_text text, created_utc timestamp)`
    )
    await client.query(
      `CREATE TABLE reddit_comments (id int, post_reddit_id text, depth int, score int, content text,
         created_utc timestamp)`
    )
    await client.query(
      `INSERT INTO reddit_posts VALUES ('t3_a', 'Vit', 'gym?', 'which one', 'which one', '2025-09-01 02:00'),
         ('bad id', 'Vit', 'x', 'x', 'x', '2025-09-02')`
    )
    await client.query(
      `INSERT INTO reddit_comments VALUES (1, 't3_a', 0, 1, 'the gate one', '2025-09-01'),
         (2, 't3_a', 1, 9, 'no, too crowded', '2025-09-01'), (3, 't3_a', 0, 50, 'the new one', '2025-09-01')`
    )
    const [saved, ...others] = await savedThreads(client)
    assert.equal(others.length, 0)
    assert.equal(
      threadText(saved!),
      [
        'Forum Vit, posted 2025-09: gym?',
        'which one',
        'Comment, 1 votes: the gate one',
        '  Reply, 9 votes: no, too crowded',
        'Comment, 50 votes: the new one',
      ].join('\n')
    )
  }
)
