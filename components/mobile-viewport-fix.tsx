'use client'

import { useEffect } from 'react'

export default function MobileViewportFix() {
  useEffect(() => {
    const viewport = window.visualViewport
    if (!viewport) return
    function fit() {
      if (!viewport || viewport.scale !== 1) return
      document.documentElement.style.setProperty('--app-height', viewport.height + 'px')
      if (document.documentElement.scrollHeight <= window.innerHeight) window.scrollTo(0, 0)
    }
    fit()
    viewport.addEventListener('resize', fit)
    return () => viewport.removeEventListener('resize', fit)
  }, [])
  return null
}
