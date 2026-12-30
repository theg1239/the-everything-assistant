'use client'

import { useEffect, useRef, useState } from 'react'
import { useTheme } from 'next-themes'
import { TURNSTILE_TEST_SITE_KEY_PASS } from '@/lib/guest-turnstile'

interface TurnstileRenderOptions {
  sitekey: string
  theme?: 'light' | 'dark' | 'auto'
  appearance?: 'always' | 'execute' | 'interaction-only'
  execution?: 'render' | 'execute'
  callback?: (token: string) => void
  'expired-callback'?: () => void
  'error-callback'?: () => void
}

interface TurnstileApi {
  render: (container: HTMLElement, options: TurnstileRenderOptions) => string
  reset: (widgetId?: string) => void
  remove: (widgetId?: string) => void
}

declare global {
  interface Window {
    turnstile?: TurnstileApi
  }
}

const TURNSTILE_SCRIPT_ID = 'cf-turnstile-script'
const TURNSTILE_SCRIPT_SRC =
  'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'

let scriptPromise: Promise<TurnstileApi | null> | null = null

function loadTurnstileScript(): Promise<TurnstileApi | null> {
  if (typeof window === 'undefined') return Promise.resolve(null)
  if (window.turnstile) return Promise.resolve(window.turnstile)
  if (scriptPromise) return scriptPromise

  scriptPromise = new Promise(resolve => {
    const existing = document.getElementById(TURNSTILE_SCRIPT_ID) as HTMLScriptElement | null
    if (existing) {
      existing.addEventListener('load', () => resolve(window.turnstile ?? null), { once: true })
      existing.addEventListener('error', () => resolve(null), { once: true })
      return
    }
    const script = document.createElement('script')
    script.id = TURNSTILE_SCRIPT_ID
    script.src = TURNSTILE_SCRIPT_SRC
    script.async = true
    script.defer = true
    script.onload = () => resolve(window.turnstile ?? null)
    script.onerror = () => {
      scriptPromise = null
      resolve(null)
    }
    document.head.appendChild(script)
  })

  return scriptPromise
}

function resolveClientSiteKey(): string | null {
  const configured = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim()
  if (configured) return configured
  if (process.env.NODE_ENV === 'production') return null
  return TURNSTILE_TEST_SITE_KEY_PASS
}

interface GuestTurnstileProps {
  /** Only loads the Turnstile script once `active` becomes true (typing intent). */
  active: boolean
  resetKey: number
  onToken: (token: string | null) => void
  onError?: () => void
}

/**
 * Lazy-loaded Cloudflare Turnstile in `interaction-only` mode:
 * - Zero script loaded during initial render / first paint
 * - Loads on first composer focus, typing, or suggestion click
 * - Invisible when passing silently; reveals compact inline challenge only if requested
 */
export function GuestTurnstile({ active, resetKey, onToken, onError }: GuestTurnstileProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const widgetIdRef = useRef<string | null>(null)
  const onTokenRef = useRef(onToken)
  const onErrorRef = useRef(onError)
  const { resolvedTheme } = useTheme()
  const [mountedWidget, setMountedWidget] = useState(false)

  onTokenRef.current = onToken
  onErrorRef.current = onError

  useEffect(() => {
    if (!active) return
    const siteKey = resolveClientSiteKey()
    if (!siteKey) {
      onErrorRef.current?.()
      return
    }

    let cancelled = false

    void loadTurnstileScript().then(api => {
      if (cancelled) return
      if (!api || !containerRef.current) {
        onErrorRef.current?.()
        return
      }
      if (widgetIdRef.current) {
        try {
          api.remove(widgetIdRef.current)
        } catch {}
        widgetIdRef.current = null
      }
      try {
        const theme: 'light' | 'dark' = resolvedTheme === 'light' ? 'light' : 'dark'
        widgetIdRef.current = api.render(containerRef.current, {
          sitekey: siteKey,
          theme,
          appearance: 'interaction-only',
          execution: 'render',
          callback: token => onTokenRef.current(token),
          'expired-callback': () => onTokenRef.current(null),
          'error-callback': () => {
            onTokenRef.current(null)
            onErrorRef.current?.()
          },
        })
        setMountedWidget(true)
      } catch {
        onErrorRef.current?.()
      }
    })

    return () => {
      cancelled = true
      if (widgetIdRef.current && window.turnstile) {
        try {
          window.turnstile.remove(widgetIdRef.current)
        } catch {}
        widgetIdRef.current = null
      }
    }
  }, [active, resolvedTheme])

  useEffect(() => {
    if (!active || !mountedWidget || resetKey === 0) return
    if (widgetIdRef.current && window.turnstile) {
      try {
        window.turnstile.reset(widgetIdRef.current)
      } catch {}
    }
  }, [active, mountedWidget, resetKey])

  if (!active) return null

  return (
    <div
      ref={containerRef}
      className="flex justify-center empty:hidden pt-2"
      aria-label="Browser verification"
    />
  )
}
