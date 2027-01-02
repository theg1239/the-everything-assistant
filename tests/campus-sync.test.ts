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
    let pause = 65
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
      await delay(pause)
      if (['bad', 'account_locked', 'captcha_failed'].includes(mode)) {
        line({
          type: 'entry',
          success: false,
          command: commands[0],
          errorKind: mode === 'bad' ? 'invalid_credentials' : mode,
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
    const ask = () => syncCampus(userId, { parts, force: true })
    const wait = async (minutes: number) => {
      await prisma.$executeRaw`UPDATE vtop_snapshots SET "fetchedAt"="fetchedAt" - ${minutes + ' minutes'}::interval WHERE "userId"=${userId}`
      await prisma.$executeRaw`UPDATE campus_syncs SET "updatedAt"="updatedAt" - ${minutes + ' minutes'}::interval WHERE "userId"=${userId}`
    }
    const manual = async () => {
      await wait(11)
      return ask()
    }
    const results = await Promise.all([ask(), ask()])
    assert.deepEqual(results.sort(), ['busy', 'ok'])
    assert.equal(calls.length, 1)
    const baseline = await readCampus(userId)
    assert.deepEqual(baseline.changes, [])
    const chat = await queryCampus(userId, 'marks')
    assert.equal(chat.success, true)
    assert.match(JSON.stringify(chat.structured_data), /42/)
    const { runAgentTool } = await import('../lib/agent-tools')
    assert.match(await runAgentTool(userId, 'read_my_records', {}), /CAT1 42\/50/)
    assert.match(await runAgentTool(userId, 'check_vtop', { command: 'marks' }), /42/)
    const { id: stranger } = await prisma.user.create({ data: {} })
    const nothing = await runAgentTool(stranger, 'read_my_records', {})
    await prisma.user.delete({ where: { id: stranger } })
    assert.match(nothing, /not linked/)
    assert.equal(baseline.courses[0]?.marks[0]?.scored, 42)
    assert.equal(await syncCampus(userId, { parts }), 'ok')
    assert.equal(calls.length, 1)
    assert.equal(await ask(), 'ok')
    assert.equal(calls.length, 1, 'refreshing twice reads once')
    await wait(13 * 60)
    assert.equal(await syncCampus(userId, { parts }), 'ok')
    assert.deepEqual(calls[1], ['attendance'])
    score = '44'
    mode = 'fail'
    await wait(11)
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
    assert.equal(partial.sync.parts.attendance.stale, false, 'a failure is not retried at once')
    assert.equal(partial.changes.length, 1)
    assert.match(partial.changes[0]!.text, /42\/50 to 44\/50/)
    mode = 'empty'
    await wait(11)
    const { syncedAt } = (await readCampus(userId)).sync.parts.marks
    assert.equal(await ask(), 'unavailable')
    assert.equal((await readCampus(userId)).sync.parts.marks.syncedAt, syncedAt)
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
    await wait(11)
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
    await wait(11)
    const question = new RequestLifetime()
    const answer = await lifetime.run(question, () => queryCampus(userId, 'marks', { fresh: true }))
    assert.equal(answer.success, true)
    const answered = await readCampus(userId)
    assert.equal(answered.courses[0]?.marks[0]?.scored, 46)
    assert.equal(answered.sync.state, 'syncing', 'the answer does not wait for the rest')
    assert.equal(calls.at(-1)![0], 'marks')
    assert.ok(calls.at(-1)!.includes('timetable'), 'the same visit reads what is due')
    assert.ok(!calls.at(-1)!.includes('attendance'), 'and nothing that is fresh')
    const visits = calls.length
    assert.equal((await queryCampus(userId, 'attendance')).success, true)
    await question.finish()
    assert.equal(calls.length, visits)
    assert.equal((await readCampus(userId)).sync.state, 'idle')

    score = '47'
    pause = 400
    await wait(25 * 60)
    const waiting = new RequestLifetime()
    const older = await lifetime.run(waiting, () => queryCampus(userId, 'marks', { patience: 60 }))
    assert.equal(older.success, true)
    assert.match(older.message!, /still being read.*read on \d{4}-\d\d-\d\d, \d+:\d\d [ap]m/)
    assert.match(JSON.stringify(older.structured_data), /46/, 'a slow visit gives the older copy')
    await waiting.finish()
    assert.equal((await readCampus(userId)).courses[0]?.marks[0]?.scored, 47, 'and still saves')
    assert.equal(calls.length, visits + 1)
    await wait(25 * 60)
    const fresh = new RequestLifetime()
    const now = await lifetime.run(fresh, () => queryCampus(userId, 'marks', { fresh: true }))
    assert.equal(now.message, 'records ready', 'asking for a fresh read waits for it')
    await fresh.finish()
    await wait(25 * 60)
    const notes: string[] = []
    const stuck = new RequestLifetime()
    const kept = await lifetime.run(stuck, () =>
      queryCampus(userId, 'marks', { fresh: true, patience: 60, progress: s => notes.push(s) })
    )
    assert.match(kept.message!, /^not refreshed: VTOP is slow.*still being read/)
    assert.deepEqual(notes, ['still waiting for vtop'])
    await stuck.finish()
    pause = 65

    mode = 'fail'
    await wait(25 * 60)
    const closed = calls.length
    for (const _ of ['asked', 'asked again at once']) {
      const turn = new RequestLifetime()
      const last = await lifetime.run(turn, () =>
        queryCampus(userId, 'attendance', { fresh: true })
      )
      assert.equal(last.success, true, 'one page that does not open still shows the older copy')
      assert.match(last.message!, /did not give this record.*other records may still work/)
      assert.match(last.message!, /this copy was read on \d{4}-/)
      await turn.finish()
    }
    assert.equal(calls.length, closed + 1, 'a page that just failed is left alone')
    mode = 'ok'
    await wait(11)
    assert.equal(await syncCampus(userId, { parts: ['attendance', 'marks'], force: true }), 'ok')
    assert.deepEqual(calls.at(-1), ['marks', 'attendance'], 'what failed last time is read last')

    const { startTask } = await import('../lib/vtop-task')
    for (const failure of ['captcha_failed', 'account_locked']) {
      await link()
      await wait(11)
      mode = failure
      const start: number = calls.length
      for (const command of ['attendance', 'marks'] as const) {
        const card = await startTask({ userId }, { command, fresh: true })
        assert.equal(card.errorKind, failure)
        assert.match(card.message, failure === 'account_locked' ? /unlock/ : /sign-in check failed/)
      }
      assert.equal(calls.length, start + 1)
    }
  }
)

test(
  'nightly listings use the right section, keep missing pages quiet, and download only requested documents',
  {
    skip: !url && 'set CAMPUS_TEST_DATABASE_URL to a local throwaway database',
  },
  async t => {
    assert.ok(url && new URL(url).hostname === '127.0.0.1')
    process.env.DATABASE_URL = url
    process.env.VTOP_CREDENTIALS_KEY = Buffer.alloc(32, 7).toString('base64')
    const { prisma } = await import('../lib/prisma')
    const { syncCampus } = await import('../lib/campus/sync')
    const { refreshLectures } = await import('../lib/campus/lectures')
    const { readCampusDocument } = await import('../lib/campus/documents')
    const { readCampus } = await import('../lib/campus/store')
    const { listVTOPSnapshots } = await import('../lib/vtop-snapshots')
    const { saveVTOPCredentials } = await import('../lib/vtop-credential-store')
    const { id: userId } = await prisma.user.create({ data: {} })
    await saveVTOPCredentials(userId, { username: '21BCE0001', password: 'test' })
    const page = { userId, key: 'today', title: 'today', writtenBy: 'dream' }
    await prisma.hubPage.create({ data: { ...page, body: 'old', createdAt: new Date(0) } })
    await prisma.hubPage.create({ data: { ...page, body: 'new' } })
    const { id: dreamId } = await prisma.dream.create({ data: { userId, day: '2026-12-28' } })
    await prisma.memory.createMany({
      data: [
        { userId, dreamId, content: 'new memory' },
        { userId, retiredBy: dreamId, retiredAt: new Date(), content: 'retired' },
        { userId, dreamId, retiredBy: 'someone else', retiredAt: new Date(), content: 'unrelated' },
      ],
    })
    const initial = await readCampus(userId)
    assert.deepEqual(initial.learned.map(m => m.text).sort(), ['new memory', 'retired'])
    const { createMemoryTool } = await import('../lib/memory/memory-tools')
    const { getToolExecutor } = await import('../app/api/chat/lib/tool-helpers')
    const { id: noteId } = await prisma.memory.create({ data: { userId, content: 'likes tennis' } })
    const { id: other } = await prisma.user.create({ data: {} })
    const forget = (who: string, memoryIds: string[]) =>
      getToolExecutor(createMemoryTool(who), 'forgetMemories')!({ memoryIds }) as Promise<{
        success: boolean
      }>
    assert.equal((await forget(other, [noteId])).success, false)
    assert.equal(await prisma.memory.count({ where: { id: noteId } }), 1)
    assert.deepEqual(await forget(userId, [noteId]), { success: true, forgotten: 1 })
    assert.equal(await prisma.memory.count({ where: { userId, content: 'likes tennis' } }), 0)
    assert.equal((await forget(userId, [noteId])).success, false)
    assert.deepEqual(
      initial.pages.map(p => p.body),
      ['new']
    )
    assert.deepEqual(initial.pages[0]?.marks, { inputs: {}, ticks: {}, answers: {} })
    await prisma.memorySettings.create({ data: { userId, isEnabled: false } })
    const { PDFDocument } = await import('pdf-lib')
    const pdf = await PDFDocument.create()
    pdf.addPage().drawText('Course outline')
    const syllabus = await pdf.save()
    const { zipSync, strToU8 } = await import('fflate')
    const slides = zipSync({ 'ppt/slides/slide1.xml': strToU8('<a:t>Lecture notes</a:t>') })
    const files: Record<string, Uint8Array> = {
      'lecture.pptx': slides,
      'outline.pdf': syllabus,
      'assignment.txt': strToU8('Question paper'),
    }
    const downloads: string[] = []
    const calls: string[] = []
    const tables: Record<string, string[][]> = {
      timetable: [
        ['DAY', 'TIME', 'COURSE', 'SLOT'],
        ['Mon', '08:00 - 08:50', 'CSE1001', 'A1'],
        ['Tue', '09:00 - 09:50', 'MAT1002', 'B1'],
      ],
      attendance: [
        ['SUBJECT', 'FACULTY', 'CLASSES'],
        ['CSE1001 - Systems', 'Lee', '7/10'],
      ],
      da: [
        ['COURSE', 'TITLE', 'DUE'],
        ['CSE1001', 'DA1', '2030-01-02'],
      ],
      holiday: [
        ['DATE', 'OCCASION'],
        ['2030-01-01', 'New Year'],
      ],
      msg: [
        ['COURSE', 'MESSAGE', 'DATE'],
        ['CSE1001', 'Read chapter two', '2026-12-28 09:00'],
      ],
    }
    const proxy = createServer(async (req, res) => {
      if (req.url?.startsWith('/files/')) {
        const name = req.url.split('/').pop()!
        downloads.push(name)
        res.end(files[name])
        return
      }
      let body = ''
      for await (const chunk of req) body += chunk
      const { commands, command, flags, listing } = JSON.parse(body)
      if (req.url === '/sync?stream=1') {
        assert.deepEqual(commands, Object.keys(tables))
        for (const command of commands) {
          const [headers, ...rows] = tables[command]!
          res.write(
            JSON.stringify({
              type: 'entry',
              command,
              success: true,
              result: { success: true, command, structured_data: { tables: [{ headers, rows }] } },
            }) + '\n'
          )
        }
        res.end('{"type":"done","success":true}\n')
        return
      }
      assert.equal(req.url, '/vtop')
      calls.push(command)
      const send = (reply: object) => res.end(JSON.stringify({ command, success: true, ...reply }))
      const completed = (name: string) =>
        send({
          status: 'completed',
          files: [{ id: 'item', name, size: files[name]!.length, url: '/files/item/' + name }],
        })
      const select = (id: string, options: object[], data?: object) =>
        send({
          status: 'needs_selection',
          step: { id, kind: 'select', label: id, options },
          structured_data: data,
        })
      if (!flags.course) {
        assert.equal(listing, true)
        select('course', [
          { id: '1', label: 'CSE1001 - Systems' },
          { id: '2', label: 'MAT1002' },
        ])
      } else if (command === 'syllabus') {
        assert.equal(listing, false)
        assert.equal(flags.course, '1')
        completed('outline.pdf')
      } else if (command === 'da') {
        if (!flags.assignment) select('assignment', [{ id: '1', label: 'DA1' }])
        else {
          assert.equal(listing, false)
          completed('assignment.txt')
        }
      } else if (flags.course === '2') {
        send({ success: false, status: 'error', errorKind: 'not_found' })
      } else if (!flags.faculty) {
        assert.equal(listing, true)
        select(
          'faculty',
          ['B1', 'A1'].map((slot, i) => ({
            id: String(i + 1),
            label: 'Lee',
            values: { SLOT: slot },
          }))
        )
      } else if (!flags.materials) {
        assert.equal(flags.faculty, '2')
        assert.equal(listing, true)
        select('materials', [{ id: '1', label: 'Loops' }], {
          tables: [
            {
              headers: ['DATE', 'MODULE', 'TOPIC', 'REF COUNT'],
              rows: [['2026-12-28', '2', 'Loops', '1']],
            },
          ],
        })
      } else {
        assert.equal(listing, false)
        assert.equal(flags.materials, '1')
        completed('lecture.pptx')
      }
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
    assert.equal(
      await syncCampus(userId, {
        parts: ['timetable', 'attendance', 'da', 'calendar', 'messages', 'lectures'],
      }),
      'ok'
    )
    assert.equal(calls.length, 0)
    assert.equal(await refreshLectures(userId), 'ok')
    assert.equal(await refreshLectures(userId), 'ok')
    assert.equal(calls.length, 4)
    assert.deepEqual(downloads, [])
    const state = await readCampus(userId)
    assert.deepEqual(state.learned, [])
    assert.equal(state.lectures[0]?.topic, 'Loops')
    assert.equal(state.sync.parts.lectures.error, null)
    assert.equal(state.daysOff[0]?.name, 'New Year')
    assert.equal(state.messages[0]?.at, '2026-12-28T03:30:00.000Z')
    const course = 'CSE1001'
    const request = { kind: 'lecture', course, id: 'Loops' } as const
    assert.equal(await readCampusDocument(userId, request), 'Lecture notes')
    assert.equal(await readCampusDocument(userId, request), 'Lecture notes')
    assert.equal(calls.length, 8)
    assert.equal(
      await readCampusDocument(userId, { kind: 'syllabus', course, id: course }),
      'Course outline'
    )
    assert.equal(calls.length, 10)
    assert.equal(
      await readCampusDocument(userId, { kind: 'assignment', course, id: state.deadlines[0]!.id }),
      'Question paper'
    )
    assert.equal(calls.length, 13)
    assert.deepEqual(downloads, ['lecture.pptx', 'outline.pdf', 'assignment.txt'])
    assert.equal((await listVTOPSnapshots(userId)).length, 6)
  }
)
