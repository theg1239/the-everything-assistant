import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import test from 'node:test'
import { setTimeout as delay } from 'node:timers/promises'
import { lifetime, RequestLifetime } from '../worker/lifetime'
import type { SyncEvent } from '../lib/campus/types'

const url = process.env.CAMPUS_TEST_DATABASE_URL

test(
  'streaming into disposable CockroachDB keeps good parts through failures and fences concurrent logins',
  {
    skip: !url && 'set CAMPUS_TEST_DATABASE_URL to a local throwaway database',
  },
  async t => {
    assert.ok(url && new URL(url).hostname === '127.0.0.1')
    process.env.DATABASE_URL = url
    process.env.VTOP_CREDENTIALS_KEY = Buffer.alloc(32, 7).toString('base64')
    const { prisma } = await import('../lib/prisma')
    const { syncCampus } = await import('../lib/campus/sync')
    const { queryCampus } = await import('../lib/campus/query')
    const { readCampus } = await import('../lib/campus/store')
    const { campusStream } = await import('../lib/campus/stream')
    const { saveVTOPCredentials } = await import('../lib/vtop-credential-store')
    const { id: userId } = await prisma.user.create({ data: {} })
    const link = () => saveVTOPCredentials(userId, { username: '21BCE0001', password: 'test' })
    await link()
    let mode = 'ok'
    let score = '42'
    const calls: string[][] = []
    const proxy = createServer(async (req, res) => {
      assert.equal(req.url, '/sync?stream=1')
      let body = ''
      for await (const chunk of req) body += chunk
      const { commands } = JSON.parse(body)
      calls.push(commands)
      const line = (item: unknown) => res.write(JSON.stringify(item) + '\n')
      if (mode === 'down') {
        res.writeHead(503)
        return void res.end(JSON.stringify({ errorKind: 'vtop_unavailable' }))
      }
      res.writeHead(200, { 'Content-Type': 'application/x-ndjson' })
      await delay(65)
      if (mode === 'bad') {
        line({
          type: 'entry',
          success: false,
          command: commands[0],
          errorKind: 'invalid_credentials',
        })
        return void res.end()
      }
      for (const command of commands) {
        if (command === 'attendance' && mode === 'drop') return void res.destroy()
        const table =
          command === 'marks'
            ? {
                headers: ['COURSE', 'TITLE', 'MAX', 'SCORED'],
                rows: [['CSE1001', 'CAT1', '50', score]],
              }
            : {
                headers: ['SUBJECT', 'FACULTY', 'CLASSES'],
                rows: [['CSE1001 - Operating Systems', 'Lee', '30/40']],
              }
        const success = mode !== 'fail' || command !== 'attendance'
        const result = {
          success,
          command,
          structured_data: { tables: mode === 'empty' ? [] : [table] },
        }
        line({ type: 'entry', command, success, result })
        await delay(85)
      }
      line({ type: 'done', success: true })
      res.end()
    })
    await new Promise<void>(resolve => proxy.listen(0, '127.0.0.1', resolve))
    const address = proxy.address()
    assert.ok(address && typeof address === 'object')
    process.env.VTOP_PROXY_URL = 'http://127.0.0.1:' + address.port
    t.after(async () => {
      proxy.close()
      await prisma.user.delete({ where: { id: userId } })
      await prisma.$disconnect()
    })
    const parts = ['marks', 'attendance'] as const
    const manual = () => syncCampus(userId, { parts, force: true })
    const results = await Promise.all([manual(), manual()])
    assert.deepEqual(results.sort(), ['busy', 'ok'])
    assert.equal(calls.length, 1)
    const baseline = await readCampus(userId)
    assert.deepEqual(baseline.changes, [])
    const chat = await queryCampus(userId, 'marks')
    assert.equal(chat.success, true)
    assert.match(JSON.stringify(chat.structured_data), /42/)
    assert.equal(baseline.courses[0]?.marks[0]?.scored, 42)
    assert.equal(await syncCampus(userId, { parts }), 'ok')
    assert.equal(calls.length, 1)
    await prisma.vTOPSnapshot.updateMany({
      where: { userId },
      data: { fetchedAt: new Date(Date.now() - 40 * 60000) },
    })
    assert.equal(await syncCampus(userId, { parts }), 'ok')
    assert.deepEqual(calls[1], ['attendance'])
    score = '44'
    mode = 'fail'
    const lines: SyncEvent[] = (await campusStream(userId, { parts, force: true }).text())
      .trim()
      .split('\n')
      .map(s => JSON.parse(s))
    assert.deepEqual(
      lines.map(e => e.type),
      ['part', 'part', 'done']
    )
    const partial = await readCampus(userId)
    assert.equal(partial.courses[0]?.attendance?.attended, 30)
    assert.ok(partial.sync.parts.attendance.error)
    assert.equal(partial.changes.length, 1)
    assert.match(partial.changes[0]!.text, /42\/50 to 44\/50/)
    mode = 'empty'
    assert.equal(await manual(), 'unavailable')
    assert.equal(
      (await readCampus(userId)).sync.parts.marks.syncedAt,
      partial.sync.parts.marks.syncedAt
    )
    score = '45'
    mode = 'drop'
    assert.equal(await manual(), 'unavailable')
    const dropped = await readCampus(userId)
    assert.equal(dropped.courses[0]?.marks[0]?.scored, 45)
    assert.ok(dropped.sync.parts.attendance.error)
    assert.equal(dropped.changes.length, 2)
    mode = 'down'
    assert.equal(await manual(), 'unavailable')
    assert.equal((await readCampus(userId)).sync.state, 'idle')
    mode = 'bad'
    assert.equal(await manual(), 'link')
    const count = calls.length
    assert.equal(await manual(), 'link')
    assert.equal(await syncCampus(userId), 'link')
    assert.equal(calls.length, count)
    assert.equal((await readCampus(userId)).sync.state, 'paused')
    await link()
    mode = 'ok'
    await prisma.campusSync.update({ where: { userId }, data: { claimedAt: new Date(0) } })
    const scope = new RequestLifetime()
    const reader = lifetime
      .run(scope, () => campusStream(userId, { parts, force: true }))
      .body!.getReader()
    const first = await reader.read()
    assert.equal(JSON.parse(new TextDecoder().decode(first.value)).part, 'marks')
    assert.equal((await readCampus(userId)).sync.state, 'syncing')
    await reader.cancel()
    await scope.finish()
    const final = await readCampus(userId)
    assert.equal(final.sync.state, 'idle')
    assert.equal(final.sync.parts.attendance.error, null)
    assert.equal(final.changes.length, 2)
    assert.equal(calls.length, count + 1)
    score = '46'
    assert.equal((await queryCampus(userId, 'marks', true)).success, true)
    assert.equal((await readCampus(userId)).courses[0]?.marks[0]?.scored, 46)
    assert.deepEqual(calls.at(-1), ['marks'])
  }
)
