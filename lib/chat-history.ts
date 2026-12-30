import * as z from 'zod'
import { storedMessagesSchema } from '@/types/api/chats'
import type { Message } from '@/lib/db'

export const CHAT_HISTORY_PAGE_SIZE = 100

export const toClientMessage = (message: Message) => ({
  id: message.id,
  role: message.role,
  content: message.content,
  toolInvocations: message.toolInvocations,
  attachments: message.attachments,
  createdAt: message.created_at,
  metadata: message.vote === undefined ? undefined : { vote: message.vote },
})

export const chatHistoryPageResponseSchema = z.object({
  title: z.string(),
  messages: storedMessagesSchema,
  hasMore: z.boolean(),
})
