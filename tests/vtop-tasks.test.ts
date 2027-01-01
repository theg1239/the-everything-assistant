import test from 'node:test'
import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { createElement } from 'react'
import { renderToReadableStream } from 'react-dom/server'
import { ToolCallDisplay } from '../components/tool-call-display'
import type { ToolCall } from '../lib/chat-message'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { chooseRows } from '../lib/vtop-resolve'
import { changedFields, formError, formFields } from '../lib/vtop-forms'
import { continueInput, requestInput, type TaskCard } from '../lib/vtop-contract'

const url = process.env.VTOP_TEST_DATABASE_URL
if (url) process.env.DATABASE_URL = url

const choose = async ({ rows, several, wanted }: Parameters<typeof chooseRows>[0]) => {
  const { understood, course } = wanted as { understood?: Record<string, unknown>; course?: string }
  if (!understood) return { sure: false, rows: rows.filter(row => course?.includes(row.label)) }
  if (rows.length === 1) return { sure: true, rows }
  if (understood.semester === 'previous') return { sure: true, rows: rows.slice(-2, -1) }
  const named = rows.filter(row => JSON.stringify(row).includes(String(understood.course)))
  return { sure: named.length === 1 || (!!several && named.length > 0), rows: named }
}

const fieldsOf = (card: TaskCard) => Object.fromEntries(card.fields!.map(f => [f.name, f.value]))

test('the model sees a long choice as ids and labels, never the whole list', async () => {
  const { modelView } = await import('../lib/vtop-tool')
  const rows = Array.from({ length: 70 }, (_, i) => ({ id: String(i + 1), label: 'lecture ' + i }))
  const view = modelView({
    command: 'course-page',
    taskId: 'abcdefghijklmnop',
    revision: 1,
    status: 'select',
    message: 'choose files',
    options: rows,
  })
  assert.equal(view.count, 70)
  assert.equal(view.matches?.length, 60)
  assert.deepEqual(view.matches?.[0], { id: '1', label: 'lecture 0' })
  assert.doesNotMatch(JSON.stringify(view), /lecture 69|continuation/)
})

test('model inputs cannot authorize a write. impossible dates and incomplete drafts fail review', () => {
  assert.deepEqual(
    continueInput.parse({ taskId: 'abcdefghijklmnop', action: 'submit', confirm: true }),
    { taskId: 'abcdefghijklmnop' }
  )
  assert.deepEqual(requestInput.parse({ kind: 'leave', apply: true }), { kind: 'leave' })
  const fields = formFields(
    { kind: 'leave', place: 'home', reason: 'visit' },
    { success: true, tables: [{ headers: [], rows: [['leaveCode', 'HT', 'HOME TOWN']] }] }
  )
  assert.ok(formError(fields))
  assert.equal(fields[0]?.value, 'HT')
  assert.equal(requestInput.safeParse({ kind: 'leave', fromDate: '2027-02-30' }).success, false)
  const open = {
    success: true,
    step: { options: [{ id: '3', label: 'Gym', description: 'Open' }] },
  } as Parameters<typeof formFields>[1]
  assert.equal(formFields({ kind: 'facility', type: 'gym' }, open)[0]?.value, '3')
  assert.equal(formFields({ kind: 'facility', place: 'Swimming Pool' }, open)[0]?.value, '')
  assert.equal(formFields({ kind: 'facility', type: 'Swimming Pool' }, open)[0]?.value, '')
})

test('a change asked for in chat touches only that field and needs a real option', () => {
  const fields = formFields(
    { kind: 'leave', place: 'home', reason: 'visit', type: 'ht', toTime: '19:00' },
    {
      success: true,
      tables: [
        {
          headers: [],
          rows: [
            ['leaveCode', 'HT', 'HOME TOWN'],
            ['leaveCode', 'EL', 'EMERGENCY'],
          ],
        },
      ],
    }
  )
  const before = Object.fromEntries(fields.map(f => [f.name, f.value]))
  assert.equal(before.leaveCode, 'HT')
  assert.deepEqual(changedFields(fields, { toTime: '17:00' }), { ...before, toTime: '17:00' })
  assert.equal(changedFields(fields, { type: 'emergency' }).leaveCode, 'EL')
  assert.equal(changedFields(fields, { type: 'holiday' }).leaveCode, '')
})

async function display(toolName: string, result: Record<string, unknown>) {
  const card = {
    taskId: 'abcdefghijklmnop',
    revision: 1,
    status: 'completed',
    message: 'records ready',
    ...result,
  }
  const element = createElement(ToolCallDisplay, {
    toolCalls: [{ toolName, toolCallId: 'lookup', result: card }],
  })
  const stream = await renderToReadableStream(element)
  await stream.allReady
  return new Response(stream).text()
}

test('a lookup completed after linking shows the records in the original turn', async () => {
  for (const [command, data] of [
    ['attendance', 'machines · can miss 1 lab'],
    ['marks', 'math · CAT1 42/50'],
    ['grades', 'math · A'],
  ] as const) {
    const markup = await display('queryVTOP', { command, data, revision: 3 })
    for (const cell of data.split(' · ')) assert.ok(markup.includes(cell))
    assert.doesNotMatch(markup, /link account/)
  }
  const long = Array.from({ length: 14 }, (_, i) => `course ${i + 1}.`).join('\n')
  const markup = await display('queryVTOP', { command: 'attendance', data: long, revision: 3 })
  assert.match(markup, /course 10\./)
  assert.doesNotMatch(markup, /course 11\./)
  assert.match(markup, /show (<!-- -->)?4(<!-- -->)? more/)
})

test('unavailable forms show cancel and only temporary failures offer retry', async () => {
  for (const command of ['leave', 'nightslip']) {
    const error = {
      status: 'error',
      command,
      errorKind: 'unsupported_command',
      message: 'open vtop to complete it.',
    }
    const markup = await display('requestVTOP', error)
    assert.match(markup, /aria-label="cancel"/)
    assert.doesNotMatch(markup, /try again/)
    assert.match(await display('requestVTOP', { ...error, errorKind: 'timeout' }), /try again/)
  }
})

test(
  'offline portal, claims and readback',
  { skip: !url && 'requires disposable local VTOP_TEST_DATABASE_URL' },
  async t => {
    assert.match(url!, /^postgresql:\/\/root@127\.0\.0\.1:\d+\//)
    process.env.VTOP_CREDENTIALS_KEY = randomBytes(32).toString('base64')
    process.env.NEXTAUTH_URL = 'http://localhost:41837'
    const { prisma } = await import('../lib/prisma')
    const { saveVTOPCredentials } = await import('../lib/vtop-credential-store')
    const { startTask, changeTask, getTask, withCurrentCards } = await import('../lib/vtop-task')
    const { startProxy } = require('../services/proxy-service/test/helpers')
    const settings = {
      BINARY_PATH: require.resolve('../services/proxy-service/test/fixtures/session'),
      FAKE_RECEIPT: 'timeout',
      CLI_TIMEOUT: '850',
      FAKE_MANY: '1',
    }
    let proxy = await startProxy(settings)
    t.after(() => proxy.close())
    process.env.VTOP_PROXY_URL = proxy.base
    process.env.VTOP_PROXY_API_KEY = 'test-proxy-key'
    const { id: userId } = await prisma.user.create({ data: {} })
    t.after(async () => {
      await prisma.user.delete({ where: { id: userId } })
      await prisma.$disconnect()
    })
    const ctx = { userId, choose }
    const link = async (password: string) =>
      saveVTOPCredentials(userId, { username: '21BCE0321', password })
    const missing = await startTask(ctx, { kind: 'materials', course: 'CSE2001' })
    assert.equal(missing.status, 'link')
    await link('wrong')
    const bad = await changeTask(ctx, missing.taskId, missing.revision, { action: 'resume' })
    assert.equal(bad?.errorKind, 'invalid_credentials')
    const paused = await startTask(ctx, { kind: 'materials' })
    assert.equal(paused.status, 'link')
    assert.equal(proxy.spawns(), 1)
    await link('locked')
    assert.equal((await startTask(ctx, { kind: 'materials' })).errorKind, 'account_locked')
    const lockedCount = proxy.spawns()
    assert.equal((await startTask(ctx, { kind: 'materials' })).errorKind, 'account_locked')
    assert.equal(proxy.spawns(), lockedCount)
    await link('down')
    assert.equal((await startTask(ctx, { kind: 'materials' })).errorKind, 'vtop_unavailable')
    await link('samplepass')
    assert.equal(
      (await startTask(ctx, { kind: 'materials', course: 'MAT1011' })).errorKind,
      'not_found'
    )
    const pick = await changeTask(ctx, missing.taskId, bad!.revision, { action: 'resume' })
    assert.equal(pick?.options?.length, 60)
    assert.equal(await getTask('another-user', missing.taskId), null)
    await proxy.close()
    proxy = await startProxy(settings)
    process.env.VTOP_PROXY_URL = proxy.base
    const fetch = globalThis.fetch
    const visits: { command: string; flags: Record<string, unknown> }[] = []
    t.mock.method(globalThis, 'fetch', (url: string, init?: RequestInit) => {
      if (String(url).includes('/vtop?stream=1')) {
        const { command, flags } = JSON.parse(String(init?.body))
        visits.push({ command, flags })
      }
      return fetch(url, init)
    })
    const saved: string[] = []
    const files = await changeTask(
      {
        ...ctx,
        saveFiles: async (user, files, progress, signal) => {
          const { keepFiles } = await import('../lib/vtop-files')
          return keepFiles(user, files, progress, signal, async upload => {
            saved.push(upload.key)
          })
        },
      },
      pick!.taskId,
      pick!.revision,
      { action: 'select', ids: ['1', '3'] }
    )
    assert.equal(files?.files?.length, 2, JSON.stringify(files))
    assert.equal(saved.length, 2)
    assert.equal(visits.length, 1)
    assert.equal(visits[0]?.flags.materials, '1,3')
    assert.equal(proxy.spawns(), 1)
    const failed = await changeTask(
      {
        ...ctx,
        saveFiles: async () => {
          throw Error('storage unavailable')
        },
      },
      files!.taskId,
      files!.revision,
      { action: 'resume' }
    )
    assert.match(failed!.message, /file couldn’t be saved/)
    assert.deepEqual(visits.slice(1), [visits[0]])
    const keep = { ...ctx, saveFiles: async () => files!.files! }
    const picked = await changeTask(keep, failed!.taskId, failed!.revision, {
      action: 'select',
      field: 'materials',
      ids: ['2'],
    })
    assert.equal(picked?.status, 'completed')
    assert.equal(visits.length, 3)
    assert.equal(visits[2]?.flags.materials, '2')
    assert.deepEqual(picked?.choices?.at(-1)?.picked, ['2'])
    const asking = await changeTask(keep, picked!.taskId, picked!.revision, {
      action: 'change',
      field: 'materials',
    })
    assert.equal(asking?.status, 'select')
    const back = await changeTask(keep, asking!.taskId, asking!.revision, { action: 'cancel' })
    assert.deepEqual({ ...back, revision: 0 }, { ...picked, revision: 0 })
    await prisma.vTOPSnapshot.create({
      data: {
        userId,
        command: 'attendance',
        fetchedAt: new Date(),
        data: {
          structured_data: {
            tables: [
              {
                headers: ['Subject', 'Type', 'Classes Attended'],
                rows: [['Database Systems', 'Theory', '8/9']],
              },
            ],
          },
        },
      },
    })
    const quiet = proxy.spawns()
    const other = await startTask(ctx, { kind: 'materials', course: 'BEEE312L ac machines' })
    assert.equal(other.errorKind, 'not_enrolled')
    assert.equal(proxy.spawns(), quiet)
    await prisma.vTOPSnapshot.deleteMany({ where: { userId } })
    const grades = await startTask(ctx, { command: 'grades' })
    assert.equal(grades.status, 'completed')
    const count = visits.length
    assert.equal((await startTask(ctx, { command: 'grades' })).data, grades.data)
    assert.equal(visits.length, count)
    await startTask(ctx, { command: 'grades', fresh: true })
    assert.equal(visits.length, count + 1)
    await startTask(ctx, { command: 'grades', semester: 'previous' })
    assert.equal(visits.length, count + 3)
    await startTask(ctx, { command: 'grades', semester: 'Winter Semester 2024-25' })
    assert.equal(visits.length, count + 3)
    const start = await startTask(ctx, {
      kind: 'leave',
      place: 'home',
      reason: 'visit',
      type: 'home town',
    })
    assert.equal(start.status, 'form')
    assert.equal(
      (await changeTask(ctx, start.taskId, start.revision, { action: 'submit' }))?.status,
      'form'
    )
    const fields = {
      fromDate: '2030-09-01',
      toDate: '2030-09-02',
      fromTime: '08:00',
      toTime: '18:00',
      leaveCode: 'HT',
      visitingPlace: 'home',
      reason: 'visit',
    }
    const review = await changeTask(ctx, start.taskId, start.revision, { action: 'review', fields })
    assert.equal(review?.status, 'review', JSON.stringify(review))
    await prisma.vtopTask.update({
      where: { id: start.taskId },
      data: { updatedAt: new Date(Date.now() - 11 * 60000) },
    })
    const edit = await changeTask(ctx, start.taskId, review!.revision, { action: 'submit' })
    assert.equal(edit?.status, 'form')
    assert.equal(
      (await changeTask(ctx, start.taskId, review!.revision, { action: 'submit' }))?.status,
      'form'
    )
    const final = await changeTask(ctx, start.taskId, edit!.revision, {
      action: 'review',
      fields: { ...fields, reason: 'family visit' },
    })
    const { vtopTools, modelView } = await import('../lib/vtop-tool')
    const { continueVTOP } = vtopTools(userId)
    let revised
    for await (const card of continueVTOP.execute!(
      { taskId: start.taskId, changes: { toTime: '17:00' } },
      { toolCallId: 'change', messages: [], context: {} }
    ) as AsyncIterable<TaskCard>)
      revised = card
    assert.equal(revised?.status, 'review', JSON.stringify(revised))
    assert.equal(modelView(revised!).fields?.['return time'], '17:00')
    const cleared = await changeTask(ctx, start.taskId, revised!.revision, {
      action: 'update',
      fields: { ...fieldsOf(revised!), leaveCode: '' },
    })
    assert.equal(cleared?.status, 'form', JSON.stringify(cleared))
    assert.equal(fieldsOf(cleared!).leaveCode, '')
    revised = await changeTask(ctx, start.taskId, cleared!.revision, {
      action: 'review',
      fields: fieldsOf(revised!),
    })
    const confirm = () => changeTask(ctx, start.taskId, revised!.revision, { action: 'submit' })
    await Promise.all([confirm(), confirm()])
    const card = (await getTask(userId, start.taskId))?.state.card
    assert.equal(card?.status, 'submitted', JSON.stringify(card))
    assert.match(card!.data!, /family visit/)
    await confirm()
    assert.equal(readFileSync(join(proxy.tmp, 'leave-receipt.count'), 'utf8'), '1')
    for (const kind of ['nightslip', 'facility'] as const) {
      const task = await startTask(ctx, {
        kind,
        type: 'gym (men)',
        place: 'SJT',
        reason: 'late lab',
        fromDate: '2030-09-01',
        fromTime: '18:00',
        toDate: '2030-09-01',
        toTime: '20:00',
      })
      assert.equal(task.status, 'form', JSON.stringify(task))
      const fields = Object.fromEntries(task.fields!.map(f => [f.name, f.value]))
      const reads: number = visits.length
      let review = await changeTask(ctx, task.taskId, task.revision, { action: 'review', fields })
      assert.equal(review?.status, 'review', JSON.stringify(review))
      if (kind === 'facility') {
        const edit = await changeTask(ctx, task.taskId, review!.revision, { action: 'edit' })
        review = await changeTask(ctx, task.taskId, edit!.revision, { action: 'review', fields })
        assert.equal(review?.status, 'review')
        assert.equal(visits.length, reads)
      }
      const submitted = await changeTask(ctx, task.taskId, review!.revision, { action: 'submit' })
      assert.equal(submitted?.status, 'submitted', JSON.stringify(submitted))
    }
    await prisma.vTOPSnapshot.create({
      data: {
        userId,
        command: 'timetable',
        data: {
          structured_data: {
            classes: [
              {
                day: 'Mon',
                time: '08:00 - 08:50',
                course: 'CSE1001 - Programming',
                faculty: 'Anuj Kumar',
              },
              {
                day: 'Tue',
                time: '09:00 - 09:50',
                course: 'CSE2001 - Data Structures',
                faculty: 'Meera Iyer',
              },
            ],
          },
        },
      },
    })
    const { refreshLectures } = await import('../lib/campus/lectures')
    const { readCampus } = await import('../lib/campus/store')
    const before = proxy.spawns()
    assert.equal(await refreshLectures(userId), 'ok')
    const { lectures } = await readCampus(userId)
    assert.deepEqual([...new Set(lectures.map(l => l.course))].sort(), ['CSE1001', 'CSE2001'])
    assert.equal(proxy.spawns() - before, 1)
    const expired = await startTask(ctx, { kind: 'materials' })
    await prisma.vtopTask.update({
      where: { id: expired.taskId },
      data: { expiresAt: new Date(0) },
    })
    assert.equal(
      await changeTask(ctx, expired.taskId, expired.revision, { action: 'resume' }),
      null
    )
    const draft = await startTask(ctx, { kind: 'leave' })
    assert.equal(
      (await changeTask(ctx, draft.taskId, draft.revision, { action: 'cancel' }))?.status,
      'cancelled'
    )
    assert.equal(
      (await changeTask(ctx, draft.taskId, draft.revision, { action: 'resume' }))?.status,
      'cancelled'
    )
    const opened = async (reader: string) => {
      const calls = [draft, expired, { status: 'form' }].map(result => ({ result }))
      const [message] = await withCurrentCards(reader, [{ toolInvocations: calls }])
      return message!.toolInvocations!.map(call => call.result as Partial<TaskCard>)
    }
    const [stopped, gone, unrelated] = await opened(userId)
    assert.ok(stopped!.revision! > draft.revision)
    assert.equal(stopped!.status, 'cancelled')
    assert.match(gone!.message!, /expired/)
    assert.deepEqual(unrelated, { status: 'form' })
    assert.match((await opened('another-user'))[0]!.message!, /expired/)
  }
)

test('an empty card gives way to a second try, and a lookup with nothing to show has no card', async () => {
  const call = (id: string, toolName: string, result: object): ToolCall => ({
    toolCallId: id,
    toolName,
    state: 'result',
    result,
  })
  const offers = (id: string, total: number) =>
    call(id, 'getPlacementInfo', { success: true, statistics: { 'Total Offers': total } })
  const render = async (toolCalls: ToolCall[]) => {
    const stream = await renderToReadableStream(createElement(ToolCallDisplay, { toolCalls }))
    await stream.allReady
    return new Response(stream).text()
  }
  const [once, twice] = await Promise.all([
    render([offers('b', 12)]),
    render([offers('a', 0), offers('b', 12)]),
  ])
  assert.equal(twice, once)
  const looked = [
    call('c', 'webSearch', { results: [] }),
    call('d', 'readDocuments', { papers: [] }),
    call('e', 'queryVTOP', { command: 'marks', taskId: 'x', revision: 1, status: 'completed' }),
  ]
  assert.equal(await render(looked), '')
})

test('missing a lab counts both its hours, and a finished semester has no what if', async () => {
  const course = (counts: object) => ({
    command: 'attendance',
    revision: 3,
    data: 'machines lab · 8/8 hours',
    attendance: [{ title: 'machines lab', code: 'BMEE207P', rate: 100, counts }],
  })
  const now = await display('queryVTOP', course({ attended: 8, total: 8, hours: 2 }))
  assert.match(now.replaceAll('<!-- -->', ''), /miss one.*?80%.*?miss two.*?67%/s)
  const over = await display('queryVTOP', course({ attended: 8, total: 8, hours: 2, over: true }))
  assert.match(over, /100/)
  assert.doesNotMatch(over, /miss one/)
})
