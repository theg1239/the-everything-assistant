'use client'

import { createContext, use, useEffect, useState, type ReactNode } from 'react'
import { createStore, useStore, type StoreApi } from 'zustand'
import { SIDEBAR_OPEN_COOKIE } from '@/contexts/sidebar-cookie'

interface Chat {
  id: string
  title: string
  path: string
  createdAt: string
  updatedAt: string
}

interface SidebarState {
  isOpen: boolean
  setIsOpen: (open: boolean) => void
  toggle: () => void
  chats: Chat[]
  setChats: (chats: Chat[] | ((prev: Chat[]) => Chat[])) => void
  chatsLoaded: boolean
  setChatsLoaded: (loaded: boolean) => void
}

const SidebarContext = createContext<StoreApi<SidebarState> | undefined>(undefined)

const drawer = () => matchMedia('(max-width: 760px)')

const SIDEBAR_COOKIE_MAX_AGE = 60 * 60 * 24 * 365

const createSidebar = (isOpen: boolean, chats?: Chat[]) =>
  createStore<SidebarState>(set => ({
    isOpen,
    setIsOpen: isOpen => set({ isOpen }),
    toggle: () => set(({ isOpen }) => ({ isOpen: !isOpen })),
    chats: chats ?? [],
    setChats: next =>
      set(({ chats }) => ({ chats: typeof next === 'function' ? next(chats) : next })),
    chatsLoaded: !!chats,
    setChatsLoaded: chatsLoaded => set({ chatsLoaded }),
  }))

function remember(isOpen: boolean) {
  const keep = String(isOpen && !drawer().matches)
  localStorage.setItem(SIDEBAR_OPEN_COOKIE, keep)
  document.cookie = `${SIDEBAR_OPEN_COOKIE}=${keep}; path=/; max-age=${SIDEBAR_COOKIE_MAX_AGE}; samesite=lax`
}

export function SidebarProvider({
  children,
  initialOpen,
  initialChats,
}: {
  children: ReactNode
  initialOpen?: boolean
  initialChats?: Chat[]
}) {
  const [sidebar] = useState(() => createSidebar(initialOpen ?? false, initialChats))

  useEffect(() => {
    const { setIsOpen } = sidebar.getState()
    setIsOpen(
      !drawer().matches && (initialOpen ?? localStorage.getItem(SIDEBAR_OPEN_COOKIE) === 'true')
    )
    return sidebar.subscribe(({ isOpen }, before) => {
      if (isOpen !== before.isOpen) remember(isOpen)
    })
  }, [sidebar, initialOpen])

  useEffect(() => {
    const media = drawer()
    let beside = false
    const change = () => {
      const { isOpen, setIsOpen } = sidebar.getState()
      if (media.matches) beside = isOpen
      setIsOpen(!media.matches && beside)
    }
    media.addEventListener('change', change)
    return () => media.removeEventListener('change', change)
  }, [sidebar])

  return <SidebarContext value={sidebar}>{children}</SidebarContext>
}

export function useSidebar() {
  const sidebar = use(SidebarContext)
  if (!sidebar) throw new Error('useSidebar must be used within a SidebarProvider')
  return useStore(sidebar)
}
