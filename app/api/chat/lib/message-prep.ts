import { convertToModelMessages, type ModelMessage, type ToolSet } from 'ai'
import { answerText } from '@/lib/answers/parse'
import { fromStored, type StoredMessage } from '@/lib/chat-message'
import { isRecord } from '@/lib/json'
import { WORD } from '@/lib/word-type'
import { isUpload } from '@/lib/upload-access'
import { stopped } from './turn'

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
        MODEL_MEDIA_TYPES.has(contentType) || (contentType === WORD && isUpload(new URL(url)))
    )
    return message.content.trim() || attachments?.length ? { ...message, attachments } : []
  }
  const calls = message.toolInvocations ?? []
  const turn = calls.find(call => call.toolName === 'chatTurn')?.result
  const cutShort = isRecord(turn) && turn.status === 'stopped' && message.content !== stopped
  if (message.role !== 'assistant' || ((turn || message.metadata?.retryable) && !cutShort))
    return []
  return {
    ...message,
    content: answerText(message.content),
    toolInvocations: calls
      .filter(call => !['thinkFirst', 'chatTurn'].includes(call.toolName))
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
