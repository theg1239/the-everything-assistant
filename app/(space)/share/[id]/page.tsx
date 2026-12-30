import { cache } from 'react'
import type { Metadata } from 'next'
import { generateUUID } from '@/lib/utils'
import { linkPreview } from '@/lib/link-preview'
import { notFound } from 'next/navigation'
import { getChatShareWithMessages } from '@/lib/db'
import type { LegacyMessage } from '@/lib/ai-message-conversion'
import { ChatInterface } from '@/components/chat-interface'

interface SharePageProps {
  params: Promise<{ id: string }>
}

const getShared = cache(getChatShareWithMessages)

/** Anyone with the link can read a shared chat, but it stays out of search results. */
export async function generateMetadata({ params }: SharePageProps): Promise<Metadata> {
  const shared = await getShared((await params).id)
  return {
    ...linkPreview('chat', {
      title: shared?.share.title || shared?.chat.title || 'shared chat',
      description: 'a chat from the everything assistant.',
    }),
    robots: { index: false },
  }
}

export default async function SharePage({ params }: SharePageProps) {
  const { id } = await params
  const shared = await getShared(id)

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
