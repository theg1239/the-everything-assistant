import assert from 'node:assert/strict'
import test from 'node:test'
import { submitFeedback } from '../lib/feedback'

test('feedback and contributions spend one user quota before publishing, and refuse without storage', async t => {
  const original = process.env
  process.env = {
    ...original,
    NODE_ENV: 'development',
    GITHUB_TOKEN: 'fake',
    GITHUB_REPO_OWNER: 'fake',
    GITHUB_REPO_NAME: 'fake',
    FEEDBACK_USER_HASH_SECRET: 'test',
  }
  t.after(() => {
    process.env = original
  })
  const issues: string[] = []
  t.mock.method(globalThis, 'fetch', async (_: unknown, init: RequestInit) => {
    issues.push(String(init.body))
    return Response.json({ html_url: 'https://example.test/issue' }, { status: 201 })
  })
  const user = 'private-user'
  const feedback = { type: 'feedback', title: 'Report', body: 'A problem' } as const
  const contribution = { type: 'contribution', contribution: { body: 'A correction' } } as const
  for (let i = 0; i < 5; i++) {
    assert.ok((await submitFeedback(user, i % 2 ? contribution : feedback)).ok)
  }
  assert.deepEqual(await submitFeedback(user, contribution), { ok: false, code: 'limited' })
  assert.ok((await submitFeedback('another', feedback)).ok)
  process.env = { ...process.env, NODE_ENV: 'test' }
  assert.deepEqual(await submitFeedback('another', feedback), { ok: false, code: 'unavailable' })
  assert.equal(issues.length, 6)
  assert.match(issues[0] ?? '', /u_[0-9a-f]{16}/)
  assert.match(issues[1] ?? '', /knowledge-base-contribution/)
  assert.ok(issues.every(issue => !issue.includes(user)))
})
