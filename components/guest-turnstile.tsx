'use client'

import { useEffect, useRef, useState } from 'react'
import Script from 'next/script'

declare global {
  interface Window {
    turnstile?: {
      render: (
        container: HTMLElement,
        options: {
          sitekey: string
          appearance: 'interaction-only'
          callback: (token: string) => void
          'expired-callback': () => void
          'error-callback': () => void
        }
      ) => string
      remove: (id: string) => void
    }
  }
}

export function GuestTurnstile({
  sitekey,
  onToken,
}: {
  sitekey: string
  onToken: (token: string | null) => void
}) {
  const ref = useRef<HTMLDivElement>(null)
  const [ready, setReady] = useState(false)
  useEffect(() => {
    const api = window.turnstile
    if (!ready || !ref.current || !api) return
    const id = api.render(ref.current, {
      sitekey,
      appearance: 'interaction-only',
      callback: onToken,
      'expired-callback': () => onToken(null),
      'error-callback': () => onToken(null),
    })
    return () => api.remove(id)
  }, [ready, sitekey, onToken])

  return (
    <>
      <Script
        src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"
        onReady={() => setReady(true)}
        onError={() => onToken(null)}
      />
      <div ref={ref} className="flex justify-center empty:hidden" />
    </>
  )
}
