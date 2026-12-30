'use client'

import { useCallback, useRef, useState } from 'react'

const sitekey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim()

/** The silent browser check. Render `GuestTurnstile` while `sitekey` is set. */
export function useTurnstile() {
  const [open, setOpen] = useState(false)
  const token = useRef<string | null>(null)
  const waiter = useRef<((value: string | null) => void) | null>(null)
  const patience = useRef<number>(undefined)

  const onToken = useCallback((value: string | null) => {
    token.current = value
    waiter.current?.(value)
    waiter.current = null
  }, [])

  // People take longer than the silent check does.
  const onAsk = useCallback(() => window.clearTimeout(patience.current), [])

  /** Starts the check early, so it is done by the time it is needed. */
  const warm = useCallback(() => setOpen(true), [])

  /** One proof for one request, or null when the check failed. */
  async function prove() {
    if (!sitekey) return null
    setOpen(true)
    const proof =
      token.current ??
      (await new Promise<string | null>(resolve => {
        patience.current = window.setTimeout(() => onToken(null), 15000)
        waiter.current = value => {
          window.clearTimeout(patience.current)
          resolve(value)
        }
      }))
    onToken(null)
    setOpen(false)
    return proof
  }

  return {
    sitekey: open ? sitekey : undefined,
    needed: Boolean(sitekey),
    onToken,
    onAsk,
    warm,
    prove,
  }
}
