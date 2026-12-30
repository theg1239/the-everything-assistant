'use client'

import { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react'
import { SIDEBAR_OPEN_COOKIE } from '@/contexts/sidebar-cookie'

interface Chat {
  id: string
  title: string
  path: string
  createdAt: string
  updatedAt: string
}

interface SidebarContextType {
  isOpen: boolean
  setIsOpen: (open: boolean) => void
  toggle: () => void
  isInitialized: boolean
  pdfOpen: boolean
  chats: Chat[]
  setChats: (chats: Chat[] | ((prev: Chat[]) => Chat[])) => void
  chatsLoaded: boolean
  setChatsLoaded: (loaded: boolean) => void
}

const SidebarContext = createContext<SidebarContextType | undefined>(undefined)

/** On a phone the sidebar is a drawer over the page, so it always starts closed. */
const drawer = () => matchMedia('(max-width: 760px)')

const SIDEBAR_COOKIE_MAX_AGE = 60 * 60 * 24 * 365

/**
 * `initialOpen` comes from the `sidebarOpen` cookie (read by the root layout), so
 * the server render and hydration agree. `undefined` = no cookie yet: fall back
 * to the legacy localStorage value after mount.
 */
export function SidebarProvider({
  children,
  initialOpen,
  initialChats,
}: {
  children: React.ReactNode
  initialOpen?: boolean
  initialChats?: Chat[]
}) {
  const [isOpen, setIsOpenState] = useState(initialOpen ?? false)
  const [pdfOpen, setPdfOpen] = useState(false)
  const [isInitialized, setIsInitialized] = useState(false)
  const [chats, setChats] = useState<Chat[]>(initialChats ?? [])
  const [chatsLoaded, setChatsLoaded] = useState(!!initialChats)

  useEffect(() => {
    if (drawer().matches) setIsOpenState(false)
    else if (initialOpen === undefined && localStorage.getItem(SIDEBAR_OPEN_COOKIE) === 'true') {
      setIsOpenState(true)
    }
    setIsInitialized(true)
  }, [initialOpen])

  useEffect(() => {
    if (!isInitialized) return
    const keep = String(isOpen && !drawer().matches)
    localStorage.setItem(SIDEBAR_OPEN_COOKIE, keep)
    document.cookie = `${SIDEBAR_OPEN_COOKIE}=${keep}; path=/; max-age=${SIDEBAR_COOKIE_MAX_AGE}; samesite=lax`
  }, [isOpen, isInitialized])

  // Narrowing the window puts the sidebar away. Widening it again brings it back.
  const beside = useRef(false)
  useEffect(() => {
    const media = drawer()
    const change = () =>
      setIsOpenState(open => {
        if (media.matches) beside.current = open
        return !media.matches && beside.current
      })
    media.addEventListener('change', change)
    return () => media.removeEventListener('change', change)
  }, [])

  useEffect(() => {
    if (typeof window === 'undefined') return
    const handlePdfOpen = () => {
      setPdfOpen(true)
      setIsOpenState(false)
    }
    const handlePdfClose = () => setPdfOpen(false)
    window.addEventListener('pdfViewerOpen', handlePdfOpen)
    window.addEventListener('pdfViewerClosed', handlePdfClose)
    return () => {
      window.removeEventListener('pdfViewerOpen', handlePdfOpen)
      window.removeEventListener('pdfViewerClosed', handlePdfClose)
    }
  }, [])

  const setIsOpen = useCallback((open: boolean) => {
    setIsOpenState(open)
  }, [])

  const toggle = useCallback(() => {
    setIsOpenState(prev => !prev)
  }, [])

  return (
    <SidebarContext.Provider
      value={{
        isOpen,
        setIsOpen,
        toggle,
        isInitialized,
        pdfOpen,
        chats,
        setChats,
        chatsLoaded,
        setChatsLoaded,
      }}
    >
      {children}
    </SidebarContext.Provider>
  )
}

export function useSidebar() {
  const context = useContext(SidebarContext)
  if (context === undefined) {
    throw new Error('useSidebar must be used within a SidebarProvider')
  }
  return context
}
