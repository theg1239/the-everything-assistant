/**
 * Runs real, scrubbed student questions through the old (A) and new (B) prompts with live
 * campus lookups. Databases are opened read-only and every tool that writes is faked.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { createOpenAI } from '@ai-sdk/openai'
import { isStepCount, streamText, tool, type ModelMessage, type ToolSet } from 'ai'
import { buildSystemPrompt } from '../../app/api/chat/lib/prompt'
import { createVITTools } from '../../lib/tools'
import { descriptions } from '../descriptions'
import { chatInstructions } from '../prompts'

const dir = new URL('../private/', import.meta.url)
const openai = createOpenAI()
/** run.mts <cases.json> <variants, e.g. AB> <output.json> */
const [, , casesFile = 'cases.json', variants = 'AB', outFile = 'runs.json'] = process.argv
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
function toolsFor(variant: 'A' | 'B'): ToolSet {
  return Object.fromEntries(Object.entries(live).map(([name, t]) => [name, {
    ...t,
    ...(variant === 'B' && name in descriptions ? { description: descriptions[name as keyof typeof descriptions].description } : {}),
    ...(name in fake ? { execute: async () => fake[name] } : {}),
  } as ReturnType<typeof tool>]))
}

const prices = { input: 1, cached: 0.05, output: 5 }
let cost = 0
const jobs = cases.flatMap(c => (['A', 'B'] as const).filter(v => variants.includes(v)).map(variant => ({ c, variant })))
const out: object[] = []
await Promise.all(Array.from({ length: 16 }, async () => {
  for (let job = jobs.shift(); job; job = jobs.shift()) {
    if (cost > 2.5) break
    const { c, variant } = job
    const start = performance.now()
    let firstMs: number | null = null
    const calls: { name: string; input: unknown; output?: unknown }[] = []
    let error: string | undefined
    let text = ''
    try {
      const instructions = variant === 'B'
        ? chatInstructions({ guest: false, linked: false, memoryEnabled: true }, new Date())
        : buildSystemPrompt({ memoryContext: '', isMemoryEnabled: true, sessionUser: { name: 'student' }, channel: 'web' }).systemMessages
      const stream = streamText({
        model: openai('gpt-6.1-terra'), instructions, messages: history(c), tools: toolsFor(variant),
        stopWhen: isStepCount(10), maxOutputTokens: 4000, abortSignal: AbortSignal.timeout(75000), onError: () => {},
        providerOptions: { openai: { store: false, reasoningEffort: 'none', parallelToolCalls: true, promptCacheKey: `real-${variant}` } },
      })
      for await (const part of stream.fullStream) {
        if (part.type === 'error') throw part.error
        if (part.type === 'text-delta') { firstMs ??= performance.now() - start; text += part.text }
        if (part.type === 'tool-call') { calls.push({ name: part.toolName, input: part.input }); text = '' }
        if (part.type === 'tool-result') { const call = calls.find(x => x.name === part.toolName && x.output === undefined); if (call) call.output = part.output }
        if (part.type === 'tool-error') calls.push({ name: part.toolName, input: null, output: { error: String(part.error).slice(0, 200) } })
      }
      const usage = await stream.totalUsage
      const cached = usage.inputTokenDetails?.cacheReadTokens ?? 0
      cost += (((usage.inputTokens ?? 0) - cached) * prices.input + cached * prices.cached + (usage.outputTokens ?? 0) * prices.output) / 1e6
    } catch (e) { error = e instanceof Error ? `${e.name}: ${e.message}`.slice(0, 160) : 'error' }
    out.push({ id: c.id, kind: c.kind, topic: c.label.topic, variant, messages: history(c), calls, text, error, firstMs, totalMs: performance.now() - start })
  }
}))
writeFileSync(new URL(outFile, dir), JSON.stringify(out), { mode: 0o600 })
console.log({ runs: out.length, costUSD: +cost.toFixed(3) })
process.exit(0)
