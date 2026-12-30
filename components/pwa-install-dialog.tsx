'use client'

import { useEffect, useState } from 'react'
import { CampusWalk } from './campus-walk'
import { primary, Sheet } from './settings/controls'
import { hasSeenTutorial } from './tutorial'

const seen = 'seen-pwa-install-prompt'

/** iPhones only add a site to the home screen by hand, so say how once. */
export function PWAInstallDialog() {
  const [open, setOpen] = useState(false)
  useEffect(() => {
    if (
      /iPad|iPhone|iPod/.test(navigator.userAgent) &&
      !window.matchMedia('(display-mode: standalone)').matches &&
      hasSeenTutorial() &&
      !localStorage.getItem(seen)
    )
      setOpen(true)
  }, [])
  if (!open) return null
  const close = () => {
    localStorage.setItem(seen, 'true')
    setOpen(false)
  }
  return (
    <Sheet title="keep it on your home screen" close={close}>
      <div className="relative h-72 overflow-hidden rounded-2xl">
        <CampusWalk at="block" moon={false} />
      </div>
      <p className="text-muted-foreground">tap share, then “add to home screen”.</p>
      <button className={primary + ' w-full'} onClick={close}>
        got it
      </button>
    </Sheet>
  )
}
