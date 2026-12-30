import dynamic from 'next/dynamic'

interface VTOPCredentialsDialogProps {
  isOpen: boolean
  onClose: () => void
  onSubmit: () => void
}

const LinkDialog = dynamic(() => import('./settings/vtop').then(mod => mod.LinkDialog))

export function VTOPCredentialsDialog({ isOpen, onClose, onSubmit }: VTOPCredentialsDialogProps) {
  return isOpen ? <LinkDialog onClose={onClose} onSubmit={onSubmit} /> : null
}
