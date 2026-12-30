'use client'

import * as React from 'react'
import dynamic from 'next/dynamic'

const loadBody = () => import('@/components/chat-history-dialog-body')

const ChatHistoryDialogBody = dynamic(() => loadBody().then(mod => mod.ChatHistoryDialogBody), {
  ssr: false,
})

interface ChatHistoryDialogProps {
  open?: boolean
  onOpenChange?: (open: boolean) => void
}

export function ChatHistoryDialog({
  open: controlledOpen,
  onOpenChange: controlledOnOpenChange,
}: ChatHistoryDialogProps = {}) {
  const [internalOpen, setInternalOpen] = React.useState(false)
  const open = controlledOpen ?? internalOpen
  const setOpen = controlledOnOpenChange ?? setInternalOpen
  const [hasOpened, setHasOpened] = React.useState(open)

  if (open && !hasOpened) {
    setHasOpened(true)
  }

  React.useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setOpen(!open)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open, setOpen])

  React.useEffect(() => {
    const preload = () => {
      void loadBody()
    }
    if (typeof window.requestIdleCallback === 'function') {
      const id = window.requestIdleCallback(preload, { timeout: 8000 })
      return () => window.cancelIdleCallback(id)
    }
    const id = window.setTimeout(preload, 3000)
    return () => window.clearTimeout(id)
  }, [])

  if (!hasOpened) return null

  return <ChatHistoryDialogBody open={open} onOpenChange={setOpen} />
}
