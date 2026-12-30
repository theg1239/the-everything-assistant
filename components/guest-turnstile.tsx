'use client'

import { useEffect, useRef, useState } from 'react'
import Script from 'next/script'
import { useTheme } from 'next-themes'

declare global {
  interface Window {
    turnstile?: {
      render: (
        container: HTMLElement,
        options: {
          sitekey: string
          appearance: 'interaction-only'
          theme: 'light' | 'dark'
          callback: (token: string) => void
          'expired-callback': () => void
          'error-callback': () => void
          'before-interactive-callback': () => void
        }
      ) => string
      remove: (id: string) => void
    }
  }
}

export function GuestTurnstile({
  sitekey,
  onToken,
  onAsk,
}: {
  sitekey: string
  onToken: (token: string | null) => void
  /** The visitor has been shown a box to tick. */
  onAsk: () => void
}) {
  const ref = useRef<HTMLDivElement>(null)
  const [ready, setReady] = useState(false)
  const theme = useTheme().resolvedTheme === 'light' ? 'light' : 'dark'
  useEffect(() => {
    const api = window.turnstile
    if (!ready || !ref.current || !api) return
    const id = api.render(ref.current, {
      sitekey,
      appearance: 'interaction-only',
      theme,
      callback: onToken,
      'expired-callback': () => onToken(null),
      'error-callback': () => onToken(null),
      'before-interactive-callback': onAsk,
    })
    return () => api.remove(id)
  }, [ready, sitekey, theme, onToken, onAsk])

  return (
    <>
      <Script
        src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"
        onReady={() => setReady(true)}
        onError={() => onToken(null)}
      />
      <div ref={ref} className="flex justify-center pt-3 empty:hidden" />
    </>
  )
}
