'use client'

import { useEffect, useEffectEvent, type ReactNode } from 'react'
import dynamic from 'next/dynamic'
import { usePathname } from 'next/navigation'
import { useSession } from 'next-auth/react'
import { useQueryClient } from '@tanstack/react-query'
import { warmChatMarkdown } from '@/components/chat-markdown'
import { NoticeStrip } from '@/components/notice-strip'
import { PagePending } from '@/components/page-pending'
import { Tutorial } from '@/components/tutorial'
import { useSidebar } from '@/contexts/sidebar-context'
import { chatQuery } from '@/lib/chat-query'
import { forgetSavedPages } from '@/lib/saved-pages'
import { arrive, isChatPath, useSpaceView } from '@/lib/stores/space-view'
import { cn } from '@/lib/utils'

const loadOwnChat = () => import('@/components/own-chat').then(mod => mod.OwnChat)
const OwnChat = dynamic(loadOwnChat)
const APP_NAME = 'the everything assistant'
const WARM_CHATS = 3
const pending: Record<string, string> = {
  '/hub': 'study hub',
  '/planner': 'course planner',
  '/mgmt': 'control room',
}

function useWarmChats(on: boolean) {
  const queryClient = useQueryClient()
  const { chats, chatsLoaded } = useSidebar()
  const ready = on && chatsLoaded
  useEffect(() => {
    if (!on) return
    void loadOwnChat().catch(() => {})
    warmChatMarkdown()
  }, [on])
  const warm = useEffectEvent(async () => {
    for (const { id } of chats.slice(0, WARM_CHATS)) await queryClient.prefetchQuery(chatQuery(id))
  })
  useEffect(() => {
    if (!ready) return
    const timer = setTimeout(() => void warm(), 700)
    return () => clearTimeout(timer)
  }, [ready])
}

function useOwnTitle(drawn: boolean) {
  useEffect(() => {
    if (!drawn) return
    const before = document.title
    document.title = APP_NAME
    return () => {
      if (document.title === APP_NAME) document.title = before
    }
  }, [drawn])
}

export function Space({ children }: { children: ReactNode }) {
  const { data: session } = useSession()
  const { isOpen } = useSidebar()
  const framed = !!session?.user
  const path = usePathname()
  const served = useSpaceView(view => view.served)
  const next = useSpaceView(view => (view.waiting ? view.next : null))
  const waitingFor = next && next !== path ? pending[next] : undefined
  const own = framed && isChatPath(path) && served !== true && served !== path
  useWarmChats(framed)
  useOwnTitle(own && !waitingFor)
  useEffect(() => {
    useSpaceView.setState({ ready: framed })
    return () => useSpaceView.setState({ ready: false })
  }, [framed])
  useEffect(() => {
    arrive()
    forgetSavedPages()
  }, [path])
  return (
    <main
      id="main-content"
      className={cn('chat-floor', framed && 'framed', framed && isOpen && 'history-open')}
    >
      <div className="chat-panel">
        <NoticeStrip />
        {waitingFor ? <PagePending title={waitingFor} /> : own ? <OwnChat path={path} /> : children}
      </div>
      {framed && <Tutorial />}
    </main>
  )
}
