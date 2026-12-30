'use client'

import { useState } from 'react'
import type { BroadcastPayload } from '@/types/api/broadcast'
import { CampusWalk } from './campus-walk'
import { primary, Sheet } from './settings/controls'

type Props = { isOpen: boolean; onClose: () => void; payload: BroadcastPayload | null }

/** An announcement, one slide at a time. */
export function BroadcastDialog({ isOpen, onClose, payload }: Props) {
  return isOpen && payload?.slides.length ? (
    <Announcement slides={payload.slides} close={onClose} />
  ) : null
}

function Announcement({
  slides,
  close,
}: {
  slides: BroadcastPayload['slides']
  close: () => void
}) {
  const [at, setAt] = useState(0)
  const slide = slides[at]!
  const last = at === slides.length - 1
  // Announcements were given a stock painting unless someone picked a picture.
  const picture =
    !slide.image || slide.image.startsWith('/onboarding-artwork/') ? null : slide.image
  return (
    <Sheet title={slide.title} close={close}>
      <div className="relative h-64 overflow-hidden rounded-2xl">
        {picture ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={picture} alt="" className="size-full object-cover" />
        ) : (
          <CampusWalk at={at % 2 ? 'library' : 'tower'} />
        )}
      </div>
      <p className="whitespace-pre-line leading-relaxed text-muted-foreground">{slide.text}</p>
      <div className="flex items-center justify-between">
        <span className="text-sm tabular-nums text-muted-foreground">
          {slides.length > 1 && `${at + 1} of ${slides.length}`}
        </span>
        <button className={primary} onClick={() => (last ? close() : setAt(at + 1))}>
          {last ? 'got it' : 'next'}
        </button>
      </div>
    </Sheet>
  )
}
