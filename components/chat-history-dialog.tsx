'use client'

import * as React from 'react'
import type { ChatHistoryDialogBody } from '@/components/chat-history-dialog-body'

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
  const [Body, setBody] = React.useState<typeof ChatHistoryDialogBody>()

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
    if (Body) return
    const load = () =>
      void import('@/components/chat-history-dialog-body').then(mod =>
        setBody(() => mod.ChatHistoryDialogBody)
      )
    if (open) return load()
    if (typeof window.requestIdleCallback === 'function') {
      const id = window.requestIdleCallback(load, { timeout: 8000 })
      return () => window.cancelIdleCallback(id)
    }
    const id = window.setTimeout(load, 3000)
    return () => window.clearTimeout(id)
  }, [Body, open])

  return Body ? <Body open={open} onOpenChange={setOpen} /> : null
}
