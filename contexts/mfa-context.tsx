'use client'

import React, { createContext, useContext, useRef, useState } from 'react'
import { useSession } from 'next-auth/react'
import { usePathname } from 'next/navigation'
import { useEarly } from '@/hooks/use-early'
import { safeReturnPath } from '@/lib/safe-return-path'
import { readJson } from '@/lib/http'
import { mfaStatusResponseSchema, type MfaStatusResponse } from '@/types/api/mfa'

interface MFAContextType {
  requiresMFA: boolean
  isMFAVerified: boolean
  completeVerification: () => Promise<void>
  requestStepUp: () => Promise<boolean>
}

async function fetchMfaStatus(): Promise<MfaStatusResponse> {
  const response = await fetch('/api/user/mfa')
  if (!response.ok) throw new Error('Failed to fetch MFA status')
  return readJson(response, mfaStatusResponseSchema)
}

const MFA_STATUS_PRELOAD_TTL_MS = 10_000

let preloadedMfaStatus: { request: Promise<MfaStatusResponse>; startedAt: number } | null = null

export function preloadMfaStatus(): void {
  if (preloadedMfaStatus && Date.now() - preloadedMfaStatus.startedAt < MFA_STATUS_PRELOAD_TTL_MS) {
    return
  }
  const request = fetchMfaStatus()
  request.catch(() => undefined)
  preloadedMfaStatus = { request, startedAt: Date.now() }
}

export function loadMfaStatus(): Promise<MfaStatusResponse> {
  const preloaded = preloadedMfaStatus
  preloadedMfaStatus = null
  if (preloaded && Date.now() - preloaded.startedAt < MFA_STATUS_PRELOAD_TTL_MS) {
    return preloaded.request
  }
  return fetchMfaStatus()
}

const MFAContext = createContext<MFAContextType | undefined>(undefined)

const loadStepUp = () => import('@/components/mfa-challenge').then(mod => mod.MfaStepUpDialog)

export function MFAProvider({ children }: { children: React.ReactNode }) {
  const { data: session } = useSession()
  const pathname = usePathname()
  const [stepUpOpen, setStepUpOpen] = useState(false)
  const MfaStepUpDialog = useEarly(loadStepUp, stepUpOpen, false)
  const pendingStepUps = useRef<Array<(verified: boolean) => void>>([])

  const requiresMFA = session?.user?.mfaRequired === true
  const isMFAVerified =
    Boolean(session?.user) && (!requiresMFA || session?.user?.mfaVerified === true)

  const completeVerification = async () => {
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
      {stepUpOpen && MfaStepUpDialog && (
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
