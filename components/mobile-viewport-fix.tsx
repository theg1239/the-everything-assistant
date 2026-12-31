'use client'

import { useEffect } from 'react'

const typable = 'input, textarea, select, [contenteditable=true]'

export default function MobileViewportFix() {
  useEffect(() => {
    const viewport = window.visualViewport
    if (!viewport) return
    const { style } = document.documentElement
    let settle: number[] = []
    function fit() {
      if (!viewport) return
      if (!document.activeElement?.matches(typable)) {
        style.removeProperty('--app-height')
        style.removeProperty('--app-top')
      } else if (viewport.scale === 1) {
        style.setProperty('--app-height', viewport.height + 'px')
        style.setProperty('--app-top', viewport.offsetTop + 'px')
      }
      if (document.documentElement.scrollHeight <= window.innerHeight) window.scrollTo(0, 0)
    }
    function follow(event: Event) {
      if (event.type !== 'focusout') fit()
      settle.forEach(clearTimeout)
      settle = [100, 350, 1000].map(wait => window.setTimeout(fit, wait))
    }
    const leave = new AbortController()
    const { signal } = leave
    viewport.addEventListener('resize', follow, { signal })
    viewport.addEventListener('scroll', follow, { signal })
    document.addEventListener('focusin', follow, { signal })
    document.addEventListener('focusout', follow, { signal })
    return () => {
      settle.forEach(clearTimeout)
      leave.abort()
    }
  }, [])
  return null
}
