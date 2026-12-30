'use client'

import { useRouter } from 'next/navigation'
import { useCallback, useRef } from 'react'
import { canSavePages } from '@/lib/saved-pages'
import type { PrefetchKind } from 'next/dist/client/components/router-reducer/router-reducer-types'

/** Fetches a chat, messages included, once the pointer rests on its row or the row gets focus. */
export function useChatPrefetch() {
  const router = useRouter()
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const prefetch = useCallback(
    (path: string) => {
      // The type is a const enum, which this build cannot read. Its value is this word.
      if (canSavePages()) router.prefetch(path, { kind: 'full' as PrefetchKind.FULL })
    },
    [router]
  )
  // Sweeping across the list fetches nothing.
  const rest = useCallback(
    (path: string) => {
      clearTimeout(timer.current)
      timer.current = setTimeout(() => prefetch(path), 90)
    },
    [prefetch]
  )
  const leave = useCallback(() => clearTimeout(timer.current), [])
  return { prefetch, rest, leave }
}
