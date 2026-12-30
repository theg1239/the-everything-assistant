import * as z from 'zod'

export const MAX_IMPORTED_MESSAGES = 50
export const MAX_IMPORTED_MESSAGE_CHARS = 32_000

export type ImportedMessage = { role: 'user' | 'assistant'; content: string }

const textPartSchema = z.object({ type: z.literal('text'), text: z.string() })

/**
 * Guest history comes from localStorage, i.e. it is fully client-controlled. Only
 * user/assistant text survives import: tool invocations/outputs, file parts,
 * metadata and system messages are dropped.
 */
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
      return content.trim() ? [{ role: parsed.data.role, content }] : []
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
