import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, ExternalLink, Minus } from 'lucide-react'
import { usePdfDock } from '@/contexts/pdf-dock-context'
import { pdfUrlForFrame } from '@/lib/output-url'
import { asRecord } from '../narrow'

export function PaperReader() {
  const { items, minimizePdf, removePdf } = usePdfDock()
  const dialog = useRef<HTMLDialogElement>(null)
  const [url, setUrl] = useState<string>()
  const paper = items.find(p => p.url === url)

  useEffect(() => {
    function open(event: Event) {
      // Several saved answers can listen to the same dock.
      if (document.querySelector('dialog[data-paper-reader][open]')) return
      const detail = event instanceof CustomEvent ? asRecord(event.detail) : null
      const target =
        event.type === 'pdf-dock:open' ? items.find(p => p.id === detail?.id)?.url : detail?.url
      const safe = pdfUrlForFrame(target)
      if (!safe) return
      setUrl(safe)
      dialog.current?.showModal()
    }
    window.addEventListener('pdf-dock:open', open)
    window.addEventListener('pdf-dock:open-by-url', open)
    return () => {
      window.removeEventListener('pdf-dock:open', open)
      window.removeEventListener('pdf-dock:open-by-url', open)
    }
  }, [items])

  return (
    <dialog
      ref={dialog}
      data-paper-reader
      aria-label={paper?.title || 'document reader'}
      onClose={event => {
        if (paper) {
          if (event.currentTarget.returnValue === 'remove') removePdf(paper.id)
          else minimizePdf(paper.id)
        }
        event.currentTarget.returnValue = ''
        setUrl(undefined)
      }}
      className="fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none flex-col gap-3 bg-popover p-4 text-foreground shadow-float open:flex backdrop:bg-transparent min-[1000px]:m-3.5 min-[1000px]:ml-auto min-[1000px]:h-[calc(100dvh-28px)] min-[1000px]:w-[min(38vw,600px)] min-[1000px]:rounded-3xl min-[1000px]:p-[22px]"
    >
      {url && (
        <>
          <form method="dialog" className="flex items-center gap-2">
            <button
              className="grid size-11 shrink-0 place-items-center"
              value="remove"
              aria-label="back to results"
            >
              <ArrowLeft size={18} aria-hidden />
            </button>
            <h2 className="min-w-0 flex-1 text-sm font-semibold [overflow-wrap:anywhere]">
              {paper?.title || 'document'}
            </h2>
            <a
              className="grid size-11 shrink-0 place-items-center"
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="open in a new tab"
            >
              <ExternalLink size={18} aria-hidden />
            </a>
            <button
              className="grid size-11 shrink-0 place-items-center"
              value="minimize"
              aria-label="minimize document"
            >
              <Minus size={18} aria-hidden />
            </button>
          </form>
          <iframe
            src={url}
            title={paper?.title || 'document'}
            className="min-h-0 w-full flex-1 rounded-lg bg-white"
            allow="fullscreen"
          />
        </>
      )}
    </dialog>
  )
}
