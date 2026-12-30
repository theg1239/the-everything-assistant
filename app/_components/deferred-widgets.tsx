'use client'

import dynamic from 'next/dynamic'

export const MusicDock = dynamic(() => import('@/components/music/music-dock'), { ssr: false })

export const PWAInstallDialog = dynamic(
  () => import('@/components/pwa-install-dialog').then(mod => mod.PWAInstallDialog),
  { ssr: false }
)

export const GlobalBroadcastDialog = dynamic(
  () => import('@/components/global-broadcast-dialog').then(mod => mod.GlobalBroadcastDialog),
  { ssr: false }
)
