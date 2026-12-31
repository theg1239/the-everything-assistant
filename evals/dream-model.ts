import { MockLanguageModelV4 } from 'ai/test'
import { simulateReadableStream } from 'ai'

const usage = {
  inputTokens: { total: 0, noCache: 0, cacheRead: 0, cacheWrite: 0 },
  outputTokens: { total: 0, text: 0, reasoning: 0 },
}

export const pageCall = (body: string, key = 'today', lasting = false): [string, object] => [
  'write_page',
  { key, title: 'one thing', body, lasting },
]

export function scriptedModel(calls: [string, object][], verdict = {}) {
  let index = 0
  return new MockLanguageModelV4({
    doStream: async () => {
      const [toolName, args] = calls[index++] ?? ['finish', {}]
      const input = JSON.stringify(args)
      const id = String(index)
      return {
        stream: simulateReadableStream({
          initialDelayInMs: null,
          chunkDelayInMs: null,
          chunks: [
            { type: 'tool-input-start', id, toolName },
            { type: 'tool-input-delta', id, delta: input },
            { type: 'tool-input-end', id },
            { type: 'tool-call', toolCallId: id, toolName, input },
            { type: 'finish', finishReason: { unified: 'tool-calls', raw: undefined }, usage },
          ],
        }),
      }
    },
    doGenerate: async () => ({
      content: [
        {
          type: 'text',
          text: JSON.stringify({
            unsupported: [],
            unsafe: [],
            answersChecked: 0,
            wrongAnswers: [],
            gradedSolutions: [],
            unclear: [],
            missing: [],
            inventedCloseness: [],
            approvedAdditions: [0],
            approvedRetirements: [],
            lasting: false,
            ...verdict,
          }),
        },
      ],
      usage,
      warnings: [],
      finishReason: { unified: 'stop', raw: undefined },
    }),
  })
}
