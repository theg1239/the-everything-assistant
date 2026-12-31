import { useEffect, useState } from 'react'
import { readJson } from '@/lib/http'
import { chatSummariesResponseSchema, type ChatSummary } from '@/types/api/chats'

export function useChatSearch(term: string, known?: readonly unknown[]) {
  const [found, setFound] = useState<{ term: string; chats: ChatSummary[] }>()
  useEffect(() => {
    if (term.length < 2) return
    const controller = new AbortController()
    const timer = setTimeout(async () => {
      try {
        const response = await fetch(`/api/chats?limit=50&q=${encodeURIComponent(term)}`, {
          signal: controller.signal,
        })
        const chats = response.ok ? await readJson(response, chatSummariesResponseSchema) : []
        if (!controller.signal.aborted) setFound({ term, chats })
      } catch {
        if (!controller.signal.aborted) setFound({ term, chats: [] })
      }
    }, 220)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [term, known])
  const current = found?.term === term
  return { found: current ? found.chats : [], searching: term.length > 1 && !current }
}
