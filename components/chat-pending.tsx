'use client'

import { usePathname } from 'next/navigation'
import { Page, PageBar } from '@/components/space'
import { Bones } from '@/components/ui/pending'
import { useSidebar } from '@/contexts/sidebar-context'

/** The chat's own layout while its messages load. The sidebar already knows its title. */
export function ChatPending() {
  const path = usePathname()
  const { chats } = useSidebar()
  return (
    <Page>
      <PageBar
        title={chats.find(chat => chat.path === path)?.title ?? <span className="flex-1" />}
      />
      <div className="chat-scroll">
        <div className="chat-thread">
          <Bones of="chat" widths={[38, 92, 84, 61]} className="bones-chat" />
        </div>
      </div>
      <div className="chat-compose">
        <div className="chat-form" aria-hidden>
          <div className="space-composer h-[7.25rem]">
            <span className="block px-2 py-2.5 text-muted-foreground">ask anything...</span>
          </div>
        </div>
      </div>
    </Page>
  )
}
