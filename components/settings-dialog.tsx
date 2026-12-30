'use client'

import { useState, useEffect } from 'react'
import { signOut } from 'next-auth/react'
import { clearLegacyVTOPClientState } from '@/lib/vtop-credentials'
import { motion } from 'framer-motion'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Drawer } from 'vaul'
import { VisuallyHidden } from '@radix-ui/react-visually-hidden'
import { Button } from '@/components/ui/button'
import { useSidebar } from '@/contexts/sidebar-context'
import {
  Settings,
  User,
  Archive,
  LogOut,
  Shield,
  Zap,
  Key,
  MessageSquarePlus,
  Brain,
  Plug,
  type LucideIcon,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { toast } from 'sonner'
import dynamic from 'next/dynamic'
import { VTOPSettings } from '@/components/vtop-settings'
import { isRecord } from '@/lib/json'
import { MfaSettings } from '@/components/mfa-settings'

const GeneralSettings = dynamic(() => import('./settings/general'))
const PersonalizationSettings = dynamic(() => import('./settings/personalization'))
const DataSettings = dynamic(() => import('./settings/data'))
const Memories = dynamic(() => import('./settings/memories'))
const FeedbackSection = dynamic(() => import('./settings/feedback').then(module => module.FeedbackSection))
const MCPSettings = dynamic(() => import('./mcp-settings').then(module => module.MCPSettings))

interface SettingsDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onTriggerOnboarding?: () => void
  /** Section shown when the dialog first mounts (it is mounted lazily, on first open). */
  initialSection?: string
}

interface SettingsMenuItem {
  id: string
  label: string
  icon: LucideIcon
}

export function SettingsDialog({
  open,
  onOpenChange,
  onTriggerOnboarding,
  initialSection,
}: SettingsDialogProps) {
  const { setIsOpen: setSidebarOpen } = useSidebar()
  const [activeSection, setActiveSection] = useState(initialSection ?? 'general')

  const [isDesktop, setIsDesktop] = useState<boolean>(() => {
    if (typeof window === 'undefined') {
      return true
    }
    return window.matchMedia('(min-width: 768px)').matches
  })

  useEffect(() => {
    if (typeof window === 'undefined') return

    const updateViewportHeight = () => {
      document.documentElement.style.setProperty('--app-viewport-height', `${window.innerHeight}px`)
    }

    updateViewportHeight()
    window.addEventListener('resize', updateViewportHeight)
    window.addEventListener('orientationchange', updateViewportHeight)

    return () => {
      window.removeEventListener('resize', updateViewportHeight)
      window.removeEventListener('orientationchange', updateViewportHeight)
    }
  }, [])

  useEffect(() => {
    if (typeof window === 'undefined') return
    const mediaQuery = window.matchMedia('(min-width: 768px)')
    const handler = (event: MediaQueryListEvent) => setIsDesktop(event.matches)
    setIsDesktop(mediaQuery.matches)
    if (typeof mediaQuery.addEventListener === 'function') {
      mediaQuery.addEventListener('change', handler)
      return () => mediaQuery.removeEventListener('change', handler)
    }
    mediaQuery.addListener(handler)
    return () => mediaQuery.removeListener(handler)
  }, [])

  const menuItems: SettingsMenuItem[] = [
    { id: 'general', label: 'general', icon: Settings },
    { id: 'personalization', label: 'personalization', icon: User },
    { id: 'vtop', label: 'VTOP integration', icon: Key },
    { id: 'mcp', label: 'MCP servers', icon: Plug },
    { id: 'data', label: 'data controls', icon: Archive },
    { id: 'security', label: 'security', icon: Shield },
    { id: 'onboarding', label: 'view tutorial', icon: Zap },
    { id: 'memories', label: 'memories', icon: Brain },
    { id: 'feedback', label: 'feedback', icon: MessageSquarePlus },
  ]
  const renderContent = () => {
    switch (activeSection) {
      case 'general':
        return <GeneralSettings />
      case 'data':
        return <DataSettings onOpenChange={onOpenChange} />
      case 'personalization':
        return <PersonalizationSettings />
      case 'security':
        return (
          <div className="space-y-6">
            <div>
              <h3 className="text-lg md:text-xl font-semibold mb-4">security</h3>

              <div className="space-y-4">
                <MfaSettings />

                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 p-3 rounded-lg border border-border">
                  <div className="flex items-start sm:items-center gap-3">
                    <LogOut className="w-4 h-4 flex-shrink-0 mt-0.5 sm:mt-0" />
                    <div className="min-w-0 flex-1">
                      <p className="font-medium text-sm md:text-base">log out on this device</p>
                      <p className="text-xs md:text-sm text-muted-foreground">
                        sign out of your account
                      </p>
                    </div>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                            clearLegacyVTOPClientState()
                            void signOut()
                          }}
                    className="w-full sm:w-auto flex-shrink-0"
                  >
                    log out
                  </Button>
                </div>
              </div>
            </div>
          </div>
        )

      case 'feedback':
        return <FeedbackSection />

      case 'onboarding':
        return (
          <div className="space-y-6">
            <div>
              <h3 className="text-lg md:text-xl font-semibold mb-4">tutorial</h3>
              <p className="text-muted-foreground text-sm md:text-base mb-6">
                take a tour of all the features and learn how to get the most out of your assistant.
              </p>{' '}
              <Button
                onClick={() => {
                  onTriggerOnboarding?.()
                  window.dispatchEvent(new CustomEvent('triggerOnboarding'))
                  onOpenChange(false)
                }}
                className="w-full"
              >
                <Zap className="w-4 h-4 mr-2" />
                start tutorial
              </Button>
            </div>
          </div>
        )

      case 'memories':
        return <Memories />

      case 'mcp':
        return <MCPSettings />

      case 'vtop':
        return (
          <div className="space-y-6">
            <div>
              <VTOPSettings />
            </div>
          </div>
        )

      default:
        return (
          <div className="space-y-6">
            <div>
              <h3 className="text-lg md:text-xl font-semibold mb-4">{activeSection}</h3>
              <p className="text-muted-foreground text-sm md:text-base">
                this section is coming soon.
              </p>
            </div>
          </div>
        )
    }
  }

  useEffect(() => {
    const handleOpenSettings = (event: Event) => {
      if (!(event instanceof CustomEvent)) return
      const detail: unknown = event.detail
      const section = isRecord(detail) ? detail.section : undefined
      if (section === 'feedback') {
        onOpenChange(true)
        setActiveSection('feedback')
      }
    }

    window.addEventListener('openSettings', handleOpenSettings)

    return () => {
      window.removeEventListener('openSettings', handleOpenSettings)
    }
  }, [onOpenChange])

  useEffect(() => {
    if (!open) {
      setActiveSection('general')
    }
  }, [open])

  useEffect(() => {
    if (open) {
      setSidebarOpen(false)
    }
  }, [open, setSidebarOpen])

  const renderNavigation = (variant: 'desktop' | 'mobile') => (
    <nav className={variant === 'desktop' ? 'space-y-1' : 'space-y-3'}>
      <div
        className={cn(
          'grid grid-cols-2',
          variant === 'desktop' ? 'gap-1 md:grid-cols-1 md:gap-1' : 'gap-2'
        )}
      >
        {menuItems.map(item => {
          const Icon = item.icon
          return (
            <button
              key={item.id}
              onClick={() => setActiveSection(item.id)}
              className={cn(
                'w-full flex flex-col md:flex-row items-center md:gap-3 gap-1 px-2 md:px-3 py-3 md:py-2 rounded-lg text-xs md:text-sm transition-colors text-center md:text-left',
                variant === 'mobile' && 'flex-row gap-2 px-3 text-sm',
                activeSection === item.id
                  ? 'bg-primary/10 text-primary font-medium'
                  : 'text-muted-foreground hover:text-foreground hover:bg-muted/50'
              )}
            >
              <Icon className="w-4 h-4 flex-shrink-0" />
              <span className="truncate">{item.label}</span>
            </button>
          )
        })}
      </div>
    </nav>
  )

  const renderMainContent = (className?: string) => (
    <div className={cn('p-4 md:p-6', className)}>
      <motion.div
        key={activeSection}
        initial={{ opacity: 0, x: 20 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: 0.2 }}
      >
        {renderContent()}
      </motion.div>
    </div>
  )

  return (
    <>
      <Dialog open={isDesktop && open} onOpenChange={onOpenChange}>
        <DialogContent className="max-w-5xl w-[95vw] h-[calc(var(--vh,1vh)*90)] md:h-[90vh] max-h-[800px] p-0 gap-0 bg-background border border-border overflow-hidden rounded-xl">
          <VisuallyHidden>
            <DialogTitle>settings</DialogTitle>
          </VisuallyHidden>
          <div className="flex flex-col md:flex-row h-full rounded-xl overflow-hidden">
            <div className="block md:hidden border-b border-border bg-muted/20 p-4 flex-shrink-0">
              <DialogHeader>
                <DialogTitle className="text-xl font-semibold">settings</DialogTitle>
              </DialogHeader>
            </div>
            <div className="w-full md:w-72 border-r-0 md:border-r border-border bg-muted/20 p-4 md:p-6 transition-all duration-300 rounded-tl-xl md:rounded-bl-xl md:rounded-tl-xl rounded-tr-xl md:rounded-tr-none flex-shrink-0">
              <div className="hidden md:block">
                <DialogHeader className="mb-6">
                  <DialogTitle className="text-xl font-semibold">settings</DialogTitle>
                </DialogHeader>
              </div>
              {renderNavigation('desktop')}
            </div>
            <div
              className="flex-1 min-h-0 overflow-y-auto rounded-br-xl md:rounded-tr-xl rounded-bl-xl md:rounded-bl-none"
              data-allow-touch-scroll
              style={{
                overflow: 'auto',
                WebkitOverflowScrolling: 'touch',
                overscrollBehavior: 'contain',
                position: 'relative',
                touchAction: 'pan-y',
                transform: 'translate3d(0, 0, 0)',
              }}
            >
              {renderMainContent()}
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <Drawer.Root open={!isDesktop && open} onOpenChange={onOpenChange}>
        <Drawer.Portal>
          <Drawer.Overlay className="fixed inset-0 bg-black/60 backdrop-blur-sm" />
          <Drawer.Content className="fixed inset-x-0 bottom-0 z-50 mx-auto w-full max-w-md sm:max-w-lg h-[min(calc(var(--app-viewport-height,100vh)*0.995),780px)] flex flex-col rounded-t-3xl border border-border/50 bg-background/95 shadow-2xl overflow-hidden">
            <Drawer.Handle className="mx-auto mt-3 mb-4 h-1.5 w-12 rounded-full bg-border/60" />
            <div className="px-4 pb-6 flex flex-1 flex-col gap-4 overflow-hidden" data-allow-touch-scroll>
              <div className="text-center">
                <p className="text-base font-semibold">settings</p>
                <p className="text-xs text-muted-foreground">personalize your assistant</p>
              </div>
              <div className="rounded-2xl border border-border/50 bg-muted/20 p-3 max-h-48 overflow-y-auto" data-allow-touch-scroll>
                {renderNavigation('mobile')}
              </div>
              <div className="flex-1 min-h-0 overflow-y-auto rounded-2xl border border-border/50 bg-background" data-allow-touch-scroll>
                {renderMainContent('p-4')}
              </div>
            </div>
          </Drawer.Content>
        </Drawer.Portal>
      </Drawer.Root>
    </>
  )
}
