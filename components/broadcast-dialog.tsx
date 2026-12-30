'use client'

import { useState } from 'react'
import type { BroadcastPayload, BroadcastSlide } from '@/types/api/broadcast'
import { CampusWalk } from './campus-walk'
import { primary, Sheet } from './settings/controls'

type Props = { isOpen: boolean; onClose: () => void; payload: BroadcastPayload | null }

export function BroadcastDialog({ isOpen, onClose, payload }: Props) {
  return isOpen && payload?.slides.length ? (
    <Announcement slides={payload.slides} close={onClose} />
  ) : null
}

const ownPicture = ({ image }: BroadcastSlide) =>
  image && !image.startsWith('/onboarding-artwork/') ? image : null

function Announcement({ slides, close }: { slides: BroadcastSlide[]; close: () => void }) {
  const [at, setAt] = useState(0)
  const picture = ownPicture(slides[at]!)
  const last = at === slides.length - 1
  return (
    <Sheet
      close={close}
      title={slides[at]!.title}
      cover={
        <div className="relative h-64 overflow-hidden sm:h-72">
          {picture ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={picture} alt="" className="size-full object-cover" />
          ) : (
            <CampusWalk at={at % 2 ? 'library' : 'tower'} moon={false} />
          )}
        </div>
      }
    >
      <div className="grid">
        {slides.map(({ title, text }, i) => (
          <div key={i} className={'[grid-area:1/1] ' + (i === at ? '' : 'invisible')}>
            <p
              aria-hidden
              className="text-balance text-[1.75rem] font-light leading-tight tracking-[-.03em]"
            >
              {title}
            </p>
            <p className="mt-2 whitespace-pre-line leading-relaxed text-muted-foreground">{text}</p>
          </div>
        ))}
      </div>
      <div className="flex items-center gap-2">
        <span className="flex-1 text-sm tabular-nums text-muted-foreground">
          {slides.length > 1 && `${at + 1} of ${slides.length}`}
        </span>
        {at > 0 && (
          <button className="min-h-11 px-3" onClick={() => setAt(at - 1)}>
            back
          </button>
        )}
        <button className={primary} onClick={() => (last ? close() : setAt(at + 1))}>
          {last ? 'got it' : 'next'}
        </button>
      </div>
    </Sheet>
  )
}
