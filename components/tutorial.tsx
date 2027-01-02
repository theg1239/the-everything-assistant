'use client'

import { useEffect, useState } from 'react'
import { usePathname } from 'next/navigation'
import { useEarly } from '@/hooks/use-early'

const loadTour = () => import('@/components/onboarding-dialog').then(mod => mod.OnboardingDialog)

const seen = 'onboarding-completed'

export const hasSeenTutorial = () => localStorage.getItem(seen) === 'true'

export const showTutorial = () => window.dispatchEvent(new Event('showTutorial'))

const isWriting = () =>
  document.activeElement instanceof HTMLTextAreaElement && !!document.activeElement.value

export function Tutorial() {
  const home = usePathname() === '/'
  const [open, setOpen] = useState(false)
  const Tour = useEarly(loadTour, open, false)
  useEffect(() => {
    const show = () => setOpen(true)
    if (home && !hasSeenTutorial() && !isWriting()) show()
    window.addEventListener('showTutorial', show)
    return () => window.removeEventListener('showTutorial', show)
  }, [home])
  const coming = open && !Tour
  useEffect(() => {
    if (!coming) return
    const begin = new AbortController()
    const leave = () => setOpen(false)
    window.addEventListener('pointerdown', leave, begin)
    window.addEventListener('keydown', leave, begin)
    return () => begin.abort()
  }, [coming])
  if (!Tour) return null
  return (
    <Tour
      isOpen={open}
      onClose={() => {
        localStorage.setItem(seen, 'true')
        setOpen(false)
      }}
    />
  )
}
