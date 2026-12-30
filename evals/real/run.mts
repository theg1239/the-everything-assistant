/**
 * Runs real, scrubbed student questions through the app's prompt and tools with live
 * campus lookups. Databases are opened read-only and every tool that writes is faked.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { isStepCount, streamText, tool, type ModelMessage, type ToolSet } from 'ai'
import { createVITTools } from '../../lib/tools'
import { languageModel, providerOptions } from '../../lib/ai'
import { chatInstructions } from '../../lib/prompts'
import { costUSD, tryModel } from '../try-model'

const dir = new URL('../private/', import.meta.url)
/** run.mts <cases.json> <output.json> [provider:model:effort] [dollars] [how many cases] */
const [, , casesFile = 'cases.json', outFile = 'runs.json', spec, budget = '2.5', take = '1000'] = process.argv
console.log(tryModel('chat', spec))
if (!/default_transaction_read_only/.test(process.env.DATABASE_URL ?? '')) throw Error('Refusing to run without a read-only database URL')

type Turn = { id: string; chat: string; turn: number; q: string; a: string | null }
const cases: (Turn & { kind: string; label: { topic: string } })[] = JSON.parse(readFileSync(new URL(casesFile, dir), 'utf8'))
const all: Turn[] = JSON.parse(readFileSync(new URL('turns.json', dir), 'utf8'))
const byChat = Map.groupBy(all, t => t.chat)

const history = (c: Turn): ModelMessage[] => [
  ...byChat.get(c.chat)!.filter(t => t.turn < c.turn && t.a?.trim()).slice(-3)
    .flatMap(t => [{ role: 'user' as const, content: t.q.slice(0, 2000) }, { role: 'assistant' as const, content: t.a!.slice(0, 3000) }]),
  { role: 'user', content: c.q },
]

const live = createVITTools('eval') as ToolSet
const fake: Record<string, unknown> = {
  queryVTOP: { success: false, status: 'error', error: 'VTOP credentials required', requiresCredentials: true, message: 'Please link your VTOP account to access VTOP data.' },
  saveMemory: { success: true, message: 'saved' },
  submitFeedback: { success: false, error: 'unavailable' },
  contributeKnowledge: { success: false, error: 'unavailable' },
  musicPlayer: { success: true },
}
const tools: ToolSet = Object.fromEntries(Object.entries(live).map(([name, t]) => [
  name, (name in fake ? { ...t, execute: async () => fake[name] } : t) as ReturnType<typeof tool>,
]))

let cost = 0
const jobs = cases.slice(0, Number(take))
const out: object[] = []
await Promise.all(Array.from({ length: 16 }, async () => {
  for (let job = jobs.shift(); job; job = jobs.shift()) {
    if (cost > Number(budget)) break
    const c = job
    const start = performance.now()
    let firstMs: number | null = null
    const calls: { name: string; input: unknown; output?: unknown }[] = []
    let error: string | undefined
    let text = ''
    let spent = 0
    let tokens: object | undefined
    let finish: string | undefined
    try {
      const instructions = chatInstructions({ guest: false, linked: false, memoryEnabled: true }, new Date())
      const stream = streamText({
        model: languageModel('chat'), instructions, messages: history(c), tools,
        stopWhen: isStepCount(10), maxOutputTokens: 8000, abortSignal: AbortSignal.timeout(150000), onError: () => {},
        providerOptions: providerOptions('chat'),
      })
      for await (const part of stream.fullStream) {
        if (part.type === 'error') throw part.error
        if (part.type === 'text-delta') { firstMs ??= performance.now() - start; text += part.text }
        if (part.type === 'tool-call') { calls.push({ name: part.toolName, input: part.input }); text = '' }
        if (part.type === 'tool-result') { const call = calls.find(x => x.name === part.toolName && x.output === undefined); if (call) call.output = part.output }
        if (part.type === 'tool-error') calls.push({ name: part.toolName, input: null, output: { error: String(part.error).slice(0, 200) } })
      }
      const usage = await stream.totalUsage
      finish = await stream.finishReason
      spent = costUSD('chat', usage)
      cost += spent
      tokens = { input: usage.inputTokens, ...usage.inputTokenDetails, output: usage.outputTokens, ...usage.outputTokenDetails }
    } catch (e) { error = e instanceof Error ? `${e.name}: ${e.message}`.slice(0, 160) : 'error' }
    out.push({ id: c.id, kind: c.kind, topic: c.label.topic, variant: 'B', messages: history(c), calls, text, error, spent, tokens, finish, firstMs, totalMs: performance.now() - start })
  }
}))
writeFileSync(new URL(outFile, dir), JSON.stringify(out), { mode: 0o600 })
console.log({ runs: out.length, costUSD: +cost.toFixed(3) })
process.exit(0)
