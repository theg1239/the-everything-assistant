'use client'

import { useEffect, useState } from 'react'
import { X } from '@/components/icons'
import * as z from 'zod'
import { readJson } from '@/lib/http'

const suggestionsResponseSchema = z.object({ suggestions: z.array(z.string()) })

interface FollowUpSuggestionsProps {
  lastAssistantMessage: string
  lastUserMessage: string
  conversationHistory?: { role: 'user' | 'assistant'; content: string }[]
  onSuggestionClick: (suggestion: string) => void
  onDismiss: () => void
}

export function FollowUpSuggestions({
  lastAssistantMessage,
  lastUserMessage,
  conversationHistory,
  onSuggestionClick,
  onDismiss,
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
  }, [lastAssistantMessage, lastUserMessage, conversationHistory])

  if (!suggestions.length) return null
  return (
    <div className="flex flex-wrap items-center gap-2">
      {suggestions.map((suggestion, index) => (
        <span key={index} className="flex max-w-full items-center">
          <button
            className="min-h-11 min-w-0 rounded-full border border-edge px-3 text-left text-[.8125rem] hover:bg-secondary"
            onClick={() => onSuggestionClick(suggestion)}
          >
            {suggestion}
          </button>
          {index === suggestions.length - 1 && (
            <button className="chat-icon" onClick={onDismiss} aria-label="dismiss suggestions">
              <X size={16} />
            </button>
          )}
        </span>
      ))}
    </div>
  )
}
