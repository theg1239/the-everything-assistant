'use client'

import { useId, useState } from 'react'
import { usePathname } from 'next/navigation'
import { Share } from '@/components/icons'
import { MultimodalInput } from '@/components/multimodal-input'
import { Page, PageBar } from '@/components/space'
import { Bones } from '@/components/ui/pending'
import { useFlags } from '@/contexts/flags-context'
import { useSidebar } from '@/contexts/sidebar-context'
import { useChatStore } from '@/hooks/use-chat-store'
import { useGo } from '@/hooks/use-go'
import { createChatInputStore } from '@/lib/stores/chat-input-store'

const nothing = () => {}

/** Only the messages are missing. The title comes from the sidebar and the composer is the real one. */
export function ChatPending() {
  const path = usePathname()
  const { chats } = useSidebar()
  const [inputStore] = useState(() => createChatInputStore())
  const id = useId()
  const go = useGo()
  const flags = useFlags()
  const thinkHarder = useChatStore(state => state.thinkHarder)
  return (
    <Page>
      <PageBar
        title={chats.find(chat => chat.path === path)?.title ?? <span className="flex-1" />}
        onNewChat={() => go('/')}
      >
        <button inert aria-label="share chat">
          <Share size={18} />
        </button>
      </PageBar>
      <div className="chat-scroll">
        <div className="chat-thread">
          <Bones of="chat" widths={[38, 92, 84, 61]} className="bones-chat" />
        </div>
      </div>
      <div className="chat-compose" inert>
        <MultimodalInput
          inChat
          isSignedIn
          autoFocus={false}
          inputId={id}
          inputStore={inputStore}
          thinkHarder={thinkHarder}
          handleSubmit={nothing}
          stop={nothing}
          isLoading={false}
          showAttachments={flags.uploads}
          onThinkHarderChange={flags.thinkHarder ? nothing : undefined}
        />
      </div>
    </Page>
  )
}
