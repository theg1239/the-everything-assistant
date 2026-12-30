'use client'

import { create } from 'zustand'

interface ChatStoreState {
  showFullChat: boolean
  lastUserMessage: string
  thinkHarder: boolean
  setShowFullChat: (value: boolean) => void
  setLastUserMessage: (value: string) => void
  setThinkHarder: (value: boolean) => void
  reset: () => void
}

export const useChatStore = create<ChatStoreState>(set => ({
  showFullChat: false,
  lastUserMessage: '',
  thinkHarder: false,
  setShowFullChat: showFullChat => set({ showFullChat }),
  setLastUserMessage: lastUserMessage => set({ lastUserMessage }),
  setThinkHarder: thinkHarder => set({ thinkHarder }),
  reset: () => set({ showFullChat: false, lastUserMessage: '', thinkHarder: false }),
}))
