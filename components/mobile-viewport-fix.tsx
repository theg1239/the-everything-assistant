'use client'

import { useEffect } from 'react'

/** iOS keeps the layout height while the keyboard is open. Follow the visible height instead. */
export default function MobileViewportFix() {
  useEffect(() => {
    const viewport = window.visualViewport
    if (!viewport) return
    function fit() {
      if (!viewport || viewport.scale !== 1) return
      document.documentElement.style.setProperty('--app-height', viewport.height + 'px')
      // Pages longer than the screen keep their place.
      if (document.documentElement.scrollHeight <= window.innerHeight) window.scrollTo(0, 0)
    }
    fit()
    viewport.addEventListener('resize', fit)
    return () => viewport.removeEventListener('resize', fit)
  }, [])
  return null
}
