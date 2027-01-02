'use client'

import { useEarly } from '@/hooks/use-early'

interface VTOPCredentialsDialogProps {
  isOpen: boolean
  onClose: () => void
  onSubmit: () => void
}

const loadLink = () => import('./settings/vtop').then(mod => mod.LinkDialog)

export function VTOPCredentialsDialog({ isOpen, onClose, onSubmit }: VTOPCredentialsDialogProps) {
  const LinkDialog = useEarly(loadLink, isOpen)
  return isOpen && LinkDialog ? <LinkDialog onClose={onClose} onSubmit={onSubmit} /> : null
}
