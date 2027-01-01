import { redirect } from 'next/navigation'
import { auth } from '@/lib/auth'
import { getChat, getMessagesPage } from '@/lib/db'
import { CHAT_HISTORY_PAGE_SIZE, toStoredMessage } from '@/lib/chat-history'
import { fromStored } from '@/lib/chat-message'
import { withCurrentCards } from '@/lib/vtop-task'
import { ChatInterface } from '@/components/chat-interface'

export const metadata = { robots: { index: false } }

interface ChatPageProps {
  params: Promise<{
    id: string
  }>
}

async function ownChat(id: string) {
  const session = await auth()
  if (!session?.user) redirect('/login')
  const userId = session.user.id
  return { userId, chat: await getChat(id, userId) }
}

export default async function ChatPage({ params }: ChatPageProps) {
  const { id } = await params
  const [{ userId, chat }, history] = await Promise.all([
    ownChat(id),
    getMessagesPage(id, { limit: CHAT_HISTORY_PAGE_SIZE }),
  ])
  if (!chat) redirect('/')
  const messages = await withCurrentCards(userId, history.messages)
  return (
    <ChatInterface
      initialMessages={messages.map(message => fromStored(toStoredMessage(message)))}
      hasEarlierMessages={history.hasMore}
      chatId={id}
      key={id}
      chatTitle={chat.title}
    />
  )
}
