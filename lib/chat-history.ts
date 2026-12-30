import * as z from 'zod'
import { storedMessagesSchema } from '@/types/api/chats'
import type { Message } from '@/lib/db'

// Both the transcript and model use the latest saved page. Older pages are for reading.
export const CHAT_HISTORY_PAGE_SIZE = 100

/** A persisted message as the chat page and the history endpoint hand it to the client. */
export const toClientMessage = (message: Message) => ({
  id: message.id,
  role: message.role,
  content: message.content,
  toolInvocations: message.toolInvocations,
  attachments: message.attachments,
  createdAt: message.created_at,
  metadata: message.vote === undefined ? undefined : { vote: message.vote },
})

/** `GET /api/chat/[id]/messages?before=<messageId>&limit=<n>`: oldest first. */
export const chatHistoryPageResponseSchema = z.object({
  title: z.string(),
  messages: storedMessagesSchema,
  hasMore: z.boolean(),
})
