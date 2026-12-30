'use client'

import { ViewTransition, type ReactNode } from 'react'
import { useSession } from 'next-auth/react'
import { Compose, Panel as PanelIcon, Search } from '@/components/icons'
import { MusicMark } from '@/components/music/music-row'
import { Tutorial } from '@/components/tutorial'
import { useSidebar } from '@/contexts/sidebar-context'
import { cn } from '@/lib/utils'

/** The dark floor and the raised panel. It stays put while the pages inside it change. */
export function Space({ children }: { children: ReactNode }) {
  const { data: session } = useSession()
  const { isOpen } = useSidebar()
  const framed = !!session?.user
  return (
    <main
      id="main-content"
      className={cn('chat-floor', framed && 'framed', framed && isOpen && 'history-open')}
    >
      <div className="chat-panel">{children}</div>
      {framed && <Tutorial />}
    </main>
  )
}

/** One page inside the panel. It rises in as the previous one leaves. */
export function Page({ children, ...props }: { children: ReactNode; 'data-study'?: boolean }) {
  return (
    <ViewTransition default="none" enter="page-in" exit="page-out">
      <div className="space-page" {...props}>
        {children}
      </div>
    </ViewTransition>
  )
}

export function PageBar({
  title,
  onNewChat,
  busy = false,
  children,
}: {
  title?: ReactNode
  onNewChat?: () => void
  /** Holds the new chat button in place while it cannot be used. */
  busy?: boolean
  children?: ReactNode
}) {
  const { data: session } = useSession()
  const { isOpen, toggle } = useSidebar()
  const signedIn = !!session?.user
  return (
    <div className="chat-bar">
      {signedIn && (
        <button aria-label={isOpen ? 'close sidebar' : 'open sidebar'} onClick={toggle}>
          <PanelIcon size={19} />
        </button>
      )}
      {signedIn && !isOpen && (
        <button
          className="desktop-control"
          aria-label="search chats"
          onClick={() => {
            toggle()
            window.dispatchEvent(new Event('focusChatSearch'))
          }}
        >
          <Search size={18} />
        </button>
      )}
      {onNewChat && (!signedIn || !isOpen) && (
        <button className="new-chat" aria-label="new chat" disabled={busy} onClick={onNewChat}>
          <Compose size={18} />
        </button>
      )}
      {signedIn && <MusicMark />}
      {typeof title === 'string' ? <h1 title={title}>{title}</h1> : title}
      {children}
    </div>
  )
}
