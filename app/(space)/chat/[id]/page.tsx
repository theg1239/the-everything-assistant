import { redirect } from 'next/navigation'
import { auth } from '@/lib/auth'
import { getChat, getMessagesPage } from '@/lib/db'
import { CHAT_HISTORY_PAGE_SIZE, toClientMessage } from '@/lib/chat-history'
import { ChatInterface } from '@/components/chat-interface'
interface ChatPageProps {
  params: Promise<{
    id: string
  }>
}

export default async function ChatPage({ params }: ChatPageProps) {
  const [session, { id }] = await Promise.all([auth(), params])

  if (!session?.user) {
    redirect('/login')
  }

  // Ownership check and the newest page of messages are independent reads: run them together.
  // Messages are only rendered once `getChat` has confirmed the chat belongs to the user. Older
  // history is fetched on demand ("show earlier messages").
  const [chat, history] = await Promise.all([
    getChat(id, session.user.id),
    getMessagesPage(id, { limit: CHAT_HISTORY_PAGE_SIZE }),
  ])

  if (!chat) {
    redirect('/')
  }
  return (
    <ChatInterface
      initialMessages={history.messages.map(toClientMessage)}
      hasEarlierMessages={history.hasMore}
      chatId={id}
      key={id}
      chatTitle={chat.title}
    />
  )
}
