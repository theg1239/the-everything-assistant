'use client'

import { useCallback, useRef } from 'react'
import { useRouter } from 'next/navigation'
import { useQueryClient } from '@tanstack/react-query'
import type { PrefetchKind } from 'next/dist/client/components/router-reducer/router-reducer-types'
import { chatQuery } from '@/lib/chat-query'
import { canSavePages } from '@/lib/saved-pages'

export function useChatPrefetch() {
  const router = useRouter()
  const queryClient = useQueryClient()
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const prefetch = useCallback(
    (path: string) => {
      const id = path.match(/^\/chat\/([^/]+)$/)?.[1]
      if (id) void queryClient.prefetchQuery(chatQuery(decodeURIComponent(id)))
      else if (path !== '/' && canSavePages())
        router.prefetch(path, { kind: 'full' as PrefetchKind.FULL })
    },
    [router, queryClient]
  )
  const rest = useCallback(
    (path: string) => {
      clearTimeout(timer.current)
      timer.current = setTimeout(() => prefetch(path), 60)
    },
    [prefetch]
  )
  const leave = useCallback(() => clearTimeout(timer.current), [])
  return { prefetch, rest, leave }
}
