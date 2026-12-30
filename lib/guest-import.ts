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
  chatId: z.string().max(128).optional().catch(undefined),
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

/**
 * Computes which messages still need to be appended so repeated imports of the
 * same guest `chatId` are strictly idempotent:
 * - If the chat is empty: append all incoming messages.
 * - If existing messages match a prefix of incoming: append only the new suffix
 *   (so retrying after adding a follow-up message never duplicates earlier turns).
 * - Otherwise (existing messages already populated, exact match or diverged):
 *   append nothing so retries never create duplicate messages.
 */
export function computeMessagesToAppend(
  existing: ReadonlyArray<ImportedMessage>,
  incoming: ReadonlyArray<ImportedMessage>
): ImportedMessage[] {
  if (existing.length === 0) return [...incoming]
  if (incoming.length <= existing.length) return []

  const prefixMatches = existing.every((msg, idx) => {
    const candidate = incoming[idx]
    return candidate !== undefined && candidate.role === msg.role && candidate.content === msg.content
  })

  return prefixMatches ? incoming.slice(existing.length) : []
}

export interface GuestImportChatRecord {
  id: string
  path: string | null
}

export interface GuestImportDeps {
  getChat(chatId: string, userId: string): Promise<GuestImportChatRecord | null>
  getExistingMessages(chatId: string): Promise<ImportedMessage[]>
  createChat(
    userId: string,
    title: string,
    path: string,
    id: string
  ): Promise<GuestImportChatRecord>
  saveMessagesInOrder(chatId: string, messages: ReadonlyArray<ImportedMessage>): Promise<void>
  generateId: () => string
  extractTitle: (content: string) => string
}

export interface GuestImportServerResult {
  chatId: string
  path: string
  alreadyImported: boolean
  appendedCount: number
}

export async function runIdempotentGuestImport(
  deps: GuestImportDeps,
  params: { userId: string; preferredChatId?: string; messages: ImportedMessage[] }
): Promise<GuestImportServerResult> {
  const { userId, messages } = params
  const preferredId =
    params.preferredChatId && params.preferredChatId.trim().length > 0
      ? params.preferredChatId.trim()
      : deps.generateId()

  const firstUserMessage = messages.find(m => m.role === 'user') ?? messages[0]
  const fallbackTitle = deps.extractTitle(firstUserMessage?.content || 'New Chat')

  let chat = await deps.getChat(preferredId, userId)
  let existed = Boolean(chat)

  if (!chat) {
    try {
      chat = await deps.createChat(userId, fallbackTitle, `/chat/${preferredId}`, preferredId)
    } catch {
      // A concurrent retry for the same user may have just created `preferredId`.
      // Check ownership before falling back to a new id so concurrent retries stay idempotent.
      const raced = await deps.getChat(preferredId, userId)
      if (raced) {
        chat = raced
        existed = true
      } else {
        const freshId = deps.generateId()
        chat = await deps.createChat(userId, fallbackTitle, `/chat/${freshId}`, freshId)
      }
    }
  }

  const existingMessages = existed ? await deps.getExistingMessages(chat.id) : []
  const toAppend = computeMessagesToAppend(existingMessages, messages)

  if (toAppend.length > 0) {
    await deps.saveMessagesInOrder(chat.id, toAppend)
  }

  return {
    chatId: chat.id,
    path: chat.path || `/chat/${chat.id}`,
    alreadyImported: existed && toAppend.length === 0,
    appendedCount: toAppend.length,
  }
}
