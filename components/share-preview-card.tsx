'use client'

import { useMemo } from 'react'
import type { AppUIMessage } from '@/lib/chat-message'
import { MessageBubble } from './message-bubble'

export function SharePreviewCard({ messages }: { messages: AppUIMessage[] }) {
  const preview = useMemo(
    () =>
      messages
        .filter(message => message.role !== 'system')
        .map(message => ({
          ...message,
          parts: message.parts.filter(part => part.type !== 'file'),
          metadata: { sharedHistory: true },
        })),
    [messages]
  )

  return (
    <div
      className="min-h-0 overflow-y-auto overscroll-contain rounded-[20px] bg-card p-4"
      role="region"
      tabIndex={0}
      aria-label="shared messages"
    >
      {preview.map(message => (
        <div key={message.id} className="mb-3 last:mb-0">
          <MessageBubble message={message} isGuest />
        </div>
      ))}
    </div>
  )
}
