import assert from 'node:assert/strict'
import test from 'node:test'
import { createMemoryAccessStore } from '../lib/access-state'
import { pageCall, scriptedModel } from '../evals/dream-model'
import type { Steps } from '../lib/dream/night'
import type { Batch } from '../lib/dream/schedule'
import type { EmailBinding } from '../lib/email/send'

const url = process.env.DREAM_TEST_DATABASE_URL

test(
  'a night survives every step boundary, including a lost provider response',
  {
    skip: !url && 'set DREAM_TEST_DATABASE_URL to a disposable local CockroachDB',
  },
  async t => {
    assert.ok(url && new URL(url).hostname === '127.0.0.1')
    Object.assign(process.env, {
      DATABASE_URL: url,
      DREAM_DAILY_LIMIT: '100',
      EMAIL_DAILY_LIMIT: '20',
      NEXTAUTH_SECRET: 'test-only',
    })
    const { prisma } = await import('../lib/prisma')
    const { runNight } = await import('../lib/dream/night')
    const { startDue, instanceId } = await import('../lib/dream/schedule')
    const { readCampus } = await import('../lib/campus/store')
    const { indiaDay, atTime } = await import('../lib/dream/context')
    const { undoMemory } = await import('../lib/dream/pages')
    const { memoryService } = await import('../lib/memory/memory-service')
    const { POST, GET } = await import('../app/api/hub/mail/route')
    const { getPreferences } = await import('../lib/preferences')
    const { defaultSettings, writeSection } = await import('../lib/settings')
    const day = indiaDay(new Date())
    const time = '07:30'
    const when = atTime(day, time)
    const prefix = crypto.randomUUID()
    t.after(async () => {
      await prisma.user.deleteMany({ where: { id: { startsWith: prefix } } })
      await prisma.$disconnect()
    })
    for (const scenario of [
      'replay',
      'ambiguous',
      'limited',
      'paused',
      'off',
      'stale',
      'pause before mail',
      'unlinked',
      'cap',
      'failed',
      'saved',
      'silent',
    ]) {
      const userId = prefix + scenario
      const memoryOn = scenario !== 'off'
      const night = { userId, day, time }
      const id = instanceId(night)
      const old = new Date(+when - 15 * 86400000)
      const start = new Date(+when - 70 * 60000)
      const yesterday = new Date(+when - 86400000).toISOString()
      let now = start
      await prisma.user.create({
        data: {
          id: userId,
          email: crypto.randomUUID() + '@example.org',
          preferences: { dailyBriefing: { overnight: true, emailEnabled: true, emailTime: time } },
          memorySettings: { create: { isEnabled: memoryOn } },
          campusSync: { create: { pausedAt: scenario === 'paused' ? now : null } },
          ...(scenario !== 'unlinked' && {
            vtopCredential: {
              create: {
                username: 'test',
                ciphertext: 'fake',
                iv: 'fake',
                keyVersion: 1,
                updatedAt: scenario === 'stale' ? old : start,
              },
            },
          }),
        },
      })
      const previous = await prisma.memory.create({
        data: { userId, content: 'prefers long drills' },
      })
      const chat = await prisma.chat.create({
        data: {
          userId,
          title: 'test',
          path: '/',
          messages: { create: { role: 'user', content: 'prefer short quizzes now' } },
        },
      })
      const model = scriptedModel(
        [
          ...(memoryOn
            ? ([
                ['remember', { content: 'prefers short quizzes' }],
                ['retire_memory', { id: previous.id }],
              ] as [string, object][])
            : []),
          pageCall('go to {room}'),
          [
            'write_email',
            {
              email:
                scenario === 'silent'
                  ? null
                  : { subject: 'go to {room}', body: 'meet in **{room}**' },
            },
          ],
        ],
        { approvedRetirements: [previous.id] }
      )
      const { limits } = defaultSettings()
      await writeSection('limits', { ...limits, overnight: scenario === 'cap' ? 1 : 100 }, 'test')
      const scheduled = new Map<string, unknown>()
      const wf = {
        async createBatch(batch: Batch) {
          for (const item of batch.instances) scheduled.set(item.id, item.params)
        },
      }
      await startDue(now, wf)
      await startDue(now, wf)
      const gated = ['paused', 'stale', 'unlinked', 'cap'].includes(scenario)
      assert.equal(scheduled.has(id), !gated, scenario)
      const sent: Parameters<EmailBinding['send']>[0][] = []
      const store = createMemoryAccessStore()
      let syncs = 0
      const services = {
        model,
        now: () => now,
        sync: async () => {
          syncs++
          return ['failed', 'saved'].includes(scenario) ? ('unavailable' as const) : ('ok' as const)
        },
        lectures: async () => {
          throw new Error('no uploads')
        },
        read: async () => {
          const state = await readCampus(userId)
          if (scenario === 'saved')
            state.sync.parts.timetable = { syncedAt: yesterday, stale: true, error: null }
          return { ...state, lectures: [], messages: [], daysOff: [] }
        },
        facts: () => [{ name: 'room', about: 'room', value: now < when ? 'SJT 101' : 'SJT 401' }],
        access: () => store,
        mail: {
          async send(message: Parameters<EmailBinding['send']>[0]) {
            sent.push(message)
            if (scenario === 'ambiguous') throw new Error('accepted, response lost')
            if (scenario === 'limited')
              throw Object.assign(new Error('full'), { code: 'E_DAILY_LIMIT_EXCEEDED' })
            return { messageId: 'test' }
          },
        },
      }
      const checkpoints = new Map<string, boolean>()
      let crashing = scenario === 'replay'
      const crash = new Error('power loss')
      const steps: Steps = {
        async do<T extends boolean>(name: string, _options: unknown, run: () => Promise<T>) {
          if (checkpoints.has(name)) return checkpoints.get(name) as T
          const value = await run()
          assert.equal(typeof value, 'boolean')
          checkpoints.set(name, value)
          if (crashing) throw crash
          return value
        },
        async sleepUntil(name, instant) {
          now = instant
          if (scenario === 'pause before mail')
            await prisma.campusSync.update({ where: { userId }, data: { pausedAt: now } })
          if (!checkpoints.has(name)) {
            checkpoints.set(name, true)
            if (crashing) throw crash
          }
        },
      }
      for (;;) {
        try {
          await runNight(night, steps, services)
          break
        } catch (error) {
          if (error !== crash) throw error
        }
      }
      if (scenario === 'replay' || scenario === 'ambiguous') {
        crashing = false
        assert.equal(checkpoints.size, 6)
        checkpoints.delete('deliver')
        await runNight(night, steps, services)
        checkpoints.clear()
        await runNight(night, steps, services)
      }
      assert.equal(syncs, gated ? 0 : ['failed', 'saved'].includes(scenario) ? 2 : 1, scenario)
      const pages = await prisma.hubPage.count({ where: { userId } })
      assert.equal(pages, gated || scenario === 'failed' ? 0 : 1, scenario)
      assert.equal(
        sent.length,
        ['replay', 'ambiguous', 'limited', 'off', 'saved'].includes(scenario) ? 1 : 0,
        scenario
      )
      const outcome = { replay: 'sent', ambiguous: 'uncertain', limited: 'unsent' }[scenario]
      if (outcome)
        assert.equal((await prisma.dream.findUnique({ where: { id, userId } }))?.status, outcome)
      if (!pages) assert.equal(model.doStreamCalls.length, 0)
      if (sent.length) assert.equal(sent[0]?.subject, 'go to SJT 401')
      if (scenario === 'saved')
        assert.ok(JSON.stringify(model.doStreamCalls[0]?.prompt).includes('outOfDate'))
      if (!memoryOn) {
        const prompt = JSON.stringify(model.doStreamCalls[0]?.prompt)
        assert.ok(!prompt.includes(chat.id) && !prompt.includes(previous.content))
        assert.equal(await prisma.memory.count({ where: { userId, dreamId: id } }), 0)
      }
      if (scenario === 'replay') {
        const live = await memoryService.getMemoriesForPrompt(userId, 5)
        assert.deepEqual(
          live.map(m => m.content),
          ['prefers short quizzes']
        )
        assert.ok(await undoMemory(userId, live[0]!.id))
        assert.ok(await undoMemory(userId, previous.id))
        assert.deepEqual(
          (await memoryService.getUserMemories(userId)).map(m => m.id),
          [previous.id]
        )
        const stop = sent[0]!.headers!['List-Unsubscribe']!.slice(1, -1)
        GET(new Request(stop))
        assert.equal((await getPreferences(userId))?.dailyBriefing?.emailEnabled, true)
        const body = new URLSearchParams({ 'List-Unsubscribe': 'One-Click' })
        assert.equal((await POST(new Request(stop, { method: 'POST', body }))).status, 200)
        assert.equal((await getPreferences(userId))?.dailyBriefing?.emailEnabled, false)
        assert.equal(checkpoints.size, 1)
      }
      console.log('verified', scenario)
    }
  }
)
