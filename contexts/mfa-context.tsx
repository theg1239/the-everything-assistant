'use client'

import React, { createContext, useContext, useRef, useState } from 'react'
import dynamic from 'next/dynamic'
import { useSession } from 'next-auth/react'
import { usePathname } from 'next/navigation'
import { safeReturnPath } from '@/lib/safe-return-path'
import { readJson } from '@/lib/http'
import { mfaStatusResponseSchema, type MfaStatusResponse } from '@/types/api/mfa'

interface MFAContextType {
  /** The signed-in user has MFA enabled. */
  requiresMFA: boolean
  /** This session passed MFA server-side (or MFA isn't required). */
  isMFAVerified: boolean
  /**
   * Call after the MFA challenge succeeded (the server has recorded it): refreshes the
   * session and re-renders server components.
   */
  completeVerification: () => Promise<void>
  /**
   * Shows the MFA challenge as a dialog for a step-up (sensitive change). Resolves `true` once
   * verified, `false` if the user cancels.
   */
  requestStepUp: () => Promise<boolean>
}

async function fetchMfaStatus(): Promise<MfaStatusResponse> {
  const response = await fetch('/api/user/mfa')
  if (!response.ok) throw new Error('Failed to fetch MFA status')
  return readJson(response, mfaStatusResponseSchema)
}

/** How long a preloaded status may wait for the challenge to mount and take it. */
const MFA_STATUS_PRELOAD_TTL_MS = 10_000

let preloadedMfaStatus: { request: Promise<MfaStatusResponse>; startedAt: number } | null = null

/**
 * Starts `GET /api/user/mfa` ahead of the (lazily loaded) challenge, so the request runs while its
 * bundle downloads instead of after it mounts. The challenge takes it via {@link loadMfaStatus}.
 */
export function preloadMfaStatus(): void {
  if (preloadedMfaStatus && Date.now() - preloadedMfaStatus.startedAt < MFA_STATUS_PRELOAD_TTL_MS) {
    return
  }
  const request = fetchMfaStatus()
  // Failures surface in whoever takes the request.
  request.catch(() => undefined)
  preloadedMfaStatus = { request, startedAt: Date.now() }
}

/** The MFA status: the recent preload if there is one (consumed once), otherwise a fresh read. */
export function loadMfaStatus(): Promise<MfaStatusResponse> {
  const preloaded = preloadedMfaStatus
  preloadedMfaStatus = null
  if (preloaded && Date.now() - preloaded.startedAt < MFA_STATUS_PRELOAD_TTL_MS) {
    return preloaded.request
  }
  return fetchMfaStatus()
}

const MFAContext = createContext<MFAContextType | undefined>(undefined)

// Only loaded when a step-up is actually requested.
const MfaStepUpDialog = dynamic(
  () => import('@/components/mfa-challenge').then(mod => mod.MfaStepUpDialog),
  { ssr: false }
)

/**
 * MFA state comes from the server: the session callback exposes `mfaRequired`/`mfaVerified`
 * (backed by a per-session server-side record), and `auth()` rejects unverified sessions, so
 * nothing here is trusted for access control; it only decides what to render.
 */
export function MFAProvider({ children }: { children: React.ReactNode }) {
  const { data: session } = useSession()
  const pathname = usePathname()
  const [stepUpOpen, setStepUpOpen] = useState(false)
  const pendingStepUps = useRef<Array<(verified: boolean) => void>>([])

  const requiresMFA = session?.user?.mfaRequired === true
  const isMFAVerified =
    Boolean(session?.user) && (!requiresMFA || session?.user?.mfaVerified === true)

  const completeVerification = async () => {
    // One clean load. Refreshing in place would show the page behind the challenge first.
    const next = new URLSearchParams(window.location.search).get('callbackUrl')
    if (pathname === '/login') window.location.replace(safeReturnPath(next ?? undefined))
    else window.location.reload()
    await new Promise(() => {})
  }

  const settleStepUp = (verified: boolean) => {
    setStepUpOpen(false)
    const waiting = pendingStepUps.current
    pendingStepUps.current = []
    for (const resolve of waiting) resolve(verified)
  }

  const requestStepUp = () => {
    return new Promise<boolean>(resolve => {
      pendingStepUps.current.push(resolve)
      if (!stepUpOpen) preloadMfaStatus()
      setStepUpOpen(true)
    })
  }

  return (
    <MFAContext.Provider
      value={{
        requiresMFA,
        isMFAVerified,
        completeVerification,
        requestStepUp,
      }}
    >
      {children}
      {stepUpOpen && (
        <MfaStepUpDialog
          onVerified={() => settleStepUp(true)}
          onCancel={() => settleStepUp(false)}
        />
      )}
    </MFAContext.Provider>
  )
}

export function useMFA() {
  const context = useContext(MFAContext)
  if (context === undefined) {
    throw new Error('useMFA must be used within an MFAProvider')
  }
  return context
}
