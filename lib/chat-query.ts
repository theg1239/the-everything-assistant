import { queryOptions } from '@tanstack/react-query'
import type { AppUIMessage } from '@/lib/chat-message'
import { chatHistoryPageResponseSchema } from '@/lib/chat-history'
import { readJson } from '@/lib/http'

type SavedChat = { title: string; messages: AppUIMessage[]; hasMore: boolean }

export const chatQuery = (id: string) =>
  queryOptions<SavedChat | null>({
    queryKey: ['chat', id],
    async queryFn({ signal }) {
      const response = await fetch(`/api/chat/${encodeURIComponent(id)}/messages`, {
        cache: 'no-store',
        signal,
      })
      if (response.status === 404) return null
      if (response.status === 401) window.location.assign('/login')
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      return readJson(response, chatHistoryPageResponseSchema)
    },
    staleTime: 30_000,
    gcTime: 30 * 60_000,
    retry: 1,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  })
