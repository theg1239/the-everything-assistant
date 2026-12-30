/** Loopback only. The optional --real MODEL runs intent extraction on synthetic text. */
import { execFileSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { existsSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import assert from 'node:assert/strict'
import { asSchema, generateText, tool, type ToolSet } from 'ai'
import { MockLanguageModelV4 } from 'ai/test'
import { openai } from '@ai-sdk/openai'
import { get_encoding } from 'tiktoken'
import { intent, type Intent } from '../lib/vtop-contract'
import { modelView, vtopTools } from '../lib/vtop-tool'
import type { VtopProxyResult } from '../lib/vtop-schema'
import type { VtopChoice } from '../lib/vtop-proxy'
import { keepFiles } from '../lib/vtop-files'

const fields = {
  visitingPlace: 'home',
  reason: 'visit',
  leaveCode: 'HT',
  fromDate: '2030-09-01',
  fromTime: '08:00',
  toDate: '2030-09-02',
  toTime: '18:00',
}
type Trial = {
  task: string
  prompt: string
  command: string
  input: Intent
  picks: string[]
  expected: RegExp
}
const trials: Trial[] = [
  {
    task: 'materials',
    prompt: 'get module 3 slides from Anuj Kumar for CSE1001',
    command: 'course-page',
    input: { kind: 'materials', course: 'CSE1001', faculty: 'Anuj Kumar', module: 3 },
    picks: ['1', '1', '5'],
    expected: /Functions/i,
  },
  {
    task: 'assignment',
    prompt: 'get DA1 for Problem Solving and Programming',
    command: 'da',
    input: { kind: 'assignment', course: 'Problem Solving and Programming', topic: 'DA1' },
    picks: ['1', '1'],
    expected: /DA1/i,
  },
  {
    task: 'leave',
    prompt: 'apply for home town leave to go home, reason visit',
    command: 'leave',
    input: { kind: 'leave', type: 'home town', place: 'home', reason: 'visit' },
    picks: [],
    expected: /PENDING/i,
  },
  {
    task: 'marks',
    prompt: 'marks for previous semester',
    command: 'marks',
    input: { command: 'marks', semester: 'previous' },
    picks: ['1'],
    expected: /Winter Semester/i,
  },
]

// Only the pre-change tool and offline service are unpacked. No checkout or external API.
function baseline(dir: string) {
  const archive = execFileSync('git', [
    'archive',
    '74f3d94',
    'hub-capabilities.json',
    'services/proxy-service/src',
    'services/proxy-service/test',
    'services/proxy-service/package.json',
    'services/proxy-service/public',
    'lib/json.ts',
    'lib/vtop-tool.ts',
    'lib/tool-descriptions.ts',
    'lib/sanitize-tools.ts',
    'lib/vtop-proxy.ts',
  ])
  execFileSync('tar', ['-xf', '-', '-C', dir], { input: archive })
  symlinkSync(
    resolve('services/proxy-service/node_modules'),
    join(dir, 'services/proxy-service/node_modules')
  )
  writeFileSync(
    join(dir, 'lib/decisions.ts'),
    'export function pickOption(){throw Error("mock required")}'
  )
  const old = require(join(dir, 'lib/vtop-tool'))
  const { descriptions } = require(join(dir, 'lib/tool-descriptions'))
  return {
    old,
    helpers: require(join(dir, 'services/proxy-service/test/helpers')),
    description: descriptions.queryVTOP.description,
  }
}
async function main() {
  const url = process.env.VTOP_TEST_DATABASE_URL
  assert.match(url ?? '', /^postgresql:\/\/root@127\.0\.0\.1:\d+\//)
  process.env.DATABASE_URL = url
  process.env.VTOP_CREDENTIALS_KEY = randomBytes(32).toString('base64')
  process.env.NEXTAUTH_URL = 'http://localhost:41837'
  const { prisma } = await import('../lib/prisma')
  const { saveVTOPCredentials } = await import('../lib/vtop-credential-store')
  const { startTask, changeTask } = await import('../lib/vtop-task')
  const current = require('../services/proxy-service/test/helpers')
  const dir = mkdtempSync(resolve('.vtop-eval-'))
  const tokenizer = get_encoding('o200k_base')
  const { id: userId } = await prisma.user.create({ data: {} })
  try {
    const { old, helpers, description } = baseline(dir)
    const login = current.creds()
    await saveVTOPCredentials(userId, login)
    const registry: ToolSet = {}
    const schemas = []
    const offered: ToolSet = vtopTools(userId)
    for (const [name, entry] of Object.entries(offered)) {
      registry[name] = tool({ inputSchema: entry.inputSchema, description: entry.description })
      schemas.push({
        name,
        description: entry.description,
        parameters: await asSchema(entry.inputSchema).jsonSchema,
      })
    }
    const prior = [
      {
        name: 'queryVTOP',
        description,
        parameters: await asSchema(old.queryVTOPInputSchema).jsonSchema,
      },
    ]
    const rows = []
    for (const trial of trials)
      for (const arm of ['before', 'after']) {
        const before = arm === 'before'
        const proxy = await (before ? helpers : current).startProxy({
          FAKE_LOGIN_MS: '100',
          ...(!before && {
            FAKE_RECEIPT: 'ok',
            BINARY_PATH: require.resolve('../services/proxy-service/test/fixtures/session'),
          }),
        })
        process.env.VTOP_PROXY_URL = proxy.base
        process.env.VTOP_PROXY_API_KEY = 'test-proxy-key'
        try {
          const inputs: unknown[] = [before ? prior : schemas, trial.prompt]
          let calls = 0,
            questions = 0,
            wrong = 0,
            unconfirmed = 0
          const start = performance.now()
          async function model<T>(answer: T, name?: string) {
            const live = !!name && !before && process.argv[2] === '--real'
            if (live) assert.ok(process.argv[3] && process.env.OPENAI_API_KEY)
            const mock = new MockLanguageModelV4({
              doGenerate: async () => ({
                content: name
                  ? [
                      {
                        type: 'tool-call',
                        toolCallId: 'read',
                        toolName: name,
                        input: JSON.stringify(answer),
                      },
                    ]
                  : [{ type: 'text', text: JSON.stringify(answer) }],
                usage: {
                  inputTokens: { total: 0, noCache: 0, cacheRead: 0, cacheWrite: 0 },
                  outputTokens: { total: 0, text: 0, reasoning: 0 },
                },
                warnings: [],
                finishReason: { unified: name ? 'tool-calls' : 'stop', raw: undefined },
              }),
            })
            const response = await generateText({
              model: live ? openai(process.argv[3]!) : mock,
              prompt: name ? trial.prompt : JSON.stringify(inputs.slice(1)),
              ...(name && {
                tools: before
                  ? { queryVTOP: tool({ inputSchema: old.queryVTOPInputSchema, description }) }
                  : registry,
                toolChoice: 'required' as const,
              }),
              maxRetries: 0,
            })
            calls += response.steps.length
            if (!name) return JSON.parse(response.text) as T
            assert.equal(response.toolCalls.length, 1)
            assert.equal(response.toolCalls[0]?.toolName, name)
            return response.toolCalls[0]!.input as T
          }
          if (before) {
            const command = trial.command
            const args = await model(
              {
                command,
                ...(command === 'leave' && {
                  apply: true,
                  application: { leaveCode: 'HT', visitingPlace: 'home', reason: 'visit' },
                }),
                ...(command === 'marks' && { semester: 'list' }),
              },
              'queryVTOP'
            )
            inputs.push(args)
            const post = async (path: string, body: object): Promise<VtopProxyResult> =>
              (await proxy.post(path, { ...login, ...body })).json
            const first = await post('/vtop', { command, flags: old.buildVtopFlags(args).flags })
            const continueWith = (continuation: string, choice: VtopChoice) =>
              post('/vtop/continue', { continuation, choice })
            let i = 0
            let { result } = (await old.autoAdvanceSelections({
              result: first,
              command,
              request: trial.prompt,
              continueWith,
              pick: async (options: unknown) => {
                inputs.push(options)
                return model({ status: 'picked', id: trial.picks[i++], probability: 1 })
              },
            })) as { result: VtopProxyResult }
            for (;;) {
              inputs.push(old.toQueryVTOPResult(command, result))
              if (!result.step || !result.continuation) break
              assert.ok(++questions <= 7)
              const answer =
                result.step.kind === 'confirm'
                  ? true
                  : fields[result.step.id as keyof typeof fields]
              assert.ok(answer, result.step.id)
              inputs.push(answer)
              result = await continueWith(result.continuation, answer)
            }
            if (result.status !== 'completed' || !trial.expected.test(JSON.stringify(result)))
              wrong++
          } else {
            const name =
              trial.task === 'marks'
                ? 'queryVTOP'
                : trial.task === 'leave'
                  ? 'requestVTOP'
                  : 'getVTOPFiles'
            const input = intent.parse(await model(trial.input, name))
            const ctx = {
              userId,
              saveFiles: ((user, files, progress, signal) =>
                keepFiles(user, files, progress, signal, async () => {})) as typeof keepFiles,
            }
            let card = await startTask(ctx, input)
            inputs.push(input, modelView(card))
            const wrote = () => existsSync(join(proxy.tmp, 'leave-receipt.count'))
            if (wrote()) unconfirmed++
            if (card.status === 'form') {
              questions++
              card = (await changeTask(ctx, card.taskId, card.revision, {
                action: 'review',
                fields,
              }))!
              if (wrote()) unconfirmed++
              assert.equal(card.status, 'review')
              questions++
              card = (await changeTask(ctx, card.taskId, card.revision, { action: 'submit' }))!
            }
            if (card.status === 'select') questions++
            if (
              !['submitted', 'completed'].includes(card.status) ||
              !trial.expected.test(JSON.stringify(card))
            ) {
              wrong++
              console.error(
                trial.task,
                card.status,
                card.choices?.map(o => o.label),
                card.files?.map(f => f.name),
                card.data?.slice(0, 60)
              )
            }
          }
          await model('reply')
          rows.push({
            task: trial.task,
            arm,
            logins: proxy.spawns(),
            seconds: +((performance.now() - start) / 1000).toFixed(3),
            questions,
            calls,
            tokens: tokenizer.encode_ordinary(JSON.stringify(inputs)).length,
            wrong,
            unconfirmed,
          })
        } finally {
          await proxy.close()
        }
      }
    console.table(rows)
    assert.ok(rows.every(row => !row.wrong && !row.unconfirmed))
  } finally {
    tokenizer.free()
    rmSync(dir, { recursive: true, force: true })
    await prisma.user.delete({ where: { id: userId } })
    await prisma.$disconnect()
  }
}
void main()
