'use client'

import { memo, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useTheme } from 'next-themes'
import * as Dialog from '@radix-ui/react-dialog'
import { Popover, PopoverTrigger, PopoverContent } from './ui/popover'
import { useMediaQuery } from '@/hooks/use-media-query'
import { useChatSearch } from '@/hooks/use-chat-search'
import { updateHistory } from './sidebar-actions'
import { usePathname } from 'next/navigation'
import { useSession } from 'next-auth/react'
import { CHATS_PAGE_SIZE } from '@/contexts/sidebar-cookie'
import { Bones } from './ui/pending'
import { cn, plainName } from '@/lib/utils'
import {
  Calendar,
  Archive,
  Compose,
  Ellipsis,
  Grid,
  Moon,
  Pencil,
  Pulse,
  Search,
  Sliders,
  Sun,
  Trash,
  X,
} from '@/components/icons'
import { MusicRow } from '@/components/music/music-row'
import { useFlags } from '@/contexts/flags-context'
import { useSidebar } from '@/contexts/sidebar-context'
import { finishDelete, removeFromHistory, restoreChat } from '@/app/actions/chats'
import { toast } from 'sonner'
import { readJson } from '@/lib/http'
import { isRecord } from '@/lib/json'
import {
  chatSummariesResponseSchema,
  chatSummarySchema,
  type ChatSummary as Chat,
} from '@/types/api/chats'
import { useChatPrefetch } from '@/hooks/use-chat-prefetch'
import { useEarly } from '@/hooks/use-early'
import { useGo } from '@/hooks/use-go'
import { useSpaceView } from '@/lib/stores/space-view'
import { revealTheme } from '@/lib/motion'

interface SidebarProps {
  isOpen: boolean
}

const loadSettings = () => import('@/components/settings-dialog').then(mod => mod.SettingsDialog)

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

function scheduleIdle(callback: () => void, timeout: number): () => void {
  if (typeof window.requestIdleCallback === 'function') {
    const id = window.requestIdleCallback(callback, { timeout })
    return () => window.cancelIdleCallback(id)
  }
  const id = window.setTimeout(callback, Math.min(timeout, 1500))
  return () => window.clearTimeout(id)
}

const campusDay = (time: number) => Math.floor((time + 5.5 * 3_600_000) / 86_400_000)

function groupOf(iso: string, now: number) {
  const time = Date.parse(iso)
  const days = campusDay(now) - campusDay(time)
  if (days < 1) return 'today'
  if (days === 1) return 'yesterday'
  if (days <= 7) return 'last week'
  if (days <= 30) return 'last month'
  const date = new Date(time)
  const sameYear = date.getUTCFullYear() === new Date(now).getUTCFullYear()
  return date
    .toLocaleDateString('en-IN', {
      month: 'long',
      year: sameYear ? undefined : 'numeric',
      timeZone: 'Asia/Kolkata',
    })
    .toLowerCase()
}

function drawerDrag(close: () => void) {
  let from: Touch | undefined
  let at = 0
  let sideways = false
  const settle = (node: HTMLElement, offset: string) => {
    node.style.transition = 'translate 200ms cubic-bezier(.32,.72,0,1)'
    node.style.translate = offset
  }
  return {
    onTouchStart(event: React.TouchEvent<HTMLElement>) {
      from = event.nativeEvent.touches[0]
      at = event.timeStamp
      sideways = false
      event.currentTarget.style.transition = 'none'
    },
    onTouchMove(event: React.TouchEvent<HTMLElement>) {
      const touch = event.touches[0]
      if (!from || !touch) return
      const x = touch.clientX - from.clientX
      if (!sideways) {
        if (Math.abs(touch.clientY - from.clientY) > 10) from = undefined
        if (Math.abs(x) < 10) return
        sideways = true
      }
      event.currentTarget.style.translate = Math.min(0, x) + 'px'
    },
    onTouchEnd(event: React.TouchEvent<HTMLElement>) {
      const touch = event.changedTouches[0]
      if (!from || !touch || !sideways) return
      const x = touch.clientX - from.clientX
      const speed = x / Math.max(1, event.timeStamp - at)
      if (x < -90 || speed < -0.4) close()
      else settle(event.currentTarget, '0px')
    },
  }
}

const ChatRow = memo(function ChatRow({
  chat,
  current,
  fresh,
  saving,
  open,
  prefetch,
  rest,
  leave,
  rename,
  change,
}: {
  chat: Chat
  current: boolean
  fresh: boolean
  saving: boolean
  open: (path: string) => void
  prefetch: (path: string) => void
  rest: (path: string) => void
  leave: () => void
  rename: (id: string) => void
  change: (chat: Chat, action: 'archive' | 'delete') => void
}) {
  const [menu, setMenu] = useState(false)
  return (
    <div className={cn('history-row', fresh && 'history-new')}>
      <button
        className="history-title"
        title={chat.title}
        aria-current={current ? 'page' : undefined}
        onPointerEnter={event => event.pointerType === 'mouse' && rest(chat.path)}
        onPointerLeave={leave}
        onFocus={() => prefetch(chat.path)}
        onClick={() => open(chat.path)}
      >
        {chat.title}
      </button>
      <Popover open={menu} onOpenChange={setMenu}>
        <PopoverTrigger
          className="chat-icon history-options"
          aria-label={`options for ${chat.title}`}
        >
          <Ellipsis size={17} />
        </PopoverTrigger>
        <PopoverContent className="z-[70] w-44 rounded-2xl p-2 shadow-float" align="end">
          <button className="history-action" onClick={() => rename(chat.id)}>
            <Pencil size={16} />
            rename
          </button>
          <button
            className="history-action"
            disabled={saving}
            onClick={() => change(chat, 'archive')}
          >
            <Archive size={16} />
            archive
          </button>
          <button
            className="history-action text-destructive"
            disabled={saving}
            onClick={() => change(chat, 'delete')}
          >
            <Trash size={16} />
            delete
          </button>
        </PopoverContent>
      </Popover>
    </div>
  )
})

export function Sidebar({ isOpen }: SidebarProps) {
  const { chats, setChats, chatsLoaded, setChatsLoaded, setIsOpen } = useSidebar()
  const pathname = usePathname()
  const { data: session } = useSession()
  const { resolvedTheme, setTheme } = useTheme()
  const [drag] = useState(() => drawerDrag(() => setIsOpen(false)))
  const next = useSpaceView(view => view.next)
  const current = next ?? pathname
  const flags = useFlags()
  const open = useGo()
  const { prefetch, rest, leave } = useChatPrefetch()
  const phone = useMediaQuery('(max-width: 760px)')
  const [loading, setLoading] = useState(!chatsLoaded)
  const [loadingMore, setLoadingMore] = useState(false)
  const [hasMore, setHasMore] = useState(!chatsLoaded || chats.length >= CHATS_PAGE_SIZE)
  const [failed, setFailed] = useState(false)
  const [query, setQuery] = useState('')
  const [searching, setSearching] = useState(false)
  const [now, setNow] = useState(() => Date.now())
  const [renaming, setRenaming] = useState<string>()
  const [pending, setPending] = useState<Chat>()
  const [saving, setSaving] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [settingsMounted, setSettingsMounted] = useState(false)
  const SettingsDialog = useEarly(loadSettings, settingsMounted)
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
      const layer = document.querySelector('[role=dialog]:not([inert])')
      let node = e.target instanceof Element ? e.target : null
      while (node && !node.scrollLeft) node = node.parentElement
      start = layer || node ? undefined : e.touches[0]
    }
    const up = (e: TouchEvent) => {
      const end = e.changedTouches[0]
      if (
        start &&
        end &&
        start.clientX >= 24 &&
        start.clientX < 72 &&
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

  useEffect(() => {
    if (phone) setIsOpen(false)
  }, [pathname, phone, setIsOpen])
  useEffect(() => {
    if (isOpen) return
    setQuery('')
    setSearching(false)
  }, [isOpen])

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
          setNow(Date.now())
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
      setNow(Date.now())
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
  const { found, searching: looking } = useChatSearch(term, chats)

  const groups = new Map<string, Chat[]>()
  const titled = chats.filter(chat => chat.title.toLocaleLowerCase().includes(term))
  const shown = new Map([...titled, ...found].map(chat => [chat.id, chat]))
  for (const chat of [...shown.values()].sort(
    (a, b) => +new Date(b.updatedAt) - +new Date(a.updatedAt)
  )) {
    const group = groupOf(chat.updatedAt, now)
    if (!groups.has(group)) groups.set(group, [])
    groups.get(group)!.push(chat)
  }

  const closeDrawer = () => {
    if (phone) setIsOpen(false)
  }
  const go = (path: string) => {
    closeDrawer()
    open(path)
  }

  const list = useRef<HTMLDivElement>(null)
  const mark = useRef<HTMLSpanElement>(null)
  useLayoutEffect(() => {
    if (!mark.current) return
    const row = list.current?.querySelector<HTMLElement>('[aria-current]')?.parentElement
    const { style, dataset } = mark.current
    if (!row) return void delete dataset.on
    style.transform = `translateY(${row.offsetTop}px)`
    dataset.on = dataset.on ? 'moving' : 'placed'
  })

  const pendingKey = `chat-delete:${session?.user?.id}`
  const finalize = useCallback(
    async (id: string) => {
      const result = await finishDelete(id).catch(() => null)
      if (!result?.ok) return void toast.error('couldn’t finish deleting')
      try {
        if (sessionStorage.getItem(pendingKey) === id) sessionStorage.removeItem(pendingKey)
      } catch {}
    },
    [pendingKey]
  )
  useEffect(() => {
    try {
      const id = sessionStorage.getItem(pendingKey)
      if (id) void finalize(id)
    } catch {}
  }, [pendingKey, finalize])

  const change = async (chat: Chat, action: 'rename' | 'archive' | 'delete', title = '') => {
    if (saving) return
    setSaving(true)
    const result = await (
      action === 'delete'
        ? removeFromHistory(chat.id)
        : updateHistory({
            id: chat.id,
            change: action === 'rename' ? { title } : { archived: true },
          })
    ).catch(() => null)
    setSaving(false)
    if (!result?.ok) return void toast.error('couldn’t update chat')
    setRenaming(undefined)
    if (action === 'rename') {
      window.dispatchEvent(
        new CustomEvent('chatTitleUpdated', { detail: { chatId: chat.id, title } })
      )
      return
    }
    setChats(current => current.filter(item => item.id !== chat.id))
    if (action === 'delete') {
      if (pending) void finalize(pending.id)
      try {
        sessionStorage.setItem(pendingKey, chat.id)
      } catch {}
      setPending(chat)
      if (phone && window.location.pathname === chat.path)
        toast('chat deleted', { action: { label: 'undo', onClick: () => void undo(chat) } })
    } else toast('chat archived')
    if (window.location.pathname === chat.path) open('/')
  }

  const undo = async (chat: Chat) => {
    setSaving(true)
    const result = await restoreChat(chat.id).catch(() => null)
    setSaving(false)
    if (!result?.ok) return void toast.error('couldn’t restore chat')
    try {
      sessionStorage.removeItem(pendingKey)
    } catch {}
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
      className="chat-history"
      data-searching={(phone && searching) || undefined}
    >
      <div className="flex min-h-12 items-center justify-between pb-1 pl-2.5">
        <span className="text-[1.375rem] tracking-[-.035em]">the everything assistant</span>
        {phone && (
          <Dialog.Close className="chat-icon" aria-label="close sidebar">
            <X size={18} />
          </Dialog.Close>
        )}
      </div>
      <label className="mb-1 flex min-h-10 items-center gap-3 rounded-xl bg-well px-2.5 text-muted-foreground shadow-press transition-colors duration-150 focus-within:text-foreground focus-within:ring-2 focus-within:ring-primary max-md:min-h-11">
        <Search className="shrink-0" size={18} />
        <input
          ref={search}
          aria-label="search chats"
          type="search"
          value={query}
          onChange={event => setQuery(event.target.value)}
          onFocus={() => setSearching(true)}
          className="min-w-0 flex-1 bg-transparent text-base text-foreground outline-none placeholder:text-muted-foreground md:text-[.9375rem] [&::-webkit-search-cancel-button]:hidden"
          placeholder="search chats"
        />
        {(query || (phone && searching)) && (
          <button
            type="button"
            className="-mr-2.5 grid size-10 shrink-0 place-items-center max-md:size-11"
            aria-label="clear search"
            onClick={event => {
              event.preventDefault()
              setQuery('')
              setSearching(false)
              if (phone) search.current?.blur()
              else search.current?.focus()
            }}
          >
            <X size={16} />
          </button>
        )}
      </label>
      <button
        className="history-action"
        onClick={() => {
          closeDrawer()
          if (window.dispatchEvent(new Event('startChat', { cancelable: true }))) go('/')
        }}
      >
        <Compose size={18} />
        new chat
      </button>
      <button
        className="history-action"
        aria-current={current === '/hub' ? 'page' : undefined}
        onPointerEnter={() => rest('/hub')}
        onPointerLeave={leave}
        onClick={() => go('/hub')}
      >
        <Grid size={18} />
        study hub
      </button>
      {flags.planner && (
        <button
          className="history-action"
          aria-current={current === '/planner' ? 'page' : undefined}
          onPointerEnter={() => rest('/planner')}
          onPointerLeave={leave}
          onClick={() => go('/planner')}
        >
          <Calendar size={18} />
          course planner
        </button>
      )}
      <div
        ref={list}
        className="history-list"
        onScroll={event => {
          const node = event.currentTarget
          if (
            node.scrollHeight - node.scrollTop - node.clientHeight < 50 &&
            hasMore &&
            !term &&
            !loadingMore &&
            !failed
          )
            void fetchChats()
        }}
      >
        <span ref={mark} aria-hidden className="history-mark" />
        {[...groups].map(([day, entries]) => (
          <section key={day}>
            <h2>{day}</h2>
            {entries.map(chat =>
              renaming === chat.id ? (
                <form
                  key={chat.id}
                  className="flex items-center gap-1 rounded-xl bg-card p-1"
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
                    className="min-h-11 min-w-0 flex-1 rounded-[10px] bg-well px-2 text-base shadow-press"
                  />
                  <button className="min-h-11 px-2 font-medium text-primary" disabled={saving}>
                    save
                  </button>
                  <button
                    className="grid size-11 shrink-0 place-items-center text-muted-foreground"
                    type="button"
                    aria-label="cancel"
                    onClick={() => setRenaming(undefined)}
                  >
                    <X size={16} />
                  </button>
                </form>
              ) : (
                <ChatRow
                  key={chat.id}
                  chat={chat}
                  current={current === chat.path}
                  fresh={Date.parse(chat.createdAt) > now - 8000}
                  saving={saving}
                  open={go}
                  prefetch={prefetch}
                  rest={rest}
                  leave={leave}
                  rename={setRenaming}
                  change={change}
                />
              )
            )}
          </section>
        ))}
        {failed ? (
          <button className="history-action" onClick={() => void fetchChats(!chats.length)}>
            retry
          </button>
        ) : loading || loadingMore || (looking && !groups.size) ? (
          <Bones of="chats" widths={[64, 82, 48, 71, 57]} className="px-2.5 pt-4" />
        ) : hasMore && !term ? (
          <button
            className="history-action text-muted-foreground"
            onClick={() => void fetchChats()}
          >
            show more
          </button>
        ) : (
          !groups.size && (
            <p role="status" className="px-2.5 pt-4 text-muted-foreground">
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
              void finalize(pending.id)
              setPending(undefined)
            }}
          >
            <X size={16} />
          </button>
        </div>
      )}
      <MusicRow onOpen={closeDrawer} />
      {flags.admin && (
        <button
          className="history-action"
          aria-current={current?.startsWith('/mgmt') ? 'page' : undefined}
          onPointerEnter={() => rest('/mgmt')}
          onPointerLeave={leave}
          onClick={() => go('/mgmt')}
        >
          <Pulse size={18} />
          control room
        </button>
      )}
      <button
        className="history-action"
        onClick={() => {
          closeDrawer()
          openSettings()
        }}
      >
        <Sliders size={18} />
        settings
      </button>
      <div className="mt-1 flex items-center gap-2 border-t pl-2.5 pt-1.5">
        <span className="min-w-0 flex-1 truncate">{plainName(session?.user?.name)}</span>
        <button
          className="chat-icon"
          aria-label="switch theme"
          onClick={event =>
            revealTheme(event, () => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark'))
          }
        >
          <Sun size={18} className="hidden dark:block" />
          <Moon size={18} className="dark:hidden" />
        </button>
      </div>
    </nav>
  )
  return (
    <>
      {phone ? (
        <Dialog.Root open={isOpen} onOpenChange={setIsOpen}>
          <Dialog.Portal>
            <Dialog.Overlay className="drawer-shade" />
            <Dialog.Content aria-describedby={undefined} className="drawer" {...drag}>
              <Dialog.Title className="sr-only">chat history</Dialog.Title>
              {history}
            </Dialog.Content>
          </Dialog.Portal>
        </Dialog.Root>
      ) : (
        <aside className="space-sidebar" data-open={isOpen || undefined} inert={!isOpen}>
          {history}
        </aside>
      )}
      {settingsMounted && SettingsDialog && (
        <SettingsDialog
          open={settingsOpen}
          onOpenChange={setSettingsOpen}
          initialSection={settingsInitialSection}
        />
      )}
    </>
  )
}
