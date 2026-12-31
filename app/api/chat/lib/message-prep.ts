import { convertToModelMessages, type ModelMessage, type ToolSet } from 'ai'
import { answerText } from '@/lib/answers/parse'
import { fromStored, type StoredMessage } from '@/lib/chat-message'
import { WORD } from '@/lib/word-type'
import { isUpload } from './linked-files'

const ROOM_FOR_RESULTS = 60_000

const MODEL_MEDIA_TYPES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
])

function forModel(message: StoredMessage): StoredMessage | [] {
  if (message.role === 'user') {
    const attachments = message.attachments?.filter(
      ({ url, contentType }) =>
        MODEL_MEDIA_TYPES.has(contentType) || (contentType === WORD && isUpload(url))
    )
    return message.content.trim() || attachments?.length ? { ...message, attachments } : []
  }
  const calls = message.toolInvocations ?? []
  if (
    message.role !== 'assistant' ||
    message.metadata?.retryable ||
    calls.some(call => call.toolName === 'chatTurn')
  )
    return []
  return {
    ...message,
    content: answerText(message.content),
    toolInvocations: calls
      .filter(call => call.toolName !== 'thinkFirst')
      .map(call => ({ ...call, args: call.args ?? {} })),
    attachments: [],
  }
}

function keepLatestResults(messages: ModelMessage[], room: number) {
  return messages
    .toReversed()
    .map(message => {
      if (message.role !== 'tool') return message
      const content = message.content.map(part => {
        if (part.type !== 'tool-result' || !('value' in part.output)) return part
        const { value } = part.output
        const text = typeof value === 'string' ? value : JSON.stringify(value)
        const kept = text.slice(0, room)
        room -= kept.length
        if (kept === text) return part
        const output = { type: 'text' as const, value: `${kept} [cut here to save room]` }
        return { ...part, output }
      })
      return { ...message, content }
    })
    .reverse()
}

export async function prepareFinalMessages(
  history: StoredMessage[],
  tools: ToolSet = {},
  room = ROOM_FOR_RESULTS
) {
  const messages = history.flatMap(forModel).map(fromStored)
  return keepLatestResults(
    await convertToModelMessages(messages, { tools, ignoreIncompleteToolCalls: true }),
    room
  )
}
