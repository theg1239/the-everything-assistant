import { getChats } from '@/lib/db'
import type { ChatSummary } from '@/types/api/chats'

export async function listChats(
  userId: string,
  {
    limit,
    offset = 0,
    archived = false,
    words,
  }: { limit: number; offset?: number; archived?: boolean; words?: string }
): Promise<ChatSummary[]> {
  const chats = await getChats(userId, limit, offset, archived, words)
  return chats.map(chat => ({
    id: chat.id,
    title: chat.title,
    path: chat.path,
    createdAt: chat.created_at.toISOString(),
    updatedAt: chat.updated_at.toISOString(),
  }))
}
