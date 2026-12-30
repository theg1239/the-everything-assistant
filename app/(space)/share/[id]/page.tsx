import { generateUUID } from '@/lib/utils'
import { notFound } from 'next/navigation'
import { getChatShareWithMessages } from '@/lib/db'
import type { LegacyMessage } from '@/lib/ai-message-conversion'
import { ChatInterface } from '@/components/chat-interface'

interface SharePageProps {
  params: Promise<{ id: string }>
}

export default async function SharePage({ params }: SharePageProps) {
  const { id } = await params
  const shared = await getChatShareWithMessages(id)

  if (!shared) {
    notFound()
  }

  const title = shared.share.title || shared.chat.title || 'shared chat'
  const messages: LegacyMessage[] = shared.messages
    .filter(msg => msg.role !== 'system')
    .map(msg => ({
      id: msg.id,
      role: msg.role,
      content: msg.content,
      toolInvocations: msg.toolInvocations,
      // No source chat id: it would be rendered into the public page payload.
      metadata: { sharedHistory: true, shareId: id },
      createdAt: msg.created_at,
    }))

  return (
    <ChatInterface
      key={id}
      shareId={id}
      initialMessages={messages}
      chatId={generateUUID()}
      chatTitle={title}
    />
  )
}
