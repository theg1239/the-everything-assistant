'use client'

import { useMemo } from 'react'
import {
  legacyMessagesToUiMessages,
  uiMessagesToLegacyMessages,
  type LegacyMessage,
} from '@/lib/ai-message-conversion'
import { MessageBubble } from './message-bubble'

export function SharePreviewCard({ messages }: { messages: LegacyMessage[] }) {
  const preview = useMemo(
    () =>
      uiMessagesToLegacyMessages(
        legacyMessagesToUiMessages(
          messages
            .filter(message => message.role !== 'system')
            .map(message => ({
              ...message,
              attachments: undefined,
              metadata: { sharedHistory: true },
            }))
        )
      ),
    [messages]
  )

  return (
    <div
      className="min-h-0 overflow-y-auto overscroll-contain rounded-[20px] bg-card p-4"
      data-allow-touch-scroll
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
