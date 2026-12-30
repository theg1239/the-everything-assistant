'use client'

import { startTransition, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import { expectPage, isChatPath, openChat, useSpaceView } from '@/lib/stores/space-view'

export function useGo() {
  const router = useRouter()
  return useCallback(
    (path: string) => {
      if (useSpaceView.getState().ready && isChatPath(path)) return openChat(path)
      if (path !== window.location.pathname) expectPage(path)
      startTransition(() => router.push(path))
    },
    [router]
  )
}
