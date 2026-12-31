'use client'

import { useState, useEffect } from 'react'
import { createPortal } from 'react-dom'
import { ChatAdd } from '@/components/icons'
interface SelectionMenuProps {
  containerRef: React.RefObject<HTMLElement | null>
  onQuote: (text: string) => void
}

export function SelectionMenu({ containerRef, onQuote }: SelectionMenuProps) {
  const [position, setPosition] = useState<{ x: number; y: number } | null>(null)
  const [selectedText, setSelectedText] = useState('')

  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    const handleSelectionChange = () => {
      const selection = window.getSelection()
      if (!selection || selection.isCollapsed) {
        setPosition(null)
        setSelectedText('')
        return
      }

      const range = selection.getRangeAt(0)

      if (!container.contains(range.commonAncestorContainer)) {
        return
      }

      const text = selection.toString().trim()
      if (!text) {
        setPosition(null)
        setSelectedText('')
        return
      }

      const rect = range.getBoundingClientRect()
      const composer = document.querySelector('.chat-compose')?.getBoundingClientRect()
      if (composer && matchMedia('(pointer: coarse)').matches)
        setPosition({ x: window.innerWidth / 2, y: composer.top - 8 })
      else if (rect.bottom < 60 || rect.top > window.innerHeight) setPosition(null)
      else
        setPosition({
          x: Math.min(window.innerWidth - 62, Math.max(62, rect.left + rect.width / 2)),
          y: Math.max(52, rect.top - 4),
        })
      setSelectedText(text)
    }

    document.addEventListener('selectionchange', handleSelectionChange)

    window.addEventListener('scroll', handleSelectionChange, { capture: true, passive: true })

    return () => {
      document.removeEventListener('selectionchange', handleSelectionChange)
      window.removeEventListener('scroll', handleSelectionChange, { capture: true })
    }
  }, [containerRef])

  if (!position) return null

  return createPortal(
    <button
      className="fixed z-50 flex min-h-11 -translate-x-1/2 -translate-y-full items-center gap-2 rounded-full bg-popover px-4 text-sm shadow-float"
      style={{
        left: position.x,
        top: position.y,
      }}
      onMouseDown={event => event.preventDefault()}
      onClick={() => {
        onQuote(selectedText)
        window.getSelection()?.removeAllRanges()
        setPosition(null)
      }}
    >
      <ChatAdd className="w-3.5 h-3.5" />
      quote
    </button>,
    document.body
  )
}
