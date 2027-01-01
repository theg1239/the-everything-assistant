'use client'

import { useEffect, useRef, useState } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import { useMediaQuery } from '@/hooks/use-media-query'
import { ArrowLeft, OpenOut, Paper, X } from '@/components/icons'
import {
  closePaper,
  forgetPaper,
  openPaper,
  restorePapers,
  usePdfDock,
} from '@/lib/stores/pdf-dock'
import { Popover, PopoverContent, PopoverTrigger } from './ui/popover'

const ownStep = { capture: true, once: true }

function swallow(event: Event) {
  event.stopImmediatePropagation()
}

export default function PdfDock() {
  const current = usePdfDock(dock => dock.current)
  const phone = useMediaQuery('(max-width: 999px)')
  const opener = useRef<HTMLElement | null>(null)
  const active = !!current

  useEffect(restorePapers, [])

  useEffect(() => {
    if (!active || !phone) return
    window.history.pushState({ ...window.history.state, paperOpen: true }, '', location.href)
    const back = (event: Event) => {
      swallow(event)
      closePaper()
    }
    window.addEventListener('popstate', back, ownStep)
    return () => {
      window.removeEventListener('popstate', back, true)
      if (!window.history.state?.paperOpen) return
      window.addEventListener('popstate', swallow, ownStep)
      window.history.back()
    }
  }, [active, phone])

  if (!current) return null
  const name = current.title || 'paper'
  return (
    <Dialog.Root
      open
      modal={phone}
      onOpenChange={open => {
        if (!open) closePaper()
      }}
    >
      <Dialog.Portal>
        <Dialog.Content
          data-paper-reader=""
          aria-describedby={undefined}
          className="fixed inset-0 z-[68] flex flex-col gap-3 bg-background p-4 min-[1000px]:inset-[14px_14px_14px_auto] min-[1000px]:w-[calc(min(38vw,600px)-28px)] min-[1000px]:rounded-[24px] min-[1000px]:bg-popover min-[1000px]:p-[1.375rem] min-[1000px]:shadow-float"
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
              aria-label={phone ? 'back' : 'close paper'}
            >
              {phone ? <ArrowLeft size={19} /> : <X size={19} />}
            </Dialog.Close>
            <Dialog.Title className="min-w-0 flex-1 truncate font-semibold" title={name}>
              {name}
            </Dialog.Title>
            <a
              className="chat-icon"
              href={current.url}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="open paper in new tab"
            >
              <OpenOut size={18} />
            </a>
          </div>
          <iframe
            className="min-h-0 w-full flex-1 rounded-lg bg-white"
            key={current.url}
            title={name}
            src={current.url}
            allow="fullscreen"
          />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

export function PdfDockButton() {
  const files = usePdfDock(dock => dock.files)
  const [open, setOpen] = useState(false)
  if (!files.length) return null
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger aria-label="open papers">
        <Paper size={18} />
      </PopoverTrigger>
      <PopoverContent
        align="end"
        className="max-h-[70dvh] overflow-y-auto rounded-[20px] p-3 shadow-float"
      >
        {files.map(file => (
          <div key={file.url} className="flex items-center">
            <button
              className="min-h-11 min-w-0 flex-1 truncate text-left text-sm"
              onClick={() => {
                setOpen(false)
                openPaper(file)
              }}
            >
              {file.title || 'paper'}
            </button>
            <button
              className="chat-icon"
              aria-label={`remove ${file.title || 'paper'}`}
              onClick={() => forgetPaper(file.url)}
            >
              <X size={16} />
            </button>
          </div>
        ))}
      </PopoverContent>
    </Popover>
  )
}
