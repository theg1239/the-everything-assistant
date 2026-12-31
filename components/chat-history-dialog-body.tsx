'use client'

import { Bones } from '@/components/ui/pending'
import * as React from 'react'
import { Command as CommandPrimitive } from 'cmdk'
import * as DialogPrimitive from '@radix-ui/react-dialog'
import { Compose, Search } from '@/components/icons'

import { isRecord } from '@/lib/json'
import { useChatSearch } from '@/hooks/use-chat-search'
import { useChatPrefetch } from '@/hooks/use-chat-prefetch'
import { useGo } from '@/hooks/use-go'

interface ChatSummary {
  id: string
  title: string | null
  path?: string | null
  createdAt: string
  updatedAt: string
}

const isChatSummary = (value: unknown): value is ChatSummary =>
  isRecord(value) &&
  typeof value.id === 'string' &&
  (typeof value.title === 'string' || value.title === null) &&
  (value.path === undefined || value.path === null || typeof value.path === 'string') &&
  typeof value.createdAt === 'string' &&
  typeof value.updatedAt === 'string'

interface ChatHistoryDialogBodyProps {
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function ChatHistoryDialogBody({ open, onOpenChange: setOpen }: ChatHistoryDialogBodyProps) {
  const goTo = useGo()
  const [chats, setChats] = React.useState<ChatSummary[]>([])
  const [loading, setLoading] = React.useState(false)
  const [query, setQuery] = React.useState('')
  const { rest, leave } = useChatPrefetch()
  const term = query.trim().toLocaleLowerCase()
  const { found, searching } = useChatSearch(term)
  const titled = chats.filter(chat => (chat.title ?? '').toLocaleLowerCase().includes(term))
  const shown = [...new Map([...titled, ...found].map(chat => [chat.id, chat])).values()]

  React.useEffect(() => {
    if (!open) return
    const controller = new AbortController()
    setLoading(true)
    fetch('/api/chats?limit=40', { cache: 'no-store', signal: controller.signal })
      .then(async r => {
        if (!r.ok) return []
        const json: unknown = await r.json()
        return Array.isArray(json) ? json.filter(isChatSummary) : []
      })
      .then(list => {
        if (controller.signal.aborted) return
        setChats(list)
      })
      .catch(() => {})
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => {
      controller.abort()
    }
  }, [open])

  function go(path: string) {
    setOpen(false)
    goTo(path)
  }

  const row =
    'flex min-h-11 cursor-pointer items-center gap-3 rounded-xl px-3 text-[.9375rem] aria-selected:bg-secondary'
  return (
    <DialogPrimitive.Root open={open} onOpenChange={setOpen}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="shade fixed inset-0 z-50 bg-background/70" />
        <DialogPrimitive.Content
          aria-describedby={undefined}
          className="rise fixed inset-x-0 top-[max(1rem,14dvh)] z-50 mx-auto w-[min(36rem,100%-2rem)] rounded-[1.25rem] bg-popover p-2 text-popover-foreground shadow-float"
        >
          <DialogPrimitive.Title className="sr-only">search chats</DialogPrimitive.Title>
          <CommandPrimitive loop shouldFilter={false} label="search chats">
            <div className="mb-1 flex min-h-12 items-center gap-3 rounded-xl bg-well px-3 shadow-press">
              <Search size={18} className="shrink-0 text-muted-foreground" />
              <CommandPrimitive.Input
                value={query}
                onValueChange={setQuery}
                autoFocus
                placeholder="search chats"
                className="w-full bg-transparent text-base outline-none placeholder:text-muted-foreground focus-visible:!outline-none"
              />
            </div>
            <CommandPrimitive.List className="max-h-[min(24rem,55dvh)] overflow-y-auto overscroll-contain">
              {!term && (
                <CommandPrimitive.Item value="new chat" onSelect={() => go('/')} className={row}>
                  <Compose size={18} className="shrink-0" />
                  new chat
                </CommandPrimitive.Item>
              )}
              {(loading && !chats.length) || (searching && !shown.length) ? (
                <Bones of="chats" widths={[52, 71, 44, 63]} className="gap-7 px-3 py-4" />
              ) : (
                <CommandPrimitive.Empty className="px-3 py-6 text-center text-muted-foreground">
                  no matching chats
                </CommandPrimitive.Empty>
              )}
              {shown.map(chat => {
                const path = chat.path || `/chat/${chat.id}`
                const title = chat.title?.trim() || 'untitled chat'
                return (
                  <CommandPrimitive.Item
                    key={chat.id}
                    value={`${title} ${chat.id}`}
                    onSelect={() => go(path)}
                    onMouseEnter={() => rest(path)}
                    onMouseLeave={leave}
                    className={row}
                  >
                    <span className="truncate">{title}</span>
                    <span className="ml-auto shrink-0 text-[.8125rem] text-muted-foreground">
                      {formatRelative(chat.updatedAt || chat.createdAt)}
                    </span>
                  </CommandPrimitive.Item>
                )
              })}
            </CommandPrimitive.List>
          </CommandPrimitive>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  )
}

function formatRelative(iso: string) {
  try {
    const d = new Date(iso)
    const diff = Date.now() - d.getTime()
    const mins = Math.floor(diff / 60_000)
    if (mins < 1) return 'now'
    if (mins < 60) return `${mins}m`
    const hours = Math.floor(mins / 60)
    if (hours < 24) return `${hours}h`
    const days = Math.floor(hours / 24)
    if (days < 7) return `${days}d`
    return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
  } catch {
    return ''
  }
}
