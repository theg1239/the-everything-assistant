'use client'

import { useEffect } from 'react'
import { useSession } from 'next-auth/react'
import { useFlags } from '@/contexts/flags-context'
import { useEarly } from '@/hooks/use-early'
import { enter, leave, rememberedRoom } from '@/lib/listen/use-room'
import { useMiniPlayerStore } from '@/lib/stores/useMiniPlayerStore'

const loadPlayer = () => import('./player').then(mod => mod.default)

function Dock() {
  const active = useMiniPlayerStore(state => state.active)
  const Player = useEarly(loadPlayer, active)
  return active && Player ? <Player /> : null
}

export default function MusicDock() {
  const { data: session } = useSession()
  const signedIn = !!session?.user
  const { music } = useFlags()
  const enabled = useMiniPlayerStore(state => state.enabled) && music

  useEffect(() => {
    if (!enabled) return leave()
    const code = signedIn && rememberedRoom()
    if (!code) return
    useMiniPlayerStore.setState({ active: true })
    void enter(code)
  }, [signedIn, enabled])

  return signedIn && enabled ? <Dock /> : null
}
