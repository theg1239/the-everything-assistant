'use client'

import { LoaderCircle } from 'lucide-react'
import type { LegacyMessage } from '@/lib/ai-message-conversion'

type IndicatorMessage = Pick<LegacyMessage, 'role' | 'content' | 'toolInvocations' | 'parts'>
interface DynamicLoadingIndicatorProps {
  messages: IndicatorMessage[]
  isLoading: boolean
  showForFirstMessage?: boolean
  className?: string
  retryCount?: number
  isAssistantStreaming?: boolean
}

export function DynamicLoadingIndicator({
  messages,
  isLoading,
  className,
  isAssistantStreaming,
  retryCount,
}: DynamicLoadingIndicatorProps) {
  if (!isLoading) return null
  const last = messages.at(-1)
  if (
    last?.role === 'assistant' &&
    isAssistantStreaming &&
    (last.content || last.parts?.length || last.toolInvocations?.length)
  )
    return null
  return (
    <div role="status" className={className}>
      <span className="flex min-h-11 items-center gap-2 text-sm text-muted-foreground">
        <LoaderCircle size={17} aria-hidden className="motion-safe:animate-spin" />
        {retryCount ? 'trying again' : 'working'}
      </span>
    </div>
  )
}
