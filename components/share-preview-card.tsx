import { hasAnswerTag } from '@/lib/answers/detect'
import type { LegacyMessage } from '@/lib/ai-message-conversion'
import { answerText } from '@/lib/answers/parse'
import { cn } from '@/lib/utils'
import { ChatMarkdown } from '@/components/chat-markdown'

/** The exact messages a reader of the link will see. */
export const sharedMessages = (messages: LegacyMessage[]) =>
  messages.filter(message => message.role !== 'system' && message.content?.trim())

const ellipsize = (value: string | undefined, limit = 360) => {
  if (!value) return ''
  const trimmed = value.trim()
  return trimmed.length > limit ? `${trimmed.slice(0, limit)}…` : trimmed
}

export const deriveSharePreview = (messages: LegacyMessage[]) => {
  const firstUser = messages.find(msg => msg.role === 'user' && msg.content?.trim())

  return {
    question: ellipsize(firstUser?.content, 320),
  }
}

interface SharePreviewCardProps {
  title: string
  messages: LegacyMessage[]
  className?: string
  hideTitle?: boolean
}

export function SharePreviewCard({ title, messages, className, hideTitle }: SharePreviewCardProps) {
  return (
    <div
      className={cn(
        'rounded-xl border border-border bg-card text-card-foreground',
        className
      )}
    >
      {!hideTitle && (
        <div className="px-6 pt-6 pb-3 text-center">
          <p className="text-2xl font-semibold tracking-tight">{title || 'Shared chat'}</p>
        </div>
      )}
      <div className="max-h-[40vh] divide-y divide-border overflow-y-auto px-6">
        {sharedMessages(messages).map((message, index) => (
          <div
            key={message.id ?? index}
            className={cn('py-3', message.role === 'user' && 'font-medium')}
          >
            {message.role === 'assistant' && hasAnswerTag(message.content) ? (
              <p className="whitespace-pre-wrap break-words">{answerText(message.content)}</p>
            ) : (
              <ChatMarkdown id={`share-preview-${index}`} content={message.content ?? ''} />
            )}
          </div>
        ))}
      </div>
    </div>
  )
}
