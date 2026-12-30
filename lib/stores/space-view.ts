'use client'

import { create } from 'zustand'
import { generateUUID } from '@/lib/utils'

interface SpaceView {
  ready: boolean
  served: string | true | null
  home: string
  kept: { id: string; key: string } | null
  next: string | null
  waiting: boolean
}

export const useSpaceView = create<SpaceView>(() => ({
  ready: false,
  served: true,
  home: '',
  kept: null,
  next: null,
  waiting: false,
}))

export const isChatPath = (path: string) => path === '/' || /^\/chat\/[^/]+$/.test(path)
export const chatPath = (id: string) => '/chat/' + encodeURIComponent(id)

let timer: ReturnType<typeof setTimeout> | undefined

export function arrive() {
  clearTimeout(timer)
  useSpaceView.setState({ next: null, waiting: false })
}

export function expectPage(path: string) {
  clearTimeout(timer)
  useSpaceView.setState({ next: path, waiting: false })
  timer = setTimeout(() => useSpaceView.setState({ waiting: true }), 60)
}

export function openChat(path: string) {
  arrive()
  useSpaceView.setState(path === '/' ? { served: null, home: generateUUID() } : { served: null })
  if (window.location.pathname !== path) window.history.pushState(null, '', path)
}

export function keepChat(id: string, own: boolean) {
  const path = chatPath(id)
  useSpaceView.setState(view =>
    own ? { kept: { id, key: view.home }, home: generateUUID() } : { served: path }
  )
  window.history.pushState(null, '', path)
}

if (typeof window !== 'undefined')
  window.addEventListener('popstate', () => {
    arrive()
    useSpaceView.setState(view => ({ served: null, home: view.home || generateUUID() }))
  })
