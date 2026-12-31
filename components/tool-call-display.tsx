'use client'

import { memo, useMemo } from 'react'
import type { ToolCall } from '@/lib/chat-message'
import { ArtifactDisplay, type ArtifactDisplayProps } from './artifact-display'
import { cardsOf } from './artifacts/cards'

type Props = Omit<ArtifactDisplayProps, 'result' | 'title'> & {
  toolCalls: ToolCall[]
  answered?: boolean
}

export const ToolCallDisplay = memo(function ToolCallDisplay({
  toolCalls,
  answered = false,
  ...actions
}: Props) {
  const cards = useMemo(() => cardsOf(toolCalls, answered), [toolCalls, answered])
  return cards.map(({ key, result, title }) => (
    <ArtifactDisplay key={key} result={result} title={title} {...actions} />
  ))
})
