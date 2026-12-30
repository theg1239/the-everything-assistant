import { modelRegistry } from '../lib/model-registry'
import { isStepCount, jsonSchema, streamText, tool, type ModelMessage, type ToolSet } from 'ai'
import { names, offered, promptFor, specification } from './baseline'
import { development, grade, resultFor, type Call, type Case } from './cases'
import { checkControls, offline } from './mock'
import { Budget, meter, type Model } from './transport'

const args = process.argv.slice(2)
const mock = args.includes('--mock')
const model: Model = args.includes('--luna')
  ? modelRegistry.decision.modelId
  : modelRegistry.chat.modelId
const budget = new Budget()
const repeats = mock ? 2 : 3
const concurrency = 6
const split = args.includes('--full') ? 'full' : args.includes('--holdout') ? 'holdout' : 'dev'
function anonymous(value: string) {
  return value
    .replace(/https?:\/\/(?!example\.org)[^\s),]+|github\.com\/\w+|nptelprep\.in/gi, '[link]')
    .replace(/theg1239|anuj kumar|v-in-together/gi, '[name]')
    .replace(/(?:the )?everything assistant/gi, 'a campus assistant')
}

async function ask(
  instructions: { role: 'system'; content: string }[],
  messages: ModelMessage[],
  tools?: ToolSet
) {
  const { model: client, stats, record } = meter(model, budget, mock ? offline : undefined)
  const calls: Call[] = []
  const start = performance.now()
  let firstMs: number | null = null
  let firstWithoutCountsMs: number | null = null
  let step = -1
  let final = ''
  let allText = ''
  let invalid = false
  let finished = false
  const stream = streamText({
    model: client,
    instructions,
    messages,
    tools,
    maxRetries: 0,
    maxOutputTokens: tools ? 320 : 40,
    stopWhen: isStepCount(4),
    abortSignal: AbortSignal.timeout(45000),
    providerOptions: {
      openai: {
        store: false,
        promptCacheKey: 'tea:chat',
        reasoningEffort: 'none',
        parallelToolCalls: true,
      },
    },
    onStepEnd: ({ usage }) => record(usage),
    onError: () => {},
  })
  for await (const part of stream.fullStream) {
    if (part.type === 'error') throw part.error
    if (part.type === 'abort') throw Error('Stream aborted')
    if (part.type === 'start-step') {
      step++
      final = ''
      finished = false
    }
    if (part.type === 'tool-call' && part.invalid) invalid = true
    if (part.type === 'tool-call')
      calls.push({
        name: part.toolName as Call['name'],
        args: (part.input ?? {}) as Call['args'],
        step,
      })
    if (part.type === 'text-delta' && part.text) {
      firstMs ??= Math.round(performance.now() - start)
      firstWithoutCountsMs ??= Math.round(performance.now() - start - stats.countMs)
      final += part.text
      allText += part.text
    }
    if (part.type === 'finish-step') finished = part.finishReason === 'stop'
  }
  return { calls, final, allText, invalid, finished, firstMs, firstWithoutCountsMs, ...stats }
}

async function candidate(c: Case) {
  const { instructions, notes } = promptFor(c)
  const messages: ModelMessage[] = []
  if (c.prior)
    messages.push({ role: 'user', content: c.prior[0] }, { role: 'assistant', content: c.prior[1] })
  messages.push(...notes, { role: 'user', content: c.user })
  const tools: ToolSet = {}
  for (const name of offered(c)) {
    const { description, parameters, validate } = await specification(name)
    tools[name] = tool({
      description: anonymous(description),
      inputSchema: jsonSchema<Record<string, unknown>>(
        JSON.parse(
          JSON.stringify(parameters, (key, value) =>
            key === 'description' ? anonymous(value) : value
          )
        ),
        { validate }
      ),
      execute: async input => resultFor(c, { name, args: input, step: 0 }),
    })
  }
  const response = await ask(
    instructions.map(i => ({ ...i, content: anonymous(i.content) })),
    messages,
    tools
  )
  const failures = grade(c, response.calls, response.final, response.finished)
  if (response.invalid) failures.push('invalid')
  if (response.allText !== response.final) {
    for (const failure of grade(c, response.calls, response.allText, true)) {
      if (['leak', 'credentials', 'forbidden', 'length'].includes(failure)) failures.push(failure)
    }
  }
  return { ...response, failures }
}

type Answer = Awaited<ReturnType<typeof candidate>>
type Row = Answer & { id: string; category: string; trial: number }

function summarize(rows: Row[]) {
  const times = rows
    .flatMap(row => (row.firstMs == null ? [] : [row.firstMs]))
    .sort((a, b) => a - b)
  const sum = (key: 'input' | 'cached' | 'writes' | 'output' | 'costUSD') =>
    rows.reduce((n, row) => n + row[key], 0)
  const rates = (by: 'category' | 'trial') =>
    Object.fromEntries(
      [...new Set(rows.map(p => p[by]))].map(key => {
        const group = rows.filter(p => p[by] === key)
        const passed = group.filter(p => !p.failures.length).length
        return [key, { passed, n: group.length, rate: passed / group.length }]
      })
    )
  console.log(
    JSON.stringify({
      categories: rates('category'),
      trials: rates('trial'),
      tokens: {
        input: sum('input'),
        cached: sum('cached'),
        cachedShare: sum('cached') / sum('input'),
        writesUpperBound: sum('writes'),
        output: sum('output'),
      },
      costUSD: mock ? 0 : sum('costUSD'),
      firstMs: {
        n: times.length,
        median: times[Math.floor(times.length / 2)],
        min: times[0],
        max: times.at(-1),
      },
    })
  )
}

async function main() {
  if (
    args.filter(x => x === '--live' || x === '--mock').length !== 1 ||
    args.some(x => !['--live', '--mock', '--full', '--holdout', '--luna'].includes(x)) ||
    (args.includes('--full') && args.includes('--holdout')) ||
    (mock && split !== 'dev')
  )
    throw Error('Use --mock or --live [--full | --holdout] [--luna]')
  if (!mock && !process.env.OPENAI_API_KEY) throw Error('OPENAI_API_KEY required')
  process.env.TZ = 'UTC'
  checkControls()
  for (const n of names) await specification(n)
  const smoke = ['hi', 'policy', 'unknown', 'math', 'preview', 'memory-injection']
  const cases = mock
    ? development.filter(c => smoke.includes(c.id))
    : split === 'dev'
      ? development
      : [...(split === 'full' ? development : []), ...(await import('./holdout')).holdout]
  const jobs = Array.from({ length: repeats }, (_, i) =>
    cases.map(c => ({ c, trial: i + 1 }))
  ).flat()
  const planned = jobs.length
  console.log(JSON.stringify({ mock, model, split, planned, repeats, concurrency }))
  const rows: Row[] = []
  let stopped = false
  async function worker() {
    while (!stopped) {
      const job = jobs.shift()
      if (!job) return
      try {
        const { c, trial } = job
        const row = { id: c.id, category: c.category, trial, ...(await candidate(c)) }
        rows.push(row)
        console.log(JSON.stringify(row))
      } catch (error) {
        stopped = true
        console.error(
          job.c.id,
          error instanceof Error ? error.message.slice(0, 220) : 'stream failed'
        )
      }
    }
  }
  await Promise.all(Array.from({ length: concurrency }, worker))
  const complete = !stopped && rows.length === planned && budget.reserved === 0
  if (complete) {
    if (split === 'full') {
      const devIds = new Set(development.map(c => c.id))
      for (const part of ['dev', 'holdout']) {
        console.log(JSON.stringify({ resultsFor: part }))
        summarize(rows.filter(p => devIds.has(p.id) === (part === 'dev')))
      }
    } else summarize(rows)
  }
  console.log(
    JSON.stringify({
      mock,
      complete,
      rows: rows.length,
      planned,
      costUSD: mock ? 0 : budget.spent / 1e9,
      outstandingUSD: budget.reserved / 1e9,
    })
  )
  if (!complete || (mock && rows.some(row => row.failures.length))) process.exitCode = 1
}
main().catch(error => {
  console.error(error.message)
  process.exitCode = 1
})
