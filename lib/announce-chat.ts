import type { ChatSummary } from '@/types/api/chats'

export function announceChat(chat: Pick<ChatSummary, 'id' | 'title' | 'path'>) {
  const now = new Date().toISOString()
  window.dispatchEvent(
    new CustomEvent('newChatCreated', { detail: { ...chat, createdAt: now, updatedAt: now } })
  )
}
