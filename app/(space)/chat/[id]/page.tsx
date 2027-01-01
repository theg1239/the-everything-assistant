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

async function ownChat(id: string) {
  const session = await auth()
  if (!session?.user) redirect('/login')
  return getChat(id, session.user.id)
}

export default async function ChatPage({ params }: ChatPageProps) {
  const { id } = await params
  const [chat, history] = await Promise.all([
    ownChat(id),
    getMessagesPage(id, { limit: CHAT_HISTORY_PAGE_SIZE }),
  ])
  if (!chat) redirect('/')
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
