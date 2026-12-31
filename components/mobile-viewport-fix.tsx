'use client'

import { useEffect } from 'react'

const typable = ':is(input, textarea, select):enabled, [contenteditable=true]'

export default function MobileViewportFix() {
  useEffect(() => {
    const viewport = window.visualViewport
    if (!viewport) return
    const { style } = document.documentElement
    let settle: number[] = []
    let height = 0
    function fit() {
      if (!viewport) return
      const field = document.activeElement
      if (!field?.matches(typable)) {
        height = 0
        style.removeProperty('--app-height')
        style.removeProperty('--app-top')
      } else if (viewport.scale === 1) {
        style.setProperty('--app-height', viewport.height + 'px')
        style.setProperty('--app-top', viewport.offsetTop + 'px')
        if (height !== viewport.height) field.scrollIntoView({ block: 'nearest' })
        height = viewport.height
      }
      if (document.documentElement.scrollHeight <= window.innerHeight) window.scrollTo(0, 0)
    }
    function follow(event: Event) {
      if (event.type !== 'focusout') fit()
      settle.forEach(clearTimeout)
      settle = [100, 350, 1000].map(wait => window.setTimeout(fit, wait))
    }
    function keepTyping(event: MouseEvent) {
      const field = document.activeElement
      if (!field?.matches(typable) || !(event.target instanceof Element)) return
      const button = event.target.closest('button')
      if (button && ['form', '.music'].some(near => field.closest(near)?.contains(button)))
        event.preventDefault()
    }
    const leave = new AbortController()
    const { signal } = leave
    viewport.addEventListener('resize', follow, { signal })
    viewport.addEventListener('scroll', follow, { signal })
    document.addEventListener('mousedown', keepTyping, { signal })
    document.addEventListener('focusin', follow, { signal })
    document.addEventListener('focusout', follow, { signal })
    return () => {
      settle.forEach(clearTimeout)
      leave.abort()
    }
  }, [])
  return null
}
