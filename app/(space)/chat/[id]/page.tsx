import { redirect } from 'next/navigation'
import { auth } from '@/lib/auth'
import { getChat, getMessagesPage } from '@/lib/db'
import { CHAT_HISTORY_PAGE_SIZE, toStoredMessage } from '@/lib/chat-history'
import { fromStored } from '@/lib/chat-message'
import { ChatInterface } from '@/components/chat-interface'

export const metadata = { robots: { index: false } }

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

  const [chat, history] = await Promise.all([
    getChat(id, session.user.id),
    getMessagesPage(id, { limit: CHAT_HISTORY_PAGE_SIZE }),
  ])

  if (!chat) {
    redirect('/')
  }
  return (
    <ChatInterface
      initialMessages={history.messages.map(message => fromStored(toStoredMessage(message)))}
      hasEarlierMessages={history.hasMore}
      chatId={id}
      key={id}
      chatTitle={chat.title}
    />
  )
}
