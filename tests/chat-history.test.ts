import assert from 'node:assert/strict'
import test from 'node:test'
import { tool } from 'ai'
import { z } from 'zod'
import { prepareFinalMessages } from '../app/api/chat/lib/message-prep'
import type { StoredMessage, ToolCall } from '../lib/chat-message'

const call = (toolName: string, result: unknown): ToolCall => ({
  toolCallId: toolName + '1',
  toolName,
  args: { course: 'BCSE303L' },
  result,
  state: 'result',
})
const answer = (id: string, content: string, ...toolInvocations: ToolCall[]): StoredMessage => ({
  id,
  role: 'assistant',
  content,
  toolInvocations,
})
const question = { id: 'q', role: 'user' as const, content: 'which topics repeat?' }
const results = async (history: StoredMessage[], tools = {}) =>
  (await prepareFinalMessages(history, tools)).flatMap(message =>
    message.role === 'tool'
      ? message.content.flatMap(part => (part.type === 'tool-result' ? [part.output] : []))
      : []
  )

test('a later turn still has what each lookup returned, as the tool words it', async () => {
  const read = { success: true, papers: [{ url: 'https://a.test/1.pdf', questions: 'Q1 SRTF' }] }
  const tools = {
    getMessMenu: tool({
      inputSchema: z.object({}),
      execute: async () => ({ lunch: 'rice' }),
      toModelOutput: ({ output }) => ({ type: 'text', value: 'lunch is ' + output.lunch }),
    }),
  }
  const history = [
    answer(
      'a',
      'SRTF repeats.',
      call('readDocuments', read),
      call('getMessMenu', { lunch: 'rice' }),
      call('thinkFirst', { success: true })
    ),
    question,
  ]
  assert.deepEqual(await results(history, tools), [
    { type: 'json', value: read },
    { type: 'text', value: 'lunch is rice' },
  ])
  assert.deepEqual(
    (await prepareFinalMessages(history, tools)).map(message => message.role),
    ['assistant', 'tool', 'assistant', 'user']
  )
})

test('when lookups grow too long, the oldest are the ones cut', async () => {
  const [old, latest] = await results([
    answer('a', 'first', call('readDocuments', 'a'.repeat(50_000))),
    answer('b', 'second', call('readDocuments', 'b'.repeat(50_000))),
    question,
  ])
  assert.deepEqual(latest, { type: 'text', value: 'b'.repeat(50_000) })
  assert.ok(old && 'value' in old && String(old.value).startsWith('a'.repeat(10_000) + ' [cut'))
})
