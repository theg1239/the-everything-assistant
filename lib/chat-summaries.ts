import { getChats } from '@/lib/db'
import type { ChatSummary } from '@/types/api/chats'

export async function listChats(
  userId: string,
  { limit, offset = 0, archived = false }: { limit: number; offset?: number; archived?: boolean }
): Promise<ChatSummary[]> {
  const chats = await getChats(userId, limit, offset, archived)
  return chats.map(chat => ({
    id: chat.id,
    title: chat.title,
    path: chat.path,
    createdAt: chat.created_at.toISOString(),
    updatedAt: chat.updated_at.toISOString(),
  }))
}
