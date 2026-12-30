'use client'

import { useEffect, useState } from 'react'
import dynamic from 'next/dynamic'
import { usePathname } from 'next/navigation'

const OnboardingDialog = dynamic(
  () => import('@/components/onboarding-dialog').then(mod => mod.OnboardingDialog),
  { ssr: false }
)

const seen = 'onboarding-completed'

export const hasSeenTutorial = () => localStorage.getItem(seen) === 'true'

export const showTutorial = () => window.dispatchEvent(new Event('showTutorial'))

/** Opens by itself on a first visit to the home screen, and from settings on any page. */
export function Tutorial() {
  const home = usePathname() === '/'
  const [open, setOpen] = useState<boolean>()
  useEffect(() => {
    const show = () => setOpen(true)
    if (home && !hasSeenTutorial()) show()
    window.addEventListener('showTutorial', show)
    return () => window.removeEventListener('showTutorial', show)
  }, [home])
  if (open === undefined) return null
  return (
    <OnboardingDialog
      isOpen={open}
      onClose={() => {
        localStorage.setItem(seen, 'true')
        setOpen(false)
      }}
    />
  )
}
