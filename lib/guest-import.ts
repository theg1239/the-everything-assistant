import * as z from 'zod'
import type { ToolCall } from './chat-message'
import { GUEST_TOOLS } from './guest-tools'

export const MAX_IMPORTED_MESSAGES = 50
export const MAX_IMPORTED_MESSAGE_CHARS = 32_000

export type ImportedMessage = {
  role: 'user' | 'assistant'
  content: string
  toolInvocations?: ToolCall[]
}

const MAX_RESULT_CHARS = 100_000
const textPartSchema = z.object({ type: z.literal('text'), text: z.string() })
const lookupPartSchema = z.object({
  type: z.templateLiteral(['tool-', z.string()]).refine(type => GUEST_TOOLS.has(type.slice(5))),
  toolCallId: z.string().min(1).max(200),
  state: z.literal('output-available'),
  input: z.record(z.string(), z.unknown()).optional(),
  output: z.unknown().refine(output => (JSON.stringify(output) ?? '').length <= MAX_RESULT_CHARS),
})

const importMessageSchema = z.object({
  role: z.enum(['user', 'assistant', 'system']),
  parts: z.array(z.unknown()).max(200),
})

export const guestImportPayloadSchema = z.object({
  chatId: z
    .string()
    .regex(/^[a-zA-Z0-9_-]{1,128}$/)
    .optional()
    .catch(undefined),
  messages: z.array(z.unknown()).min(1).max(200),
})

export function toImportedMessages(raw: unknown[]): ImportedMessage[] {
  return raw
    .flatMap(item => {
      const parsed = importMessageSchema.safeParse(item)
      if (!parsed.success || parsed.data.role === 'system') return []
      const content = parsed.data.parts
        .flatMap(part => {
          const text = textPartSchema.safeParse(part)
          return text.success ? [text.data.text] : []
        })
        .join('')
        .slice(0, MAX_IMPORTED_MESSAGE_CHARS)
      if (!content.trim()) return []
      const { role } = parsed.data
      const toolInvocations =
        role === 'user'
          ? []
          : parsed.data.parts.flatMap((part): ToolCall[] => {
              const { data } = lookupPartSchema.safeParse(part)
              if (!data) return []
              const { type, toolCallId, input: args, output: result } = data
              return [{ toolCallId, toolName: type.slice(5), args, result, state: 'result' }]
            })
      return [{ role, content, ...(toolInvocations.length && { toolInvocations }) }]
    })
    .slice(-MAX_IMPORTED_MESSAGES)
}

export function computeMessagesToAppend(
  existing: ReadonlyArray<{ role: string; content: string }>,
  incoming: ReadonlyArray<ImportedMessage>
): ImportedMessage[] {
  if (existing.length === 0) return [...incoming]
  if (incoming.length <= existing.length) return []

  const prefixMatches = existing.every((msg, idx) => {
    const candidate = incoming[idx]
    return (
      candidate !== undefined && candidate.role === msg.role && candidate.content === msg.content
    )
  })

  return prefixMatches ? incoming.slice(existing.length) : []
}
