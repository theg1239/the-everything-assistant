'use client'

import { useEffect, useMemo, useState, type SVGProps } from 'react'
import { Drawer } from 'vaul'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { SharePreviewCard, deriveSharePreview } from '@/components/share-preview-card'
import { useMediaQuery } from '@/hooks/use-media-query'
import { Link2, Loader2, Share2, Send } from 'lucide-react'
import { toast } from 'sonner'
import { shareChat } from '@/app/actions/chats'
import type { LegacyMessage } from '@/lib/ai-message-conversion'

interface ShareModalProps {
  chatId: string
  open: boolean
  onOpenChange: (open: boolean) => void
  title?: string
  previewMessages?: LegacyMessage[]
}

function ShareContent({
  title,
  shareUrl,
  isLoading,
  onCopy,
  onNativeShare,
  onLinkedIn,
  onReddit,
  previewMessages,
  isMobile,
}: {
  title?: string
  shareUrl: string
  isLoading: boolean
  onCopy: () => void
  onNativeShare: () => void
  onLinkedIn: () => void
  onReddit: () => void
  previewMessages: LegacyMessage[]
  isMobile?: boolean
}) {
  return (
    <div className="space-y-5">
      <div className="text-center space-y-2">
        <DialogTitle className="text-2xl font-semibold tracking-tight">{title || 'Share chat'}</DialogTitle>
      </div>

      <div className={isMobile ? 'max-h-[30vh] overflow-y-auto' : ''}>
        <SharePreviewCard title={title || 'Shared chat'} messages={previewMessages} hideTitle />
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Button
          variant="secondary"
          className="w-full justify-center"
          onClick={onCopy}
          disabled={!shareUrl || isLoading}
        >
          {isLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Link2 className="h-4 w-4" />}
          {isLoading ? 'preparing…' : 'copy link'}
        </Button>
        <Button
          variant="ghost"
          className="w-full justify-center"
          onClick={onNativeShare}
          disabled={!shareUrl || isLoading}
        >
          <Share2 className="h-4 w-4" />
          share
        </Button>
        <Button
          variant="ghost"
          className="w-full justify-center"
          onClick={onLinkedIn}
          disabled={!shareUrl || isLoading}
        >
          <LinkedInIcon className="h-4 w-4" />
          linkedin
        </Button>
        <Button
          variant="ghost"
          className="w-full justify-center"
          onClick={onReddit}
          disabled={!shareUrl || isLoading}
        >
          <Send className="h-4 w-4" />
          reddit
        </Button>
      </div>

      {shareUrl && (
        <div className="rounded-xl border border-white/10 bg-muted/30 px-4 py-3 text-xs text-muted-foreground break-all">
          {shareUrl}
        </div>
      )}
    </div>
  )
}

export function ShareModal({
  chatId,
  open,
  onOpenChange,
  title,
  previewMessages = [],
}: ShareModalProps) {
  const [shareUrl, setShareUrl] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [lastFetchedChatId, setLastFetchedChatId] = useState<string | null>(null)
  const isMobile = useMediaQuery('(max-width: 768px)')

  useEffect(() => {
    setShareUrl('')
    setLastFetchedChatId(null)
  }, [chatId])

  const preview = useMemo(() => deriveSharePreview(previewMessages), [previewMessages])

  useEffect(() => {
    if (!open) return
    if (!chatId) {
      toast.error('chat is still spinning up—try again after the first reply.')
      onOpenChange(false)
      return
    }
    if (lastFetchedChatId === chatId && shareUrl) return

    let cancelled = false
    const createShare = async () => {
      try {
        setIsLoading(true)
        const result = await shareChat(chatId)
        if (cancelled) return
        if (!result.ok) {
          if (result.code === 'unauthorized') {
            toast.error('sign in to share this chat.')
            onOpenChange(false)
            return
          }
          throw new Error(result.code)
        }
        const origin = process.env.NEXT_PUBLIC_BASE_URL || window.location.origin
        setShareUrl(new URL(`/share/${encodeURIComponent(result.data.shareId)}`, origin).href)
        setLastFetchedChatId(chatId)
      } catch (error) {
        if (cancelled) return
        console.error('failed to create share link', error)
        toast.error('could not generate a share link. please try again.')
      } finally {
        if (!cancelled) setIsLoading(false)
      }
    }

    void createShare()
    return () => { cancelled = true }
  }, [open, chatId, lastFetchedChatId, shareUrl, onOpenChange])

  const handleCopy = async () => {
    if (!shareUrl) return
    try {
      await navigator.clipboard.writeText(shareUrl)
      toast.success('link copied')
    } catch {
      toast.error('could not copy—please copy manually')
    }
  }

  const handleNativeShare = async () => {
    if (!shareUrl) return
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: title || 'shared chat',
          text: preview.question || 'Check out this conversation',
          url: shareUrl,
        })
        return
      } catch {
        // fallback to copy
      }
    }
    handleCopy()
  }

  const handleLinkedIn = () => {
    if (!shareUrl) return
    const url = `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(shareUrl)}`
    window.open(url, '_blank', 'noopener,noreferrer')
  }

  const handleReddit = () => {
    if (!shareUrl) return
    const url = `https://www.reddit.com/submit?url=${encodeURIComponent(shareUrl)}&title=${encodeURIComponent(title || 'Shared chat')}`
    window.open(url, '_blank', 'noopener,noreferrer')
  }

  const content = (
    <ShareContent
      title={title}
      shareUrl={shareUrl}
      isLoading={isLoading}
      onCopy={handleCopy}
      onNativeShare={handleNativeShare}
      onLinkedIn={handleLinkedIn}
      onReddit={handleReddit}
      previewMessages={previewMessages}
      isMobile={isMobile}
    />
  )

  if (isMobile) {
    return (
      <Drawer.Root open={open} onOpenChange={onOpenChange}>
        <Drawer.Portal>
          <Drawer.Overlay className="fixed inset-0 bg-black/70 backdrop-blur-sm" />
          <Drawer.Content
            aria-label="Share chat"
            className="fixed inset-x-0 bottom-0 z-[70] max-h-[85vh] rounded-t-3xl border border-border/50 bg-background/95 p-5 shadow-2xl"
          >
            <div className="mx-auto max-w-xl flex flex-col max-h-[calc(85vh-40px)]">
              <div className="mx-auto mb-4 h-1 w-12 rounded-full bg-border/60 flex-shrink-0" />
              <div className="overflow-y-auto flex-1 min-h-0">
                {content}
              </div>
            </div>
          </Drawer.Content>
        </Drawer.Portal>
      </Drawer.Root>
    )
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl border border-white/10 bg-background/95 text-foreground p-6 shadow-2xl backdrop-blur">
        {content}
      </DialogContent>
    </Dialog>
  )
}

// lucide-react 1.0 dropped brand icons; inline the LinkedIn mark instead.
function LinkedInIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" {...props}>
      <path d="M20.45 20.45h-3.56v-5.57c0-1.33-.02-3.04-1.85-3.04-1.85 0-2.14 1.45-2.14 2.94v5.67H9.35V9h3.41v1.56h.05c.48-.9 1.64-1.85 3.37-1.85 3.6 0 4.27 2.37 4.27 5.46v6.28ZM5.34 7.43a2.06 2.06 0 1 1 0-4.13 2.06 2.06 0 0 1 0 4.13ZM7.12 20.45H3.56V9h3.56v11.45ZM22.22 0H1.77C.79 0 0 .77 0 1.73v20.54C0 23.23.79 24 1.77 24h20.45c.98 0 1.78-.77 1.78-1.73V1.73C24 .77 23.2 0 22.22 0Z" />
    </svg>
  )
}
