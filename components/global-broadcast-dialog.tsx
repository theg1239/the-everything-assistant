'use client'

import { useEffect, useState } from 'react'
import { BroadcastDialog } from '@/components/broadcast-dialog'
import { hasSeenTutorial } from '@/components/tutorial'
import type { LatestBroadcastResponse } from '@/types/api/broadcast'

const SEEN_KEY = 'seen-broadcast-id'
const idOf = (broadcast: LatestBroadcastResponse) => broadcast.id || broadcast.createdAt

export function GlobalBroadcastDialog({
  latest,
}: {
  latest: Promise<LatestBroadcastResponse | null>
}) {
  const [broadcast, setBroadcast] = useState<LatestBroadcastResponse | null>(null)
  const [open, setOpen] = useState(false)

  useEffect(() => {
    let left = false
    Promise.resolve(latest)
      .then(found => {
        if (left || !found || !hasSeenTutorial()) return
        setBroadcast(found)
        setOpen(localStorage.getItem(SEEN_KEY) !== idOf(found))
      })
      .catch(() => {})
    return () => {
      left = true
    }
  }, [latest])

  if (!broadcast) return null
  return (
    <BroadcastDialog
      isOpen={open}
      onClose={() => {
        localStorage.setItem(SEEN_KEY, idOf(broadcast))
        setOpen(false)
      }}
      payload={broadcast}
    />
  )
}
