import * as z from 'zod'
import { storedMessagesSchema } from '@/types/api/chats'
import type { Message } from '@/lib/db'
import { fromStored } from './chat-message'

export const CHAT_HISTORY_PAGE_SIZE = 100

export const toStoredMessage = ({ created_at, vote, ...message }: Message) => ({
  id: message.id,
  role: message.role,
  content: message.content,
  toolInvocations: message.toolInvocations,
  attachments: message.attachments,
  createdAt: created_at,
  metadata: vote === undefined ? undefined : { vote },
})

export const chatHistoryPageResponseSchema = z.object({
  title: z.string(),
  messages: storedMessagesSchema.transform(messages => messages.map(fromStored)),
  hasMore: z.boolean(),
})
