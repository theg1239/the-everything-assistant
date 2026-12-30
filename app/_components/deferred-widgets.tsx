'use client'

import dynamic from 'next/dynamic'

/*
 * Root-layout widgets that render nothing during SSR / first paint (the dialogs
 * open from effects; the music player waits until it is wanted). Loading them as
 * client-only chunks keeps their code (the music player, broadcast slides) out of the JS every route needs before hydration.
 */

export const MusicDock = dynamic(() => import('@/components/music/music-dock'), { ssr: false })

export const PWAInstallDialog = dynamic(
  () => import('@/components/pwa-install-dialog').then(mod => mod.PWAInstallDialog),
  { ssr: false }
)

export const GlobalBroadcastDialog = dynamic(
  () => import('@/components/global-broadcast-dialog').then(mod => mod.GlobalBroadcastDialog),
  { ssr: false }
)
