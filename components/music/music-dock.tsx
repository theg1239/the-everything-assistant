'use client'

import { lazy, Suspense, useEffect } from 'react'
import { useSession } from 'next-auth/react'
import { enter, leave, rememberedRoom } from '@/lib/listen/use-room'
import { useMiniPlayerStore } from '@/lib/stores/useMiniPlayerStore'

const Player = lazy(() => import('./player'))

/** Fetches the player the first time music is wanted, and keeps it playing between pages. */
export default function MusicDock() {
  const { data: session } = useSession()
  const signedIn = !!session?.user
  const enabled = useMiniPlayerStore(state => state.enabled)
  const active = useMiniPlayerStore(state => state.active)

  useEffect(() => {
    if (!enabled) return leave()
    const code = signedIn && rememberedRoom()
    if (!code) return
    useMiniPlayerStore.setState({ active: true })
    void enter(code)
  }, [signedIn, enabled])

  if (!signedIn || !enabled || !active) return null
  return (
    <Suspense fallback={null}>
      <Player />
    </Suspense>
  )
}
