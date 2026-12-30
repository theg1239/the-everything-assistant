'use strict'
const { it } = require('node:test')
const assert = require('node:assert/strict')
const { startProxy, creds } = require('./helpers')
const sessionId = 'abcdefghijklmnop'
const binary = require.resolve('./fixtures/session')

it('reuses a private login across listings, a download and form discovery', async t => {
  const p = await startProxy({ BINARY_PATH: binary, FAKE_MANY: '1' })
  t.after(() => p.close())
  const start = extra => p.post('/vtop', { command: 'course-page', ...creds(), sessionId, ...extra }).then(r => r.json)
  const first = await start({ listing: true, flags: { course: 2 } })
  assert.equal(first.step.id, 'faculty')
  const next = await p.post('/vtop/continue', { ...creds(), continuation: first.continuation, choice: '1' })
  assert.equal(next.json.step.options.length, 60)
  const done = await start({ flags: { course: 2, faculty: 1, materials: '1,3' } })
  assert.equal(done.files.length, 2)
  const form = await start({ command: 'leave', form: true })
  assert.equal(form.files.length, 0)
  assert.ok(form.tables[0].rows.some(row => row[1] === 'HT1'))
  assert.deepEqual(p.readLog().map(r => r.argv), [['proxy', '--session']])
  for (const [password, kind] of [['wrong','invalid_credentials'],['locked','account_locked'],['down','vtop_unavailable']]) {
    assert.equal((await start({ password })).errorKind, kind)
  }
  assert.equal(p.spawns(), 4)
  process.kill(p.readLog()[0].pid, 'SIGKILL')
  assert.equal((await start({ command: 'marks', fresh: true })).success, true)
  assert.equal(p.spawns(), 5)
})
