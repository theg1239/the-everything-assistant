'use client'

import { useState, useEffect, useMemo } from 'react'
import type * as z from 'zod'
import { useSession, signOut } from 'next-auth/react'
import { clearLegacyVTOPClientState } from '@/lib/vtop-credentials'
import { motion } from 'framer-motion'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Drawer } from 'vaul'
import { VisuallyHidden } from '@radix-ui/react-visually-hidden'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import { Label } from '@/components/ui/label'
import { useSidebar } from '@/contexts/sidebar-context'
import {
  Settings,
  Bell,
  User,
  Palette,
  Archive,
  Trash2,
  LogOut,
  Shield,
  Zap,
  ChevronRight,
  Moon,
  Sun,
  Monitor,
  Loader2,
  Key,
  MessageSquarePlus,
  Brain,
  Music,
  type LucideIcon,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { toast } from 'sonner'
import { useCustomBackground } from '@/hooks/use-custom-background'
import type { BackgroundType } from '@/components/backgrounds/custom-background'
import dynamic from 'next/dynamic'
import { FeedbackSection } from '@/components/feedback-section'
import { MemoryManagement } from '@/components/memory-management'
import { VTOPSettings } from '@/components/vtop-settings'
import { deleteAccountAction } from '@/app/actions/account'
import { useMFA } from '@/contexts/mfa-context'
import { readApiMessage, readJson } from '@/lib/http'
import { isRecord } from '@/lib/json'
import { errorMessage } from '@/components/narrow'
import { useMiniPlayerStore } from '@/lib/stores/useMiniPlayerStore'
import { userPreferencesResponseSchema, type UserPreferences } from '@/types/preferences'
import { memorySettingsResponseSchema } from '@/types/api/memory'
import { MfaSettings } from '@/components/mfa-settings'
import {
  chatBulkActionResponseSchema,
  chatSummariesResponseSchema,
  type ChatSummary,
} from '@/types/api/chats'

const Aurora = dynamic(() => import('@/components/backgrounds/aurora'), {
  ssr: false,
  loading: () => null,
})

const Beams = dynamic(() => import('@/components/backgrounds/beams'), {
  ssr: false,
  loading: () => null,
})

const Dither = dynamic(() => import('@/components/backgrounds/dither'), {
  ssr: false,
  loading: () => null,
})

const FloatingLines = dynamic(() => import('@/components/backgrounds/floating-lines'), {
  ssr: false,
  loading: () => null,
})

const ColorBands = dynamic(() => import('@/components/backgrounds/color-bands'), {
  ssr: false,
  loading: () => null,
})

const TerminalPreview = dynamic(() => import('@/components/backgrounds/terminal'), {
  ssr: false,
  loading: () => null,
})

const GridPreview = dynamic(() => import('@/components/backgrounds/grid'), {
  ssr: false,
  loading: () => null,
})

type SelectableBackgroundType = Exclude<BackgroundType, 'null'>

const BACKGROUND_TYPE_VALUES = [
  'aurora',
  'beams',
  'dither',
  'floating-lines',
  'terminal',
  'grid',
  'color-bands',
  'gradient',
  'solid',
] as const satisfies readonly SelectableBackgroundType[]

const isSelectableBackgroundType = (
  value: BackgroundType | string | undefined | null
): value is SelectableBackgroundType => !!value && (BACKGROUND_TYPE_VALUES as readonly string[]).includes(value)

/** GETs `url` and validates the body against `schema`; `null` for a non-2xx response. */
async function fetchJsonIfOk<S extends z.ZodType>(
  url: string,
  schema: S,
  signal: AbortSignal
): Promise<z.infer<S> | null> {
  const response = await fetch(url, { signal })
  return response.ok ? readJson(response, schema) : null
}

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
  const { data: session } = useSession()
  const { requestStepUp } = useMFA()
  const { setBackgroundType, toggleBackground } = useCustomBackground()
  const { setIsOpen: setSidebarOpen } = useSidebar()
  const miniPlayerEnabled = useMiniPlayerStore(state => state.enabled)
  const setMiniPlayerEnabled = useMiniPlayerStore(state => state.setEnabled)
  const [activeSection, setActiveSection] = useState(initialSection ?? 'general')
  const [pendingSection, setPendingSection] = useState<string | null>(null)
  const [followUpSuggestions, setFollowUpSuggestions] = useState(true)
  const [backgroundConfig, setBackgroundConfig] = useState<{
    type: SelectableBackgroundType
    enabled: boolean
  }>({
    type: 'aurora',
    enabled: false,
  })
  const [theme, setTheme] = useState('system')
  const [dailyBriefingSettings, setDailyBriefingSettings] = useState({
    dismissTime: '07:30',
    emailEnabled: false,
    emailTime: '07:30',
  })
  const [updatingBriefing, setUpdatingBriefing] = useState(false)
  const [currentPreferences, setCurrentPreferences] = useState<UserPreferences | null>(null)
  const [sendingTestBriefing, setSendingTestBriefing] = useState(false)

  const [touchStartY, setTouchStartY] = useState(0)
  const [touchStartScrollTop, setTouchStartScrollTop] = useState(0)
  const [isDragging, setIsDragging] = useState(false)

  const handleMiniPlayerToggle = (enabled: boolean) => {
    setMiniPlayerEnabled(enabled)
    toast.success(enabled ? 'Mini player enabled' : 'Mini player disabled')
  }

  const BackgroundPreview = ({ type }: { type: BackgroundType }) => {
    const beamsComponent = useMemo(
      () => (
        <Beams
          beamWidth={3}
          beamHeight={150}
          beamNumber={6}
          lightColor="#60a5fa"
          speed={0.3}
          noiseIntensity={0.4}
          scale={1.2}
          rotation={30}
        />
      ),
      []
    )
    const floatingLinesComponent = useMemo(
      () => (
        <FloatingLines
          lineCount={[10, 8, 6]}
          lineDistance={[6, 5, 4]}
          animationSpeed={0.45}
          interactive={false}
          parallax={false}
          bendStrength={0}
        />
      ),
      []
    )
    const colorBandsComponent = useMemo(
      () => (
        <ColorBands
          colors={['#22d3ee', '#3b82f6', '#a855f7', '#f97316']}
          transparent
          rotation={28}
          speed={0.3}
          autoRotate={10}
          scale={1.1}
          frequency={1}
          warpStrength={1.2}
          mouseInfluence={0}
          parallax={0}
          noise={0.05}
        />
      ),
      []
    )
    const terminalComponent = useMemo(
      () => (
        <TerminalPreview
          scale={1}
          gridMul={[2, 1]}
          digitSize={1.4}
          timeScale={0.3}
          scanlineIntensity={0.25}
          glitchAmount={0.85}
          flickerAmount={0.35}
          noiseAmp={0.45}
          chromaticAberration={0.001}
          dither={0.35}
          curvature={0.1}
          tint="#2fd4c8"
          mouseReact={false}
          brightness={0.9}
          backgroundColor="#030712"
          overlayOpacity={0.45}
        />
      ),
      []
    )
    const gridComponent = useMemo(
      () => (
        <GridPreview
          className="absolute inset-0"
          lineThickness={1.1}
          linesColor="#2dd4ff"
          scanColor="#f472b6"
          scanOpacity={0.45}
          gridScale={0.12}
          lineStyle="dashed"
          lineJitter={0.08}
          scanDirection="pingpong"
          noiseIntensity={0.02}
          scanGlow={0.6}
          scanSoftness={2}
          scanPhaseTaper={0.85}
          scanDuration={2.5}
          scanDelay={2.5}
          enablePost={false}
        />
      ),
      []
    )

    switch (type) {
      case 'aurora':
        return (
          <div className="relative w-full h-16 rounded-md overflow-hidden bg-black">
            <Aurora
              colorStops={['#5227FF', '#7cff67', '#5227FF']}
              amplitude={1.2}
              blend={0.6}
              speed={0.8}
            />
          </div>
        )
      case 'beams':
        return (
          <div className="relative w-full h-16 rounded-md overflow-hidden bg-black">
            {beamsComponent}
          </div>
        )
      case 'floating-lines':
        return (
          <div className="relative w-full h-16 rounded-md overflow-hidden bg-black">
            {floatingLinesComponent}
          </div>
        )
      case 'dither':
        return (
          <div className="relative w-full h-16 rounded-md overflow-hidden bg-black">
            <Dither
              waveSpeed={0.05}
              waveFrequency={3}
              waveAmplitude={0.3}
              waveColor={[0.4, 0.6, 0.8]}
              colorNum={4}
              pixelSize={2}
              disableAnimation={false}
              enableMouseInteraction={false}
              mouseRadius={1}
            />
          </div>
        )
      case 'color-bands':
        return (
          <div className="relative w-full h-16 rounded-md overflow-hidden bg-black">
            {colorBandsComponent}
          </div>
        )
      case 'grid':
        return (
          <div className="relative w-full h-16 rounded-md overflow-hidden bg-black">
            {gridComponent}
          </div>
        )
      case 'terminal':
        return (
          <div className="relative w-full h-16 rounded-md overflow-hidden bg-black">
            {terminalComponent}
          </div>
        )
      case 'gradient':
        return (
          <div className="relative w-full h-16 rounded-md overflow-hidden">
            <div className="w-full h-full bg-gradient-to-br from-[#1a1a2e] via-[#16213e] to-[#0f3460]" />
          </div>
        )
      case 'solid':
        return (
          <div className="relative w-full h-16 rounded-md overflow-hidden">
            <div className="w-full h-full bg-[#0a0a0a]" />
          </div>
        )
      default:
        return <div className="w-full h-16 rounded-md bg-muted/50" />
    }
  }
  const [isDeleting, setIsDeleting] = useState(false)
  const [isArchiving, setIsArchiving] = useState(false)
  const [showArchivedChats, setShowArchivedChats] = useState(false)
  const [archivedChats, setArchivedChats] = useState<ChatSummary[]>([])
  const [loadingArchived, setLoadingArchived] = useState(false)
  const [restoringChats, setRestoringChats] = useState<Set<string>>(new Set())
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [confirmArchive, setConfirmArchive] = useState(false)
  const [confirmDeleteArchived, setConfirmDeleteArchived] = useState(false)
  const [isDeletingArchived, setIsDeletingArchived] = useState(false)
  const [loadingPreferences, setLoadingPreferences] = useState(false)
  const [memoryEnabled, setMemoryEnabled] = useState(true)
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

  useEffect(() => {
    if (!(open && session?.user?.id)) return

    const controller = new AbortController()
    const { signal } = controller
    const logLoadError = (error: unknown) => {
      if (!signal.aborted) console.error('Error loading preferences:', error)
    }

    setLoadingPreferences(true)

    const memorySection = fetchJsonIfOk(
      '/api/memories/settings',
      memorySettingsResponseSchema,
      signal
    ).then(memorySettings => {
      if (signal.aborted) return
      setMemoryEnabled(memorySettings?.isEnabled ?? true)
    }, logLoadError)

    const preferencesSection = fetchJsonIfOk(
      '/api/user/preferences',
      userPreferencesResponseSchema,
      signal
    ).then(data => {
      if (signal.aborted || !data) return
      const prefs = data.preferences
      setCurrentPreferences(prefs)
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('userPreferencesUpdated', { detail: prefs }))
      }
      setFollowUpSuggestions(prefs.followUpSuggestions ?? true)

      if (prefs.backgroundConfig) {
        const bgType = isSelectableBackgroundType(prefs.backgroundConfig.type)
          ? prefs.backgroundConfig.type
          : 'aurora'
        setBackgroundConfig({
          type: bgType,
          enabled: prefs.backgroundConfig.enabled ?? true,
        })
      } else if (prefs.auroraBackground !== undefined) {
        setBackgroundConfig({
          type: 'aurora',
          enabled: prefs.auroraBackground,
        })
      }

      if (prefs.dailyBriefing) {
        setDailyBriefingSettings({
          dismissTime: prefs.dailyBriefing.dismissTime || '07:30',
          emailEnabled: prefs.dailyBriefing.emailEnabled ?? false,
          emailTime:
            prefs.dailyBriefing.emailTime || prefs.dailyBriefing.dismissTime || '07:30',
        })
      }
    }, logLoadError)

    void Promise.allSettled([memorySection, preferencesSection]).then(() => {
      if (!signal.aborted) setLoadingPreferences(false)
    })

    return () => controller.abort()
  }, [open, session?.user?.id])


  const savePreferences = async (newPreferences: Partial<UserPreferences>) => {
    if (!session?.user?.id) return

    try {
      const basePrefs: UserPreferences = currentPreferences ?? {}
      const payload: UserPreferences = { ...basePrefs, ...newPreferences }
      const response = await fetch('/api/user/preferences', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          preferences: payload,
        }),
      })

      if (response.ok) {
        setCurrentPreferences(payload)
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('userPreferencesUpdated', { detail: payload }))
        }
        toast.success('Preferences saved successfully')
      } else {
        throw new Error('Failed to save preferences')
      }
    } catch (error) {
      console.error('Error saving preferences:', error)
      toast.error('Failed to save preferences')
    }
  }

  const handleFollowUpSuggestionsChange = async (checked: boolean) => {
    setFollowUpSuggestions(checked)
    await savePreferences({ followUpSuggestions: checked })
  }

  const handleBriefingSettingsUpdate = async (updates: Partial<typeof dailyBriefingSettings>) => {
    const previous = dailyBriefingSettings
    const next = { ...dailyBriefingSettings, ...updates }
    setDailyBriefingSettings(next)
    setUpdatingBriefing(true)
    try {
      const response = await fetch('/api/user/preferences', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          dailyBriefing: {
            dismissTime: next.dismissTime,
            emailEnabled: next.emailEnabled,
            emailTime: next.emailTime,
          },
        }),
      })
      if (!response.ok) throw new Error('Failed to update daily briefing preferences')

      const basePrefs: UserPreferences = currentPreferences ?? {}
      const updatedPrefs: UserPreferences = {
        ...basePrefs,
        dailyBriefing: {
          ...(basePrefs.dailyBriefing || {}),
          dismissTime: next.dismissTime,
          emailEnabled: next.emailEnabled,
          emailTime: next.emailTime,
        },
      }
      setCurrentPreferences(updatedPrefs)
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('userPreferencesUpdated', { detail: updatedPrefs }))
      }
      toast.success('daily briefing updated')
    } catch (error) {
      console.error('Error updating daily briefing preferences:', error)
      toast.error('failed to update daily briefing')
      setDailyBriefingSettings(previous)
    } finally {
      setUpdatingBriefing(false)
    }
  }

  const handleSendTestBriefing = async () => {
    setSendingTestBriefing(true)
    try {
      const response = await fetch('/api/hub/daily-briefing-email/test', {
        method: 'POST',
      })
      if (!response.ok) {
        const { error } = await readApiMessage(response)
        throw new Error(error || 'Failed to send test briefing')
      }
      toast.success('daily briefing sent to your inbox')
    } catch (error) {
      console.error('Error sending test briefing:', error)
      toast.error(errorMessage(error) || 'failed to send daily briefing email')
    } finally {
      setSendingTestBriefing(false)
    }
  }

  const handleMemoryToggle = async (checked: boolean) => {
    try {
      setMemoryEnabled(checked)
      await fetch('/api/memories/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isEnabled: checked }),
      })
    } catch (error) {
      console.error('Failed to update memory settings:', error)
      toast.error('Failed to update memory settings')
      setMemoryEnabled(!checked) // Revert on error
    }
  }

  const handleBackgroundTypeChange = async (type: SelectableBackgroundType) => {
    const newConfig = { ...backgroundConfig, type }
    setBackgroundConfig(newConfig)

    const success = await setBackgroundType(type, backgroundConfig.enabled)
    if (!success) {
      setBackgroundConfig(backgroundConfig)
      toast.error('Failed to update background preference')
    }
  }

  const handleBackgroundToggle = async (enabled: boolean) => {
    const newConfig = { ...backgroundConfig, enabled }
    setBackgroundConfig(newConfig)

    const success = await toggleBackground(enabled)
    if (!success) {
      setBackgroundConfig(backgroundConfig)
      toast.error('Failed to update background preference')
    }
  }

  const menuItems: SettingsMenuItem[] = [
    { id: 'general', label: 'general', icon: Settings },
    { id: 'personalization', label: 'personalization', icon: User },
    { id: 'vtop', label: 'VTOP integration', icon: Key },
    { id: 'data', label: 'data controls', icon: Archive },
    { id: 'security', label: 'security', icon: Shield },
    { id: 'onboarding', label: 'view tutorial', icon: Zap },
    { id: 'memories', label: 'memories', icon: Brain },
    { id: 'feedback', label: 'feedback', icon: MessageSquarePlus },
  ]
  const themeOptions = [
    { id: 'light', label: 'Light', icon: Sun },
    { id: 'dark', label: 'Dark', icon: Moon },
    { id: 'system', label: 'System', icon: Monitor },
  ]

  const handleDeleteAllChats = async () => {
    if (!confirmDelete) {
      setConfirmDelete(true)
      setTimeout(() => setConfirmDelete(false), 3000)
      return
    }

    setIsDeleting(true)
    setConfirmDelete(false)
    try {
      const response = await fetch('/api/chats?action=delete-all', {
        method: 'DELETE',
      })
      if (response.ok) {
        const result = await readJson(response, chatBulkActionResponseSchema)
        window.dispatchEvent(new CustomEvent('chatsDeleted', { detail: result }))
        toast.success(`${result.count} chats deleted successfully`)
        onOpenChange(false)
      } else {
        throw new Error('Failed to delete chats')
      }
    } catch (error) {
      console.error('Error deleting chats:', error)
      toast.error('Failed to delete chats. Please try again.')
    } finally {
      setIsDeleting(false)
    }
  }
  const handleArchiveAllChats = async () => {
    if (!confirmArchive) {
      setConfirmArchive(true)
      setTimeout(() => setConfirmArchive(false), 3000)
      return
    }

    setIsArchiving(true)
    setConfirmArchive(false)
    try {
      const response = await fetch('/api/chats?action=archive-all', {
        method: 'PATCH',
      })
      if (response.ok) {
        const result = await readJson(response, chatBulkActionResponseSchema)
        window.dispatchEvent(new CustomEvent('chatsArchived', { detail: result }))
        toast.success(`${result.count} chats archived successfully`)
        onOpenChange(false)
      } else {
        throw new Error('Failed to archive chats')
      }
    } catch (error) {
      console.error('Error archiving chats:', error)
      toast.error('Failed to archive chats. Please try again.')
    } finally {
      setIsArchiving(false)
    }
  }

  const handleManageArchivedChats = async () => {
    setShowArchivedChats(true)
    setLoadingArchived(true)

    try {
      const response = await fetch('/api/chats?archived=true&limit=50')
      if (response.ok) {
        const chats = await readJson(response, chatSummariesResponseSchema)
        setArchivedChats(chats)
      }
    } catch (error) {
      console.error('Error fetching archived chats:', error)
    } finally {
      setLoadingArchived(false)
    }
  }
  const handleRestoreChat = async (chatId: string) => {
    setRestoringChats(prev => new Set([...prev, chatId]))
    try {
      const response = await fetch(`/api/chats/${chatId}?action=restore`, {
        method: 'PATCH',
      })

      if (response.ok) {
        setArchivedChats(prev => prev.filter(chat => chat.id !== chatId))
        window.dispatchEvent(new CustomEvent('chatsArchived'))
        toast.success('Chat restored successfully')
      } else {
        throw new Error('Failed to restore chat')
      }
    } catch (error) {
      console.error('Error restoring chat:', error)
      toast.error('Failed to restore chat. Please try again.')
    } finally {
      setRestoringChats(prev => {
        const newSet = new Set(prev)
        newSet.delete(chatId)
        return newSet
      })
    }
  }

  const handleDeleteAllArchivedChats = async () => {
    if (!confirmDeleteArchived) {
      setConfirmDeleteArchived(true)
      setTimeout(() => setConfirmDeleteArchived(false), 3000)
      return
    }

    setIsDeletingArchived(true)
    setConfirmDeleteArchived(false)
    try {
      const response = await fetch('/api/chats?action=delete-archived', {
        method: 'DELETE',
      })
      if (response.ok) {
        const result = await readJson(response, chatBulkActionResponseSchema)
        setArchivedChats([])
        toast.success(`${result.count} archived chats deleted successfully`)
      } else {
        throw new Error('Failed to delete archived chats')
      }
    } catch (error) {
      console.error('Error deleting archived chats:', error)
      toast.error('Failed to delete archived chats. Please try again.')
    } finally {
      setIsDeletingArchived(false)
    }
  }

  const [deletingAccount, setDeletingAccount] = useState(false)
  const [confirmDeleteAccount, setConfirmDeleteAccount] = useState(false)

  const handleDeleteAccount = async () => {
    if (!confirmDeleteAccount) {
      setConfirmDeleteAccount(true)
      setTimeout(() => setConfirmDeleteAccount(false), 3000)
      return
    }
    setDeletingAccount(true)
    setConfirmDeleteAccount(false)
    try {
      let result = await deleteAccountAction()
      if (!result.ok) {
        // Deleting the account needs a recent MFA verification; prompt once and retry.
        if (!(await requestStepUp())) return
        result = await deleteAccountAction()
      }
      if (!result.ok) throw new Error('please verify your identity to delete your account')
      toast.success('account deleted — signing you out')
      clearLegacyVTOPClientState()
      await signOut({ callbackUrl: '/login' })
    } catch (error) {
      console.error('failed to delete account', error)
      toast.error(errorMessage(error) || 'failed to delete account')
    } finally {
      setDeletingAccount(false)
    }
  }

  const renderContent = () => {
    switch (activeSection) {
      case 'general':
        return (
          <div className="space-y-6">
            <div>
              <h3 className="text-lg md:text-xl font-semibold mb-4">general settings</h3>

              <div className="space-y-4">
                <div className="space-y-4 p-4 rounded-lg border border-border bg-muted/10">
                  <h4 className="font-semibold text-base">chat features</h4>

                  <div className="flex items-center justify-between p-3 rounded-lg border border-border bg-background">
                    <div className="space-y-0.5">
                      <Label htmlFor="follow-up-suggestions" className="text-sm md:text-base">
                        follow-up suggestions
                      </Label>
                      <p className="text-xs md:text-sm text-muted-foreground">
                        get AI-suggested follow-up questions
                      </p>
                    </div>
                    <Switch
                      id="follow-up-suggestions"
                      checked={followUpSuggestions}
                      onCheckedChange={handleFollowUpSuggestionsChange}
                    />
                  </div>

                  <div className="flex items-center justify-between p-3 rounded-lg border border-border bg-background">
                    <div className="space-y-0.5">
                      <Label htmlFor="memory-enabled" className="text-sm md:text-base">
                        memory & context
                      </Label>
                      <p className="text-xs md:text-sm text-muted-foreground">
                        remember conversation details for better context
                      </p>
                    </div>
                    <Switch
                      id="memory-enabled"
                      checked={memoryEnabled}
                      onCheckedChange={handleMemoryToggle}
                    />
                  </div>
                </div>

                <div className="space-y-4 p-4 rounded-lg border border-border bg-muted/10">
                  <h4 className="font-semibold text-base">daily briefing</h4>
                  <div className="flex flex-col gap-2 rounded-lg border border-border bg-background p-3">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <Label htmlFor="briefing-time" className="text-sm md:text-base">
                          auto end time
                        </Label>
                        <p className="text-xs md:text-sm text-muted-foreground">
                          briefing closes automatically after this time every morning
                        </p>
                      </div>
                      <input
                        id="briefing-time"
                        type="time"
                        value={dailyBriefingSettings.dismissTime}
                        onChange={e =>
                          handleBriefingSettingsUpdate({ dismissTime: e.target.value })
                        }
                        disabled={updatingBriefing}
                        className="h-10 rounded-md border border-border bg-muted/40 px-3 text-sm text-foreground"
                      />
                    </div>
                  </div>
                  <div className="flex items-center justify-between p-3 rounded-lg border border-border bg-background">
                    <div className="space-y-0.5">
                      <Label htmlFor="briefing-email" className="text-sm md:text-base">
                        email summary
                      </Label>
                      <p className="text-xs md:text-sm text-muted-foreground">
                        send the briefing to your inbox when it ends
                      </p>
                    </div>
                    <Switch
                      id="briefing-email"
                      checked={dailyBriefingSettings.emailEnabled}
                      disabled={updatingBriefing}
                      onCheckedChange={checked =>
                        handleBriefingSettingsUpdate({ emailEnabled: checked })
                      }
                    />
                  </div>
                  {dailyBriefingSettings.emailEnabled && (
                    <div className="flex items-center justify-between p-3 rounded-lg border border-border bg-background">
                      <div className="space-y-0.5">
                        <Label htmlFor="briefing-email-time" className="text-sm md:text-base">
                          email send time
                        </Label>
                        <p className="text-xs md:text-sm text-muted-foreground">
                          usually the same as dismiss time, customize if needed
                        </p>
                      </div>
                      <input
                        id="briefing-email-time"
                        type="time"
                        value={dailyBriefingSettings.emailTime}
                        onChange={e => handleBriefingSettingsUpdate({ emailTime: e.target.value })}
                        disabled={updatingBriefing}
                        className="h-10 rounded-md border border-border bg-muted/40 px-3 text-sm text-foreground"
                      />
                    </div>
                  )}
                  <div className="flex justify-end">
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={!dailyBriefingSettings.emailEnabled || sendingTestBriefing}
                      onClick={handleSendTestBriefing}
                      className="rounded-full"
                    >
                      {sendingTestBriefing && <Loader2 className="h-3.5 w-3.5 mr-2 animate-spin" />}
                      send test briefing
                    </Button>
                  </div>
                </div>
                <div className="space-y-4 p-4 rounded-lg border border-border bg-muted/10">
                  <h4 className="font-semibold text-base">account</h4>
                  <div className="flex flex-col gap-2 rounded-lg border border-border bg-background p-3">
                    <div className="flex items-center gap-3">
                      <div className="rounded-full bg-destructive/10 text-destructive p-3">
                        <Trash2 className="h-4 w-4" />
                      </div>
                      <div className="space-y-0.5">
                        <p className="font-semibold text-sm md:text-base">delete account</p>
                        <p className="text-xs md:text-sm text-muted-foreground">
                          permanently delete your account and all data
                        </p>
                      </div>
                    </div>
                    <Button
                      variant="destructive"
                      size="sm"
                      disabled={deletingAccount}
                      onClick={handleDeleteAccount}
                      className={cn(
                        'w-full sm:w-auto',
                        confirmDeleteAccount ? 'bg-red-600 hover:bg-red-700' : ''
                      )}
                    >
                      {deletingAccount ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 mr-2 animate-spin" /> deleting…
                        </>
                      ) : confirmDeleteAccount ? (
                        'confirm delete?'
                      ) : (
                        'delete my account'
                      )}
                    </Button>
                  </div>
                </div>
              </div>
            </div>{' '}
          </div>
        )


      case 'appearance':
        return (
          <div className="space-y-6">
            <div>
              <h3 className="text-lg md:text-xl font-semibold mb-4">theme</h3>

              <div className="space-y-3">
                {themeOptions.map(option => {
                  const Icon = option.icon
                  return (
                    <button
                      key={option.id}
                      onClick={() => setTheme(option.id)}
                      className={cn(
                        'w-full flex items-center justify-between p-3 rounded-lg border transition-colors text-sm md:text-base',
                        theme === option.id
                          ? 'border-primary bg-primary/5'
                          : 'border-border hover:bg-muted/50'
                      )}
                    >
                      <div className="flex items-center gap-3">
                        <Icon className="w-4 h-4 flex-shrink-0" />
                        <span>{option.label}</span>
                      </div>
                      {theme === option.id && (
                        <div className="w-2 h-2 rounded-full bg-primary flex-shrink-0" />
                      )}
                    </button>
                  )
                })}
              </div>
            </div>
          </div>
        )

      case 'language':
        return (
          <div className="space-y-6">
            <div>
              <h3 className="text-lg md:text-xl font-semibold mb-4">language</h3>

              <div className="flex items-center justify-between p-3 rounded-lg border border-border">
                <span className="text-sm md:text-base">auto-detect</span>
                <ChevronRight className="w-4 h-4 text-muted-foreground flex-shrink-0" />
              </div>
            </div>
          </div>
        )

      case 'data':
        return (
          <div className={cn('space-y-6', showArchivedChats && 'h-full flex flex-col')}>
            <div className={showArchivedChats ? 'flex-1 flex flex-col' : ''}>
              <h3 className="text-lg md:text-xl font-semibold mb-4">data controls</h3>
              <div className={cn('space-y-4', showArchivedChats && 'flex-1 flex flex-col')}>
                {!showArchivedChats ? (
                  <>
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 p-3 rounded-lg border border-border">
                      <div className="flex items-start sm:items-center gap-3">
                        <Archive className="w-4 h-4 flex-shrink-0 mt-0.5 sm:mt-0" />
                        <div className="min-w-0 flex-1">
                          <p className="font-medium text-sm md:text-base">archived chats</p>
                          <p className="text-xs md:text-sm text-muted-foreground">
                            manage your archived conversations
                          </p>
                        </div>
                      </div>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={handleManageArchivedChats}
                        className="w-full sm:w-auto flex-shrink-0"
                      >
                        manage
                      </Button>
                    </div>

                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 p-3 rounded-lg border border-border">
                      <div className="flex items-start sm:items-center gap-3">
                        <Archive className="w-4 h-4 flex-shrink-0 mt-0.5 sm:mt-0" />
                        <div className="min-w-0 flex-1">
                          <p className="font-medium text-sm md:text-base">archive all chats</p>
                          <p className="text-xs md:text-sm text-muted-foreground">
                            move all conversations to archive
                          </p>
                        </div>
                      </div>{' '}
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={handleArchiveAllChats}
                        disabled={isArchiving}
                        className={cn(
                          'w-full sm:w-auto flex-shrink-0',
                          confirmArchive
                            ? 'bg-orange-500/10 border-orange-500/30 text-orange-600'
                            : ''
                        )}
                      >
                        {isArchiving ? (
                          <>
                            <Loader2 className="w-3 h-3 mr-1 animate-spin" />
                            archiving...
                          </>
                        ) : confirmArchive ? (
                          'confirm?'
                        ) : (
                          'archive all'
                        )}
                      </Button>
                    </div>

                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 p-3 rounded-lg border border-destructive/20">
                      <div className="flex items-start sm:items-center gap-3">
                        <Trash2 className="w-4 h-4 text-destructive flex-shrink-0 mt-0.5 sm:mt-0" />
                        <div className="min-w-0 flex-1">
                          <p className="font-medium text-sm md:text-base">delete all chats</p>
                          <p className="text-xs md:text-sm text-muted-foreground">
                            permanently delete all conversations
                          </p>
                        </div>
                      </div>{' '}
                      <Button
                        variant="destructive"
                        size="sm"
                        onClick={handleDeleteAllChats}
                        disabled={isDeleting}
                        className={cn(
                          'w-full sm:w-auto flex-shrink-0',
                          confirmDelete ? 'bg-red-600 hover:bg-red-700' : ''
                        )}
                      >
                        {isDeleting ? (
                          <>
                            <Loader2 className="w-3 h-3 mr-1 animate-spin" />
                            deleting...
                          </>
                        ) : confirmDelete ? (
                          'confirm?'
                        ) : (
                          'delete all'
                        )}
                      </Button>
                    </div>
                  </>
                ) : (
                  <div className="flex flex-col h-full space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-border">
                      <h4 className="font-medium text-lg">archived chats</h4>
                      <div className="flex gap-2">
                        {archivedChats.length > 0 && (
                          <Button
                            variant="destructive"
                            size="sm"
                            onClick={handleDeleteAllArchivedChats}
                            disabled={isDeletingArchived}
                            className={cn(
                              'flex-shrink-0',
                              confirmDeleteArchived ? 'bg-red-600 hover:bg-red-700' : ''
                            )}
                          >
                            {isDeletingArchived ? (
                              <>
                                <Loader2 className="w-3 h-3 mr-1 animate-spin" />
                                deleting...
                              </>
                            ) : confirmDeleteArchived ? (
                              'confirm delete all?'
                            ) : (
                              <>
                                <Trash2 className="w-3 h-3 mr-1" />
                                delete all
                              </>
                            )}
                          </Button>
                        )}
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setShowArchivedChats(false)}
                          className="flex-shrink-0"
                        >
                          back
                        </Button>
                      </div>
                    </div>

                    {loadingArchived ? (
                      <div className="flex items-center justify-center flex-1 min-h-[200px]">
                        <Loader2 className="w-6 h-6 animate-spin" />
                      </div>
                    ) : archivedChats.length === 0 ? (
                      <div className="flex items-center justify-center flex-1 min-h-[200px] text-muted-foreground">
                        <div className="text-center">
                          <Archive className="w-12 h-12 mx-auto mb-3 opacity-50" />
                          <p className="font-medium mb-1 text-sm md:text-base">
                            no archived chats found
                          </p>
                          <p className="text-xs md:text-sm">
                            archived conversations will appear here
                          </p>
                        </div>
                      </div>
                    ) : (
                      <div className="flex-1 overflow-y-auto space-y-2 min-h-0">
                        <div className="grid gap-2">
                          {archivedChats.map(chat => (
                            <div
                              key={chat.id}
                              className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 p-4 rounded-lg border border-border hover:bg-muted/30 transition-colors"
                            >
                              <div className="flex-1 min-w-0">
                                <p className="font-medium truncate text-sm md:text-base mb-1">
                                  {chat.title}
                                </p>
                                <div className="flex items-center gap-4 text-xs md:text-sm text-muted-foreground">
                                  <span>
                                    Created: {new Date(chat.createdAt).toLocaleDateString()}
                                  </span>
                                  <span>
                                    Archived: {new Date(chat.updatedAt).toLocaleDateString()}
                                  </span>
                                </div>
                              </div>
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => handleRestoreChat(chat.id)}
                                disabled={restoringChats.has(chat.id)}
                                className="w-full sm:w-auto flex-shrink-0"
                              >
                                {restoringChats.has(chat.id) ? (
                                  <>
                                    <Loader2 className="w-3 h-3 mr-1 animate-spin" />
                                    restoring...
                                  </>
                                ) : (
                                  'restore'
                                )}
                              </Button>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        )

      case 'personalization':
        const backgroundOptions: Array<{
          type: SelectableBackgroundType
          name: string
          description: string
        }> = [
          {
            type: 'aurora',
            name: 'aurora',
            description: 'animated aurora borealis effect with flowing colors',
          },
          {
            type: 'beams',
            name: 'light beams',
            description: 'dynamic light beams with subtle animations',
          },
          {
            type: 'dither',
            name: 'dither',
            description: 'retro dithered waves with pixel art aesthetics',
          },
          {
            type: 'floating-lines',
            name: 'floating lines',
            description: 'high-energy neon lines with parallax and bend effects',
          },
          {
            type: 'terminal',
            name: 'faulty terminal',
            description: 'retro CRT matrix with scanlines and glitches',
          },
          {
            type: 'grid',
            name: 'reactive grid',
            description: '3D neon scanning grid with motion parallax',
          },
          {
            type: 'color-bands',
            name: 'color bands',
            description: 'shimmering ribbon gradients with warp and parallax',
          },
          {
            type: 'gradient',
            name: 'gradient',
            description: 'smooth color gradient background',
          },
          {
            type: 'solid',
            name: 'lights out',
            description: 'what it says',
          },
        ]

        return (
          <div className="space-y-6">
            <div>
              <h3 className="text-lg md:text-xl font-semibold mb-4">personalization</h3>

              <div className="space-y-6">
                <div className="space-y-4">
                  <div className="flex items-center gap-3 mb-4">
                    <Music className="w-5 h-5 text-primary" />
                    <h4 className="font-semibold text-base">mini player</h4>
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 p-3 rounded-lg border border-border">
                    <div className="space-y-0.5">
                      <Label htmlFor="mini-player-enabled" className="text-sm md:text-base">
                        enable mini player
                      </Label>
                      <p className="text-xs md:text-sm text-muted-foreground">
                        show the floating music player bubble for YouTube playback
                      </p>
                    </div>
                    <Switch
                      id="mini-player-enabled"
                      checked={miniPlayerEnabled}
                      onCheckedChange={handleMiniPlayerToggle}
                      className="flex-shrink-0"
                    />
                  </div>
                </div>

                <div className="space-y-4">
                  <div className="flex items-center gap-3 mb-4">
                    <Palette className="w-5 h-5 text-primary" />
                    <h4 className="font-semibold text-base">custom backgrounds</h4>
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 p-3 rounded-lg border border-border">
                    <div className="space-y-0.5">
                      <Label htmlFor="background-enabled" className="text-sm md:text-base">
                        enable custom backgrounds
                      </Label>
                      <p className="text-xs md:text-sm text-muted-foreground">
                        show animated background effects throughout the app
                      </p>
                    </div>
                    <Switch
                      id="background-enabled"
                      checked={backgroundConfig.enabled}
                      onCheckedChange={handleBackgroundToggle}
                      disabled={loadingPreferences}
                      className="flex-shrink-0"
                    />
                  </div>

                  {backgroundConfig.enabled && (
                    <div className="space-y-3">
                      <Label className="text-sm font-medium">background style</Label>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {backgroundOptions.map(option => (
                          <button
                            key={option.type}
                            onClick={() => handleBackgroundTypeChange(option.type)}
                            disabled={loadingPreferences}
                            className={cn(
                              'relative p-4 rounded-lg border-2 text-left transition-all duration-200',
                              'hover:border-primary/50 focus:outline-none focus:ring-2 focus:ring-primary/20',
                              backgroundConfig.type === option.type
                                ? 'border-primary bg-primary/5'
                                : 'border-border hover:bg-muted/50'
                            )}
                          >
                            <div className="mb-3 border border-border/50 rounded-md overflow-hidden">
                              <BackgroundPreview type={option.type} />
                            </div>

                            <div className="space-y-1">
                              <div className="flex items-center gap-2">
                                <h5 className="font-medium text-sm">{option.name}</h5>
                                {backgroundConfig.type === option.type && (
                                  <div className="w-2 h-2 rounded-full bg-primary" />
                                )}
                              </div>
                              <p className="text-xs text-muted-foreground leading-relaxed">
                                {option.description}
                              </p>
                            </div>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        )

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
                className="w-full bg-gradient-to-r from-purple-500 to-pink-500 hover:from-purple-600 hover:to-pink-600 text-white"
              >
                <Zap className="w-4 h-4 mr-2" />
                start tutorial
              </Button>
            </div>
          </div>
        )

      case 'memories':
        return (
          <div className="space-y-6">
            <div>
              <h3 className="text-lg md:text-xl font-semibold mb-4">memory management</h3>
              <div className="border border-border/60 rounded-lg p-4 bg-background">
                <MemoryManagement />
              </div>
            </div>
          </div>
        )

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

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    const touch = e.touches[0]
    if (!touch) return
    const scrollContainer = e.currentTarget
    setTouchStartY(touch.clientY)
    setTouchStartScrollTop(scrollContainer.scrollTop)
    setIsDragging(true)
  }
  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (!isDragging) return
  }

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    setIsDragging(false)
  }

  useEffect(() => {
    setConfirmDelete(false)
    setConfirmArchive(false)
  }, [activeSection])
  useEffect(() => {
    const handleOpenSettings = (event: Event) => {
      if (!(event instanceof CustomEvent)) return
      const detail: unknown = event.detail
      const section = isRecord(detail) ? detail.section : undefined
      if (section === 'feedback') {
        onOpenChange(true)
        setTimeout(() => setActiveSection('feedback'), 50)
      }
    }

    window.addEventListener('openSettings', handleOpenSettings)

    return () => {
      window.removeEventListener('openSettings', handleOpenSettings)
    }
  }, [onOpenChange])

  useEffect(() => {
    if (!open) {
      setConfirmDelete(false)
      setConfirmArchive(false)
      setConfirmDeleteArchived(false)
      setShowArchivedChats(false)
      setRestoringChats(new Set())
    } else if (activeSection !== 'general') {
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
