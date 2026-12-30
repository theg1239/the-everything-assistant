import {
  getToolName,
  isToolUIPart,
  type UIDataTypes,
  type UIMessage,
  type UIMessagePart,
  type UITool,
  type UITools,
} from 'ai'
import type { Attachment } from '@/types/attachment'
import { TURN_TIMEOUT_MS } from './chat-errors'
import { webSources } from './chat-sources'
import { isRecord } from './json'

type AppUITools = UITools | Record<string, UITool>
type Part = UIMessagePart<UIDataTypes, AppUITools>

export type AppUIMessage = UIMessage<Record<string, unknown>, UIDataTypes, AppUITools>

export type ToolCall = {
  toolCallId: string
  toolName: string
  args?: Record<string, unknown>
  result?: unknown
  state?: 'partial-call' | 'call' | 'result' | 'error'
  error?: string
}

export type StoredMessage = {
  id: string
  role: AppUIMessage['role']
  content: string
  toolInvocations?: ToolCall[]
  attachments?: Attachment[]
  createdAt?: string | Date
  metadata?: Record<string, unknown>
}

const partStates = {
  'partial-call': 'input-streaming',
  call: 'input-available',
  result: 'output-available',
  error: 'output-error',
} as const

const callStates = {
  'input-streaming': 'partial-call',
  'input-available': 'call',
  'approval-requested': 'call',
  'approval-responded': 'call',
  'output-available': 'result',
  'output-error': 'error',
  'output-denied': 'error',
} as const

function turnMetadata(result: Record<string, unknown>, createdAt: StoredMessage['createdAt']) {
  const running = result.status === 'generating' || result.status === 'stopping'
  const expired = createdAt && Date.now() - new Date(createdAt).getTime() >= TURN_TIMEOUT_MS
  return running && expired
    ? { ...result, status: 'failed', error: 'GENERATION_FAILED' }
    : { ...result }
}

export function fromStored(message: StoredMessage): AppUIMessage {
  const parts: Part[] = []
  let { metadata } = message
  const seen = new Set<string>()
  message.toolInvocations?.forEach((call, index) => {
    if (call.toolName === 'chatTurn' && isRecord(call.result)) {
      metadata = { ...metadata, ...turnMetadata(call.result, message.createdAt) }
      return
    }
    parts.push(...webSources(call.toolName, call.result, seen), {
      type: `tool-${call.toolName}`,
      toolCallId: call.toolCallId || `${message.id}-${index}`,
      input: call.args,
      output: call.result,
      state: partStates[call.state ?? 'result'],
      errorText: call.error,
    } as Part)
  })
  if (message.content.trim())
    parts.push(...(parts.length ? [{ type: 'step-start' as const }] : []), {
      type: 'text',
      text: message.content,
    })
  for (const { url, name, contentType } of message.attachments ?? [])
    parts.push({ type: 'file', url, mediaType: contentType, ...(name && { filename: name }) })
  return { id: message.id, role: message.role, metadata, parts }
}

export const messageText = ({ parts }: Pick<AppUIMessage, 'parts'>) =>
  parts.flatMap(part => (part.type === 'text' ? [part.text] : [])).join('')

export function messageTools({ parts }: Pick<AppUIMessage, 'parts'>): ToolCall[] {
  const calls = new Map<string, ToolCall>()
  for (const part of parts) {
    if (!isToolUIPart(part) || calls.has(part.toolCallId)) continue
    calls.set(part.toolCallId, {
      toolCallId: part.toolCallId,
      toolName: getToolName(part),
      args: isRecord(part.input) ? part.input : undefined,
      result: part.output,
      state: callStates[part.state],
      error: part.errorText,
    })
  }
  return [...calls.values()]
}

export const messageFiles = ({ parts }: Pick<AppUIMessage, 'parts'>): Attachment[] =>
  parts.flatMap(part =>
    part.type === 'file' && part.url && part.mediaType
      ? [{ url: part.url, name: part.filename, contentType: part.mediaType }]
      : []
  )

export function toStored(message: AppUIMessage): StoredMessage {
  const toolInvocations = messageTools(message)
  const attachments = messageFiles(message)
  return {
    id: message.id,
    role: message.role,
    content: messageText(message),
    metadata: message.metadata,
    ...(toolInvocations.length && { toolInvocations }),
    ...(attachments.length && { attachments }),
  }
}
