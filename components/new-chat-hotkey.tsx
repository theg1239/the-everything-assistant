'use client'

import { useEffect } from 'react'
import { useGo } from '@/hooks/use-go'

export function NewChatHotkey() {
  const go = useGo()

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      const target = event.target instanceof HTMLElement ? event.target : null
      const isTyping =
        !!target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)

      const mod = event.metaKey || event.ctrlKey
      if (!mod) return

      if (event.shiftKey && (event.key === 'o' || event.key === 'O')) {
        event.preventDefault()
        go('/')
        return
      }

      if (!isTyping && (event.key === 'n' || event.key === 'N') && event.shiftKey) {
        event.preventDefault()
        go('/')
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [go])

  return null
}
