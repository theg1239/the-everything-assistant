'use client'

import { useEffect, useState } from 'react'
import * as z from 'zod'
import { Suggestions } from '@/components/suggestions'
import { readJson } from '@/lib/http'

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
          assistantMessage: lastAssistantMessage.slice(0, 4000),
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

  if (!suggestions.length) return null
  return <Suggestions className="follow-ups" items={suggestions} onPick={onSuggestionClick} />
}
