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
  assert.ok(form.tables[0].rows.some(row => row[1] === 'HT'))
  assert.deepEqual(p.readLog().map(r => r.argv), [['proxy', '--session']])
  for (const [password, kind] of [['wrong','invalid_credentials'],['locked','account_locked'],['down','vtop_unavailable']]) {
    assert.equal((await start({ password })).errorKind, kind)
  }
  assert.equal(p.spawns(), 4)
  process.kill(p.readLog()[0].pid, 'SIGKILL')
  assert.equal((await start({ command: 'marks', fresh: true })).success, true)
  assert.equal(p.spawns(), 5)
})

it('syncs in one login and sends each part as soon as it is read', async t => {
  const p = await startProxy({ BINARY_PATH: binary, FAKE_SLOW_MS: '250' })
  t.after(() => p.close())
  const commands = ['attendance', 'marks', 'profile']
  const res = await fetch(`${p.base}/sync?stream=1`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer test-proxy-key' },
    body: JSON.stringify({ ...creds('21BCE0777', 'slow'), commands }),
  })
  const seen = []
  let text = ''
  for await (const chunk of res.body.pipeThrough(new TextDecoderStream())) {
    text += chunk
    const lines = text.split('\n')
    text = lines.pop()
    for (const line of lines) seen.push({ at: Date.now(), ...JSON.parse(line) })
  }
  assert.deepEqual(seen.map(line => line.command || line.type), [...commands, 'done'])
  assert.ok(seen.every(line => line.success))
  assert.ok(seen[1].at - seen[0].at > 150)
  assert.ok(seen[2].at - seen[1].at > 150)
  assert.deepEqual(p.readLog().map(r => r.argv), [['proxy', '--session']])
  const { visits } = p.proxy.service.stats()
  assert.deepEqual(visits.map(v => [v.command, v.finished, v.steps.length]), [...commands].reverse().map(c => [c, true, 1]))
  assert.doesNotMatch(JSON.stringify(visits), /21BCE|slow/)

  const again = await p.post('/sync', { ...creds('21BCE0777', 'slow'), commands: ['cgpa'] })
  assert.equal(again.json.success, true)
  assert.equal(p.spawns(), 1)
  const [session] = p.proxy.service.runner.sessions.values()
  process.kill(session.child.pid, 'SIGSTOP')
  const revived = p.post('/sync', { ...creds('21BCE0777', 'slow'), commands: ['exams'] })
  await new Promise(resolve => setTimeout(resolve, 50))
  process.kill(session.child.pid, 'SIGKILL')
  assert.equal((await revived).json.success, true)
  assert.equal(p.spawns(), 2)

  const refused = await p.post('/sync', { ...creds('21BCE0778', 'wrong'), commands })
  assert.equal(refused.status, 401)
  assert.deepEqual(refused.json.results.map(r => r.errorKind), commands.map(() => 'invalid_credentials'))
  assert.equal(p.spawns(), 3)
})

it('submits on a fresh login when the last one has rested', async t => {
  const p = await startProxy({ BINARY_PATH: binary })
  t.after(() => p.close())
  const read = () => p.post('/vtop', { command: 'marks', ...creds(), fresh: true })
  await read()
  const [session] = p.proxy.service.runner.sessions.values()
  session.used -= 61_000
  await read()
  assert.equal(p.spawns(), 1)
  session.used -= 61_000
  await p.post('/vtop', {
    command: 'leave', ...creds(), confirm: true,
    flags: { apply: true, leaveCode: 'HT', visitingPlace: 'home', reason: 'visit', fromDate: '2027-02-01', fromTime: '10:00', toDate: '2027-02-02', toTime: '10:00' },
  })
  assert.equal(p.spawns(), 2)
})
