'use client'

import { useState } from 'react'
import { FileText, X } from 'lucide-react'
import { usePdfDock } from '@/contexts/pdf-dock-context'
import { Popover, PopoverContent, PopoverTrigger } from './ui/popover'

export default function PdfDock() {
  return null
}

export function PdfDockButton() {
  const { items, openPdf, removePdf } = usePdfDock()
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
