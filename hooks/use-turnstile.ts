'use client'

import { useCallback, useRef, useState } from 'react'

const sitekey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim()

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

  const onAsk = useCallback(() => window.clearTimeout(patience.current), [])

  const warm = useCallback(() => setOpen(true), [])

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
