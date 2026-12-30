'use client'

import { useEffect, useRef, useState } from 'react'
import { usePathname } from 'next/navigation'
import * as Dialog from '@radix-ui/react-dialog'
import { pdfUrlForFrame } from '@/lib/output-url'
import { useMediaQuery } from '@/hooks/use-media-query'
import { ArrowLeft, ExternalLink, FileText, X } from 'lucide-react'
import { usePdfDock } from '@/contexts/pdf-dock-context'
import { Popover, PopoverContent, PopoverTrigger } from './ui/popover'

export default function PdfDock() {
  const { items, minimizePdf } = usePdfDock()
  const path = usePathname()
  const phone = useMediaQuery('(max-width: 999px)')
  const paper = items.find(item => item.isOpen)
  const url = pdfUrlForFrame(paper?.url)
  const opener = useRef<HTMLElement | null>(null)
  const close = useRef<() => void>(() => {})
  close.current = () => {
    for (const item of items) if (item.isOpen) minimizePdf(item.id)
  }

  const active = !!url && (path === '/' || path.startsWith('/chat/') || path.startsWith('/share/'))
  useEffect(() => {
    if (!active || !phone) return
    window.history.pushState({ ...window.history.state, paperOpen: true }, '', location.href)
    const back = () => close.current()
    window.addEventListener('popstate', back)
    return () => {
      window.removeEventListener('popstate', back)
      if (window.history.state?.paperOpen) window.history.back()
    }
  }, [active, phone])

  if (!active || !paper || !url) return null
  return (
    <Dialog.Root
      open
      modal={phone}
      onOpenChange={open => {
        if (!open) close.current()
      }}
    >
      <Dialog.Portal>
        <Dialog.Content
          data-paper-reader=""
          aria-describedby={undefined}
          className="fixed inset-0 z-[60] flex flex-col gap-3 bg-background p-4 min-[1000px]:inset-[14px_14px_14px_auto] min-[1000px]:w-[calc(min(38vw,600px)-28px)] min-[1000px]:rounded-[24px] min-[1000px]:bg-popover min-[1000px]:p-[22px] min-[1000px]:shadow-float"
          onOpenAutoFocus={() => {
            opener.current =
              document.activeElement instanceof HTMLElement ? document.activeElement : null
          }}
          onCloseAutoFocus={event => {
            event.preventDefault()
            opener.current?.focus({ preventScroll: true })
          }}
          onInteractOutside={event => {
            if (!phone) event.preventDefault()
          }}
        >
          <div className="flex items-center gap-2">
            <Dialog.Close
              className="chat-icon min-[1000px]:order-last"
              aria-label={phone ? 'back to chat' : 'close paper'}
            >
              {phone ? <ArrowLeft size={19} /> : <X size={19} />}
            </Dialog.Close>
            <Dialog.Title className="min-w-0 flex-1 truncate font-semibold" title={paper.title}>
              {paper.title || 'paper'}
            </Dialog.Title>
            <a
              className="chat-icon"
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="open paper in new tab"
            >
              <ExternalLink size={18} />
            </a>
          </div>
          <iframe
            className="min-h-0 w-full flex-1 rounded-lg bg-white"
            key={url}
            title={paper.title || 'paper'}
            src={url}
          />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

export function PdfDockButton() {
  const { items, openPdf, removePdf, minimizePdf } = usePdfDock()
  const [open, setOpen] = useState(false)
  if (!items.length) return null
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger aria-label="open papers">
        <FileText size={18} />
      </PopoverTrigger>
      <PopoverContent
        align="end"
        className="max-h-[70dvh] overflow-y-auto rounded-[20px] p-3 shadow-float"
      >
        {items.map(item => (
          <div key={item.id} className="flex items-center border-b last:border-0">
            <button
              className="min-h-11 min-w-0 flex-1 truncate text-left text-sm"
              onClick={() => {
                setOpen(false)
                for (const other of items)
                  if (other.id !== item.id && other.isOpen) minimizePdf(other.id)
                openPdf(item.id)
              }}
            >
              {item.title || item.url}
            </button>
            <button
              className="chat-icon"
              aria-label={`remove ${item.title || 'paper'}`}
              onClick={() => removePdf(item.id)}
            >
              <X size={16} />
            </button>
          </div>
        ))}
      </PopoverContent>
    </Popover>
  )
}
