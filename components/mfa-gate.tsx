'use client'

import dynamic from 'next/dynamic'
import { useSession } from 'next-auth/react'
import { useEffect } from 'react'
import { MFAProvider, preloadMfaStatus, useMFA } from '@/contexts/mfa-context'

/** Static splash shown while the session or the challenge bundle is loading. */
function MFASplash() {
  return (
    <div role="status" className="grid min-h-dvh place-items-center bg-background text-foreground">
      loading…
    </div>
  )
}

// Only MFA users ever see the challenge, so keep it (and its WebGL backdrop) out
// of the shared bundle.
const MFAChallenge = dynamic(
  () => import('@/components/mfa-challenge').then(mod => mod.MFAChallenge),
  { ssr: false, loading: () => <MFASplash /> }
)

function MFAGateInner({ children }: { children: React.ReactNode }) {
  const { data: session, status } = useSession()
  const { requiresMFA, isMFAVerified } = useMFA()
  const needsChallenge = Boolean(session?.user) && requiresMFA && !isMFAVerified

  // Fetch the MFA method while the challenge bundle downloads, rather than after it mounts.
  useEffect(() => {
    if (needsChallenge) preloadMfaStatus()
  }, [needsChallenge])

  // With the server session seeded into SessionProvider this is resolved during SSR.
  if (!session && status === 'loading') {
    return <MFASplash />
  }

  if (!session?.user) {
    return <>{children}</>
  }

  // Server truth (`session.user.mfaVerified`). Shown on every route, /login included: a
  // pending session is signed in as far as next-auth is concerned, but `auth()` rejects it,
  // so pages redirect such users to /login, where they complete the challenge.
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
