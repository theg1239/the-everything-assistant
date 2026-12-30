'use client'

import { useState, useEffect, useCallback, useRef } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import { Popover, PopoverTrigger, PopoverContent } from './ui/popover'
import { useMediaQuery } from '@/hooks/use-media-query'
import { updateHistory } from './sidebar-actions'
import dynamic from 'next/dynamic'
import { useRouter, usePathname } from 'next/navigation'
import { signOut, useSession } from 'next-auth/react'
import { clearLegacyVTOPClientState } from '@/lib/vtop-credentials'
import {
  Archive,
  Ellipsis,
  LayoutGrid,
  LogOut,
  PanelLeft,
  Pencil,
  Search,
  Settings,
  SquarePen,
  Trash2,
  X,
} from 'lucide-react'
import { useSidebar } from '@/contexts/sidebar-context'
import { deleteChat as deleteOwnedChat, restoreChat } from '@/app/actions/chats'
import { toast } from 'sonner'
import { readJson } from '@/lib/http'
import { isRecord } from '@/lib/json'
import {
  chatSummariesResponseSchema,
  chatSummarySchema,
  type ChatSummary as Chat,
} from '@/types/api/chats'
import { useChatPrefetch } from '@/hooks/use-chat-prefetch'

interface SidebarProps {
  isOpen: boolean
  onToggle: () => void
}

/** Settings is rarely opened: load its (large) chunk on demand, never during SSR. */
const SettingsDialog = dynamic(
  () => import('@/components/settings-dialog').then(mod => mod.SettingsDialog),
  { ssr: false }
)

const CHATS_PAGE_SIZE = 15

/** Fetches one page of the chat list; null on network/HTTP failure. */
async function fetchChatPage(offset: number, signal: AbortSignal): Promise<Chat[] | null> {
  try {
    const response = await fetch(`/api/chats?limit=${CHATS_PAGE_SIZE}&offset=${offset}`, { signal })
    if (!response.ok) return null
    return await readJson(response, chatSummariesResponseSchema)
  } catch (error) {
    if (!signal.aborted) console.error('Error fetching chats:', error)
    return null
  }
}

/** Runs `callback` when the browser is idle (or after `timeout` ms); returns a canceller. */
function scheduleIdle(callback: () => void, timeout: number): () => void {
  if (typeof window.requestIdleCallback === 'function') {
    const id = window.requestIdleCallback(callback, { timeout })
    return () => window.cancelIdleCallback(id)
  }
  const id = window.setTimeout(callback, Math.min(timeout, 1500))
  return () => window.clearTimeout(id)
}

function groupDate(date: string) {
  const day = new Date(date)
  const today = new Date()
  if (day.toDateString() === today.toDateString()) return 'today'
  today.setDate(today.getDate() - 1)
  if (day.toDateString() === today.toDateString()) return 'yesterday'
  return day.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })
}

export function Sidebar({ isOpen, onToggle }: SidebarProps) {
  const { chats, setChats, chatsLoaded, setChatsLoaded, setIsOpen } = useSidebar()
  const router = useRouter()
  const pathname = usePathname()
  const { data: session } = useSession()
  const { prefetchOnHover, prefetchOnFocus } = useChatPrefetch()
  const phone = useMediaQuery('(max-width: 760px)')
  const [loading, setLoading] = useState(!chatsLoaded)
  const [loadingMore, setLoadingMore] = useState(false)
  const [hasMore, setHasMore] = useState(true)
  const [failed, setFailed] = useState(false)
  const [query, setQuery] = useState('')
  const [menu, setMenu] = useState<string>()
  const [renaming, setRenaming] = useState<string>()
  const [pending, setPending] = useState<Chat>()
  const [saving, setSaving] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [settingsMounted, setSettingsMounted] = useState(false)
  const [settingsInitialSection, setSettingsInitialSection] = useState<string>()
  const search = useRef<HTMLInputElement>(null)
  const openSettings = useCallback((section?: string) => {
    setSettingsInitialSection(section)
    setSettingsMounted(true)
    setSettingsOpen(true)
  }, [])

  useEffect(() => {
    const settings = () => openSettings()
    const feedback = (event: Event) => {
      if (event instanceof CustomEvent && event.detail?.section === 'feedback')
        openSettings('feedback')
    }
    const focus = () => requestAnimationFrame(() => search.current?.focus())
    window.addEventListener('openChatSettings', settings)
    window.addEventListener('openSettings', feedback)
    window.addEventListener('focusChatSearch', focus)
    return () => {
      window.removeEventListener('openChatSettings', settings)
      window.removeEventListener('openSettings', feedback)
      window.removeEventListener('focusChatSearch', focus)
    }
  }, [openSettings])

  useEffect(() => {
    if (isOpen || !phone) return
    let start: Touch | undefined
    const down = (e: TouchEvent) => {
      start = e.touches[0]
    }
    const up = (e: TouchEvent) => {
      const end = e.changedTouches[0]
      if (
        start &&
        end &&
        start.clientX < 20 &&
        end.clientX - start.clientX > 50 &&
        Math.abs(end.clientY - start.clientY) < 30
      )
        setIsOpen(true)
    }
    window.addEventListener('touchstart', down, { passive: true })
    window.addEventListener('touchend', up, { passive: true })
    return () => {
      window.removeEventListener('touchstart', down)
      window.removeEventListener('touchend', up)
    }
  }, [isOpen, phone, setIsOpen])

  const listRequest = useRef<AbortController | null>(null)
  useEffect(
    () => () => {
      listRequest.current?.abort()
      initialFetchStartedRef.current = false
    },
    []
  )
  const fetchChats = useCallback(
    async (reset: boolean = false, forceLoading: boolean = false) => {
      if (reset) {
        if (forceLoading || !chatsLoaded) {
          setLoading(true)
        }
        setHasMore(true)
      } else {
        setLoadingMore(true)
      }

      listRequest.current?.abort()
      const controller = new AbortController()
      listRequest.current = controller
      const data = await fetchChatPage(reset ? 0 : chats.length, controller.signal)
      if (controller.signal.aborted) return

      if (data) {
        if (reset) {
          setChats(data)
          setChatsLoaded(true)
        } else {
          setChats(prevChats => {
            const existingIds = new Set(prevChats.map(chat => chat.id))
            const newChats = data.filter(chat => !existingIds.has(chat.id))
            return [...prevChats, ...newChats]
          })
        }

        if (data.length < CHATS_PAGE_SIZE) {
          setHasMore(false)
        }
      }

      setLoading(false)
      setLoadingMore(false)
      setFailed(!data)
    },
    [chats.length, chatsLoaded, setChats, setChatsLoaded]
  )

  // Initial chat list: fetched right away when the sidebar is open, otherwise once the browser
  // is idle so it doesn't compete with the first render (and is ready before the user opens it).
  // Chat routes are prefetched on hover/focus intent only (see the list items below).
  const initialFetchStartedRef = useRef(false)
  useEffect(() => {
    if (chatsLoaded || initialFetchStartedRef.current) return
    const start = () => {
      if (initialFetchStartedRef.current) return
      initialFetchStartedRef.current = true
      void fetchChats(true).then(() => {
        initialFetchStartedRef.current = false
      })
    }
    if (isOpen) {
      start()
      return undefined
    }
    return scheduleIdle(start, 4000)
  }, [chatsLoaded, fetchChats, isOpen])

  useEffect(() => {
    const handleNewChat = (event: Event) => {
      if (!(event instanceof CustomEvent)) return
      const parsed = chatSummarySchema.safeParse(event.detail)
      if (!parsed.success) return
      const newChat = parsed.data
      setChats(prevChats => {
        const exists = prevChats.some(chat => chat.id === newChat.id)
        if (exists) return prevChats
        return [newChat, ...prevChats]
      })
    }

    window.addEventListener('newChatCreated', handleNewChat)
    return () => {
      window.removeEventListener('newChatCreated', handleNewChat)
    }
  }, [setChats])

  useEffect(() => {
    const handleChatTitleUpdate = (event: Event) => {
      if (!(event instanceof CustomEvent)) return
      const detail: unknown = event.detail
      if (!isRecord(detail) || typeof detail.title !== 'string') return
      const { chatId, title } = detail
      setChats(prevChats => prevChats.map(chat => (chat.id === chatId ? { ...chat, title } : chat)))
    }

    window.addEventListener('chatTitleUpdated', handleChatTitleUpdate)
    return () => {
      window.removeEventListener('chatTitleUpdated', handleChatTitleUpdate)
    }
  }, [setChats])

  useEffect(() => {
    const handleChatsDeleted = () => fetchChats(true, true)
    const handleChatsArchived = () => fetchChats(true, true)

    window.addEventListener('chatsDeleted', handleChatsDeleted)
    window.addEventListener('chatsArchived', handleChatsArchived)

    return () => {
      window.removeEventListener('chatsDeleted', handleChatsDeleted)
      window.removeEventListener('chatsArchived', handleChatsArchived)
    }
  }, [fetchChats])

  const term = query.trim().toLocaleLowerCase()
  useEffect(() => {
    if (!term || !hasMore || loading || loadingMore || failed) return
    const timer = setTimeout(() => void fetchChats(), 180)
    return () => clearTimeout(timer)
  }, [term, hasMore, loading, loadingMore, failed, fetchChats])

  const groups = new Map<string, Chat[]>()
  for (const chat of chats) {
    if (!chat.title.toLocaleLowerCase().includes(term)) continue
    const group = groupDate(chat.updatedAt)
    if (!groups.has(group)) groups.set(group, [])
    groups.get(group)!.push(chat)
  }

  const closeDrawer = () => {
    if (phone) setIsOpen(false)
  }

  const finishDelete = async (chat: Chat) => {
    const result = await deleteOwnedChat(chat.id).catch(() => null)
    if (!result?.ok) toast.error('couldn’t delete. chat is in archives')
  }

  const change = async (chat: Chat, action: 'rename' | 'archive' | 'delete', title = '') => {
    if (saving) return
    setSaving(true)
    const result = await updateHistory({
      id: chat.id,
      change: action === 'rename' ? { title } : { archived: true },
    }).catch(() => null)
    setSaving(false)
    if (!result?.ok) return void toast.error('couldn’t update chat')
    setMenu(undefined)
    setRenaming(undefined)
    if (action === 'rename') {
      window.dispatchEvent(
        new CustomEvent('chatTitleUpdated', { detail: { chatId: chat.id, title } })
      )
      return
    }
    setChats(current => current.filter(item => item.id !== chat.id))
    if (action === 'delete') {
      // Keep the row recoverable until undo is dismissed or another deletion replaces it.
      if (pending) void finishDelete(pending)
      setPending(chat)
    } else toast('chat archived')
    if (window.location.pathname === chat.path) router.push('/')
  }

  const undo = async (chat: Chat) => {
    setSaving(true)
    const result = await restoreChat(chat.id).catch(() => null)
    setSaving(false)
    if (!result?.ok) return void toast.error('couldn’t restore chat')
    setPending(undefined)
    setChats(current =>
      [chat, ...current.filter(item => item.id !== chat.id)].sort(
        (a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt)
      )
    )
  }

  const history = (
    <nav
      aria-label="chat history"
      className="chat-history flex h-full flex-col gap-2 bg-sidebar p-[14px] text-sm"
      data-allow-touch-scroll
    >
      <div className="flex items-center justify-between pl-2.5">
        <span className="font-normal tracking-tight">the everything assistant</span>
        <button className="chat-icon" aria-label="collapse sidebar" onClick={onToggle}>
          <PanelLeft size={17} />
        </button>
      </div>
      <label className="flex min-h-11 items-center gap-2 rounded-[10px] bg-well px-3 shadow-press focus-within:ring-2 focus-within:ring-primary">
        <Search className="shrink-0" size={16} />
        <input
          ref={search}
          aria-label="search chats"
          type="search"
          value={query}
          onChange={event => setQuery(event.target.value)}
          className="min-w-0 flex-1 bg-transparent text-base placeholder:text-muted-foreground md:text-sm"
          placeholder="search chats"
        />
      </label>
      <button
        className="history-action"
        onClick={() => {
          closeDrawer()
          window.dispatchEvent(new Event('startChat'))
        }}
      >
        <SquarePen size={17} />
        new chat
      </button>
      <button
        className="history-action"
        onClick={() => {
          closeDrawer()
          window.dispatchEvent(new Event('openChatHub'))
        }}
      >
        <LayoutGrid size={17} />
        campus hub
      </button>
      <div
        className="min-h-11 flex-1 overflow-y-auto overscroll-contain"
        onScroll={event => {
          const node = event.currentTarget
          if (
            node.scrollHeight - node.scrollTop - node.clientHeight < 50 &&
            hasMore &&
            !loadingMore &&
            !failed
          )
            void fetchChats()
        }}
      >
        {[...groups].map(([day, entries]) => (
          <section key={day}>
            <h2 className="px-2.5 pb-1 pt-4 text-[.8125rem] font-medium text-muted-foreground">
              {day}
            </h2>
            {entries.map(chat =>
              renaming === chat.id ? (
                <form
                  key={chat.id}
                  className="rounded-xl bg-card p-2"
                  onSubmit={event => {
                    event.preventDefault()
                    const title = String(new FormData(event.currentTarget).get('title')).trim()
                    if (title) void change(chat, 'rename', title)
                  }}
                  onKeyDown={event => {
                    if (event.key === 'Escape') {
                      event.preventDefault()
                      setRenaming(undefined)
                    }
                  }}
                >
                  <input
                    autoFocus
                    name="title"
                    required
                    maxLength={200}
                    defaultValue={chat.title}
                    aria-label="chat title"
                    className="min-h-11 w-full rounded-[10px] bg-well px-2 text-base shadow-press"
                  />
                  <div className="flex flex-wrap justify-end gap-3">
                    <button
                      className="min-h-11"
                      type="button"
                      onClick={() => setRenaming(undefined)}
                    >
                      cancel
                    </button>
                    <button className="min-h-11 text-primary" disabled={saving}>
                      save
                    </button>
                  </div>
                </form>
              ) : (
                <div
                  className="history-row flex items-center rounded-xl hover:bg-card has-[[aria-current]]:bg-workspace has-[[aria-current]]:text-primary"
                  key={chat.id}
                >
                  <button
                    className="min-h-11 min-w-0 flex-1 truncate pl-2.5 text-left"
                    title={chat.title}
                    aria-current={pathname === chat.path ? 'page' : undefined}
                    onMouseEnter={() => prefetchOnHover(chat.id)}
                    onFocus={() => prefetchOnFocus(chat.id)}
                    onClick={() => {
                      closeDrawer()
                      router.push('/chat/' + encodeURIComponent(chat.id))
                    }}
                  >
                    {chat.title}
                  </button>
                  <Popover
                    open={menu === chat.id}
                    onOpenChange={open => setMenu(open ? chat.id : undefined)}
                  >
                    <PopoverTrigger
                      className="chat-icon history-options"
                      aria-label={`options for ${chat.title}`}
                    >
                      <Ellipsis size={17} />
                    </PopoverTrigger>
                    <PopoverContent
                      className="z-[70] w-44 rounded-2xl p-2 shadow-float"
                      align="end"
                    >
                      <button
                        className="history-action"
                        onClick={() => {
                          setMenu(undefined)
                          setRenaming(chat.id)
                        }}
                      >
                        <Pencil size={16} />
                        rename
                      </button>
                      <button
                        className="history-action"
                        disabled={saving}
                        onClick={() => void change(chat, 'archive')}
                      >
                        <Archive size={16} />
                        archive
                      </button>
                      <button
                        className="history-action text-destructive"
                        disabled={saving}
                        onClick={() => void change(chat, 'delete')}
                      >
                        <Trash2 size={16} />
                        delete
                      </button>
                    </PopoverContent>
                  </Popover>
                </div>
              )
            )}
          </section>
        ))}
        {failed ? (
          <button className="history-action" onClick={() => void fetchChats(!chats.length)}>
            retry
          </button>
        ) : loading || loadingMore ? (
          <p role="status" className="p-3">
            loading…
          </p>
        ) : hasMore ? (
          <button className="history-action" onClick={() => void fetchChats()}>
            show more
          </button>
        ) : (
          !groups.size && (
            <p role="status" className="p-3">
              {term ? 'no matching chats' : 'no chats yet'}
            </p>
          )
        )}
      </div>
      {pending && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between rounded-xl bg-popover pl-2 shadow-lift"
        >
          <span className="max-w-[50%] truncate" title={pending.title}>
            chat deleted
          </span>
          <button
            disabled={saving}
            className="min-h-11 text-primary"
            onClick={() => void undo(pending)}
          >
            undo
          </button>
          <button
            disabled={saving}
            className="chat-icon"
            aria-label="dismiss undo"
            onClick={() => {
              void finishDelete(pending)
              setPending(undefined)
            }}
          >
            <X size={16} />
          </button>
        </div>
      )}
      <button className="history-action" aria-label="open settings" onClick={() => openSettings()}>
        <Settings size={17} />
        settings
      </button>
      <div className="flex items-center gap-2 border-t pl-2.5 pt-2">
        <div className="min-w-0 flex-1">
          <p className="truncate font-medium">{session?.user?.name}</p>
          <p className="truncate text-[.8125rem] text-muted-foreground">{session?.user?.email}</p>
        </div>
        <button
          className="chat-icon"
          aria-label="sign out"
          onClick={() => {
            clearLegacyVTOPClientState()
            void signOut()
          }}
        >
          <LogOut size={17} />
        </button>
      </div>
    </nav>
  )
  return (
    <>
      {phone ? (
        <Dialog.Root open={isOpen} onOpenChange={setIsOpen}>
          <Dialog.Portal>
            <Dialog.Overlay className="fixed inset-0 z-40 bg-black/[.47]" />
            <Dialog.Content
              aria-describedby={undefined}
              className="fixed inset-y-0 left-0 z-50 w-[min(325px,90vw)] overflow-hidden rounded-r-[24px] shadow-float"
            >
              <Dialog.Title className="sr-only">chat history</Dialog.Title>
              {history}
            </Dialog.Content>
          </Dialog.Portal>
        </Dialog.Root>
      ) : isOpen ? (
        <aside className="fixed inset-y-0 left-0 z-40 w-[264px] max-[760px]:hidden">
          {history}
        </aside>
      ) : (
        pathname === '/' && (
          <button
            className="chat-icon fixed left-3 top-1.5 z-40 max-[760px]:hidden"
            aria-label="open sidebar"
            onClick={onToggle}
          >
            <PanelLeft size={18} />
          </button>
        )
      )}
      {settingsMounted && (
        <SettingsDialog
          open={settingsOpen}
          onOpenChange={setSettingsOpen}
          initialSection={settingsInitialSection}
          onTriggerOnboarding={() => {
            window.dispatchEvent(new CustomEvent('triggerOnboarding'))
          }}
        />
      )}
    </>
  )
}
