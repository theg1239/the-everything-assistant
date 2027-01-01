'use client'

import { useEffect, useState } from 'react'
import { useEarly } from '@/hooks/use-early'

const loadBody = () =>
  import('@/components/chat-history-dialog-body').then(mod => mod.ChatHistoryDialogBody)

export function ChatHistoryDialog() {
  const [open, setOpen] = useState(false)
  const Body = useEarly(loadBody, open)

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setOpen(open => !open)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  return Body ? <Body open={open} onOpenChange={setOpen} /> : null
}
