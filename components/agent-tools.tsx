'use client'

import { useEffect } from 'react'
import { useSession } from 'next-auth/react'
import { useFlags } from '@/contexts/flags-context'

export function AgentTools() {
  const { agentTools } = useFlags()
  const userId = useSession().data?.user?.id
  const offered = agentTools && !!userId

  useEffect(() => {
    const browser = window.toolManager ?? document.modelContext
    if (!offered || !browser) return undefined
    const offer = new AbortController()
    const ready = import('@/lib/browser-agent')
      .then(({ offerTools }) => offerTools(offer.signal))
      .catch((error: unknown) => {
        if (offer.signal.aborted) return
        offer.abort()
        console.warn('could not offer tools to the browser', error)
      })
    browser.waitForToolsUntil?.(ready)
    return () => offer.abort()
  }, [offered, userId])

  return null
}
