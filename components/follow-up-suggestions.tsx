'use client'

import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import * as z from 'zod'
import { Suggestions } from '@/components/suggestions'
import { readJson } from '@/lib/http'
import { still } from '@/lib/motion'
import { findScrollParent } from '@/lib/scroll-parent'

const suggestionsResponseSchema = z.object({ suggestions: z.array(z.string()) })

interface FollowUpSuggestionsProps {
  lastAssistantMessage: string
  shown: string
  lastUserMessage: string
  conversationHistory?: { role: 'user' | 'assistant'; content: string }[]
  onSuggestionClick: (suggestion: string) => void
}

export function FollowUpSuggestions({
  lastAssistantMessage,
  shown,
  lastUserMessage,
  conversationHistory,
  onSuggestionClick,
}: FollowUpSuggestionsProps) {
  const [suggestions, setSuggestions] = useState<string[]>([])
  useEffect(() => {
    const controller = new AbortController()
    async function load() {
      const response = await fetch('/api/suggestions', {
        method: 'POST',
        signal: controller.signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          assistantMessage:
            lastAssistantMessage.length > 7500
              ? lastAssistantMessage.slice(0, 7500) +
                ' [the student saw the whole answer, only this copy is cut]'
              : lastAssistantMessage,
          shown,
          userMessage: lastUserMessage.slice(0, 4000),
          conversationHistory: conversationHistory?.slice(-6).map(m => ({
            role: m.role,
            content: m.content.slice(0, 500),
          })),
        }),
      })
      if (!response.ok) return
      const result = await readJson(response, suggestionsResponseSchema)
      if (!controller.signal.aborted) setSuggestions(result.suggestions)
    }
    void load().catch(() => setSuggestions([]))
    return () => controller.abort()
  }, [lastAssistantMessage, shown, lastUserMessage, conversationHistory])

  const row = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const box = row.current
    const view = findScrollParent(box)
    if (!box || !view) return
    const hidden = view.scrollHeight - view.clientHeight - view.scrollTop
    const question = view.querySelector('[data-latest]')?.getBoundingClientRect().top ?? -1
    const above = question - view.getBoundingClientRect().top
    const losesQuestion = above >= 0 && hidden > above
    if (hidden > 0 && hidden <= box.offsetHeight + 48 && !losesQuestion)
      view.scrollBy({ top: hidden, behavior: still() ? 'auto' : 'smooth' })
  }, [suggestions])

  if (!suggestions.length) return null
  return (
    <Suggestions ref={row} className="follow-ups" items={suggestions} onPick={onSuggestionClick} />
  )
}
