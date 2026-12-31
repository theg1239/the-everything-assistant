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
}

async function snapshot(chatId: string, signal: AbortSignal) {
  const result = await shareChat(chatId)
  if (!result.ok) throw Error(result.code)
  const url = new URL('/share/' + encodeURIComponent(result.data.shareId), window.location.origin)
    .href
  const pages: AppUIMessage[][] = []
  let before = ''
  do {
    const response = await fetch('/api/chat/' + encodeURIComponent(chatId) + '/messages' + before, {
      cache: 'no-store',
      signal,
    })
    if (!response.ok) throw Error('couldn’t load preview')
    const page = await readJson(response, chatHistoryPageResponseSchema)
    pages.push(page.messages)
    before =
      page.hasMore && page.messages[0] ? '?before=' + encodeURIComponent(page.messages[0].id) : ''
  } while (before)
  return { url, messages: pages.reverse().flat() }
}

export function ShareModal({ chatId, onOpenChange, title }: ShareModalProps) {
  const [share, setShare] = useState<Awaited<ReturnType<typeof snapshot>>>()
  useEffect(() => {
    const controller = new AbortController()
    snapshot(chatId, controller.signal).then(setShare, () => {
      if (controller.signal.aborted) return
      toast.error('couldn’t prepare this link')
      onOpenChange(false)
    })
    return () => controller.abort()
  }, [chatId, onOpenChange])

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
    if (!share) return
    try {
      await navigator.clipboard.writeText(share.url)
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
          {share ? (
            <>
              <SharePreviewCard messages={share.messages} />
              <input
                readOnly
                aria-label="share link"
                className="min-h-11 w-full shrink-0 rounded-[10px] bg-well px-3 shadow-press"
                value={share.url}
                onFocus={e => e.target.select()}
              />
              <div className="flex shrink-0 flex-wrap items-center gap-2 text-sm">
                <button
                  className="flex min-h-11 items-center gap-2 rounded-xl bg-primary px-3 text-primary-foreground"
                  onClick={copy}
                >
                  <Chain size={16} />
                  copy link
                </button>
                <button
                  className="flex min-h-11 items-center gap-2 px-2"
                  onClick={() => {
                    if (!navigator.share) return void copy()
                    void navigator.share({ title, url: share.url }).catch(error => {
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
                  href={`https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(share.url)}`}
                >
                  linkedin
                </a>
                <a
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-11 items-center px-1"
                  href={`https://www.reddit.com/submit?url=${encodeURIComponent(share.url)}&title=${encodeURIComponent(title)}`}
                >
                  reddit
                </a>
                <button className="min-h-11 px-1" onClick={revoke} disabled={stopping}>
                  stop sharing
                </button>
              </div>
            </>
          ) : (
            <Bones of="link" widths={[92, 58]} className="py-4" />
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
