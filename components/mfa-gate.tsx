'use client'

import dynamic from 'next/dynamic'
import { useSession } from 'next-auth/react'
import { useEffect } from 'react'
import { FrontDoor } from '@/components/front-door'
import { MFAProvider, preloadMfaStatus, useMFA } from '@/contexts/mfa-context'

function MFASplash() {
  return <FrontDoor title="the everything assistant" />
}

const MFAChallenge = dynamic(
  () => import('@/components/mfa-challenge').then(mod => mod.MFAChallenge),
  { ssr: false, loading: () => <MFASplash /> }
)

function MFAGateInner({ children }: { children: React.ReactNode }) {
  const { data: session, status } = useSession()
  const { requiresMFA, isMFAVerified } = useMFA()
  const needsChallenge = Boolean(session?.user) && requiresMFA && !isMFAVerified

  useEffect(() => {
    if (needsChallenge) preloadMfaStatus()
  }, [needsChallenge])

  if (!session && status === 'loading') {
    return <MFASplash />
  }

  if (!session?.user) {
    return <>{children}</>
  }

  if (requiresMFA && !isMFAVerified) {
    return (
      <div className="fixed inset-0 z-50">
        <MFAChallenge />
      </div>
    )
  }

  return <>{children}</>
}

export function MFAGate({ children }: { children: React.ReactNode }) {
  return (
    <MFAProvider>
      <MFAGateInner>{children}</MFAGateInner>
    </MFAProvider>
  )
}
