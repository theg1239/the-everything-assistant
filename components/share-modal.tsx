'use client'

import { Bones } from '@/components/ui/pending'
import { useEffect, useState } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import { Chain, Share, X } from '@/components/icons'
import { toast } from 'sonner'
import { shareChat, stopSharing } from '@/app/actions/chats'
import type { AppUIMessage } from '@/lib/chat-message'
import { chatHistoryPageResponseSchema } from '@/lib/chat-history'
import { readJson } from '@/lib/http'
import { useLayerHistory } from './settings/controls'
import { SharePreviewCard } from './share-preview-card'

interface ShareModalProps {
  chatId: string
  onOpenChange: (open: boolean) => void
  title: string
  messages: AppUIMessage[]
  hasEarlier: boolean
}

async function readEarlier(chatId: string, oldest: string, signal: AbortSignal) {
  const pages: AppUIMessage[][] = []
  let before: string | undefined = oldest
  while (before) {
    const response: Response = await fetch(
      `/api/chat/${encodeURIComponent(chatId)}/messages?before=${encodeURIComponent(before)}`,
      { cache: 'no-store', signal }
    )
    if (!response.ok) throw Error('couldn’t load preview')
    const page = await readJson(response, chatHistoryPageResponseSchema)
    pages.push(page.messages)
    before = page.hasMore ? page.messages[0]?.id : undefined
  }
  return pages.reverse().flat()
}

export function ShareModal({
  chatId,
  onOpenChange,
  title,
  messages: open,
  hasEarlier,
}: ShareModalProps) {
  const [messages] = useState(open)
  const [earlier, setEarlier] = useState<AppUIMessage[] | undefined>(hasEarlier ? undefined : [])
  const [url, setUrl] = useState('')
  const oldest = hasEarlier ? messages[0]?.id : undefined
  useEffect(() => {
    const controller = new AbortController()
    async function prepare() {
      const [link, older] = await Promise.all([
        shareChat(chatId),
        oldest ? readEarlier(chatId, oldest, controller.signal) : [],
      ])
      if (!link.ok) throw Error(link.code)
      if (controller.signal.aborted) return
      setEarlier(older)
      setUrl(window.location.origin + '/share/' + encodeURIComponent(link.data.shareId))
    }
    prepare().catch(() => {
      if (controller.signal.aborted) return
      toast.error('couldn’t prepare this link')
      onOpenChange(false)
    })
    return () => controller.abort()
  }, [chatId, oldest, onOpenChange])

  useLayerHistory(1, () => onOpenChange(false), true)

  const [stopping, setStopping] = useState(false)
  const revoke = async () => {
    setStopping(true)
    const result = await stopSharing(chatId).catch(() => null)
    setStopping(false)
    if (!result?.ok) return void toast.error('couldn’t stop sharing')
    onOpenChange(false)
    toast.success('sharing stopped')
  }

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url)
      toast.success('link copied')
    } catch {
      toast.error('copy the link below')
    }
  }

  return (
    <Dialog.Root open onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[65] bg-black/[.47]" />
        <Dialog.Content className="space-sheet fixed inset-x-0 bottom-0 z-[70] mx-auto flex max-h-[85dvh] max-w-[30rem] flex-col gap-3 rounded-t-[26px] bg-popover px-5 pb-6 pt-4 shadow-float min-[761px]:bottom-auto min-[761px]:top-1/2 min-[761px]:-translate-y-1/2 min-[761px]:rounded-[24px]">
          <div className="flex shrink-0 items-center gap-2">
            <Dialog.Title className="min-w-0 flex-1 truncate text-lg font-semibold" title={title}>
              {title}
            </Dialog.Title>
            <Dialog.Close className="chat-icon" aria-label="close share">
              <X size={18} />
            </Dialog.Close>
          </div>
          <Dialog.Description className="shrink-0 text-sm text-muted-foreground">
            anyone with the link can see this chat. later messages stay private.
          </Dialog.Description>
          {earlier ? (
            <SharePreviewCard messages={[...earlier, ...messages]} />
          ) : (
            <Bones of="messages" widths={[62, 88, 74, 92, 58]} className="h-[50dvh] p-4" />
          )}
          <div className="flex shrink-0 items-center gap-2 rounded-2xl bg-well p-1 pl-4 shadow-press">
            <input
              readOnly
              aria-label="share link"
              className="min-h-11 min-w-0 flex-1 text-ellipsis bg-transparent outline-none focus-visible:!outline-none"
              value={url}
              placeholder="preparing the link"
              onFocus={e => e.target.select()}
            />
            <button
              className="flex min-h-11 shrink-0 items-center gap-2 rounded-xl bg-primary px-4 text-sm font-medium text-primary-foreground transition-opacity disabled:opacity-50"
              disabled={!url}
              onClick={copy}
            >
              <Chain size={16} />
              copy link
            </button>
          </div>
          <div
            className="-my-1 flex shrink-0 items-center gap-3 text-sm text-muted-foreground transition-opacity [&>*:hover]:text-foreground"
            inert={!url}
            style={{ opacity: url ? 1 : 0.5 }}
          >
            <button
              className="flex min-h-11 items-center gap-2 px-1"
              onClick={() => {
                if (!navigator.share) return void copy()
                void navigator.share({ title, url }).catch(error => {
                  if (error.name !== 'AbortError') void copy()
                })
              }}
            >
              <Share size={16} />
              share
            </button>
            <a
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 items-center px-1"
              href={`https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(url)}`}
            >
              linkedin
            </a>
            <a
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 items-center px-1"
              href={`https://www.reddit.com/submit?url=${encodeURIComponent(url)}&title=${encodeURIComponent(title)}`}
            >
              reddit
            </a>
            <button className="ml-auto min-h-11 px-1" onClick={revoke} disabled={stopping}>
              stop sharing
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
