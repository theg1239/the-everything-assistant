import { createOpenAI } from '@ai-sdk/openai'
import type { LanguageModelUsage } from 'ai'

// Nanodollars per token, Standard tier, short context, default cache lifetime.
// https://developers.openai.com/api/docs/pricing
const rates = {
  'gpt-6.1-terra': { input: 1000, write: 1250, read: 50, output: 5000 },
  'gpt-6-luna': { input: 100, write: 125, read: 10, output: 500 },
}
export type Model = keyof typeof rates
export const cap = 1_500_000_000
export class Budget {
  spent = 0
  reserved = 0
  reserve(amount: number) {
    if (!Number.isSafeInteger(amount) || amount <= 0 || amount + this.spent + this.reserved > cap) {
      throw Error('Spend limit')
    }
    this.reserved += amount
    return (cost: number) => {
      if (!Number.isSafeInteger(cost) || cost < 0 || cost > amount || !amount) throw Error('Invalid usage')
      this.reserved -= amount
      this.spent += cost
      amount = 0
    }
  }
}

export function meter(model: Model, budget: Budget, mock?: typeof fetch) {
  const rate = rates[model]
  const send = mock ?? fetch
  const stats = { input: 0, cached: 0, writes: 0, output: 0, costUSD: 0, countMs: 0 }
  let settle: ((cost: number) => void) | undefined
  const provider = createOpenAI({
    baseURL: 'https://api.openai.com/v1',
    apiKey: mock ? 'offline' : process.env.OPENAI_API_KEY,
    fetch: async (url, init) => {
      if (String(url) !== 'https://api.openai.com/v1/responses' || typeof init?.body !== 'string' || settle) throw Error('Unexpected request')
      const body = JSON.parse(init.body)
      const { input, instructions, tools, reasoning, max_output_tokens: limit } = body
      if (body.model !== model || !Number.isInteger(limit) || limit < 1 || limit > 320 ||
        body.prompt_cache_retention || body.prompt_cache_options || body.service_tier ||
        tools?.some((t: { type: string }) => t.type !== 'function')) throw Error('Unpriced request')
      const start = performance.now()
      const res = await send(`${url}/input_tokens`, {
        ...init, redirect: 'error', body: JSON.stringify({ model, input, instructions, tools, reasoning, parallel_tool_calls: body.parallel_tool_calls, tool_choice: body.tool_choice, text: body.text }),
      })
      stats.countMs += performance.now() - start
      if (!res.ok) throw Error(`Token count HTTP ${res.status}`)
      const count = (await res.json()).input_tokens
      if (!Number.isSafeInteger(count) || count < 1 || count > 64000) throw Error('Unpriced input count')
      // Reserve synchronously before dispatch. Lost streams retain their entire reservation.
      settle = budget.reserve(count * rate.write + limit * rate.output)
      return send(url, { ...init, redirect: 'error', body: JSON.stringify({ ...body, service_tier: 'default' }) })
    },
  })
  function record(usage: LanguageModelUsage) {
    const { inputTokens: input, outputTokens: output, inputTokenDetails: details } = usage
    if (!settle || input == null || output == null) throw Error('No billable usage')
    const read = details.cacheReadTokens ?? 0
    const write = details.cacheWriteTokens ?? (input - read)
    if (![input, output, read, write, input - read - write].every(n => Number.isSafeInteger(n) && n >= 0)) throw Error('Invalid token counts')
    const cost = read * rate.read + write * rate.write + (input - read - write) * rate.input + output * rate.output
    settle(cost)
    settle = undefined
    stats.input += input
    stats.output += output
    stats.cached += read
    stats.writes += write
    if (!mock) stats.costUSD += cost / 1e9
  }
  return { model: provider.responses(model), stats, record }
}
