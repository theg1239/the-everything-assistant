'use client'

import { useState, useEffect } from 'react'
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
  User,
  Archive,
  LogOut,
  Shield,
  Zap,
  Loader2,
  Smartphone,
  Mail,
  Key,
  QrCode,
  Download,
  Copy,
  Eye,
  EyeOff,
  MessageSquarePlus,
  Brain,
  Fingerprint,
  Plug,
  type LucideIcon,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { toast } from 'sonner'
import dynamic from 'next/dynamic'
import { VTOPSettings } from '@/components/vtop-settings'
import { useMFA } from '@/contexts/mfa-context'
import { readApiMessage, readJson } from '@/lib/http'
import { isRecord } from '@/lib/json'
import { asRecord, errorMessage, readString } from '@/components/narrow'
import {
  mfaAuthenticatorChangeStartResponseSchema,
  mfaAvailabilityResponseSchema,
  mfaBackupCodesResponseSchema,
  mfaEmailChangeStartResponseSchema,
  mfaMethodChangeResponseSchema,
  mfaSecurityKeyChangeStartResponseSchema,
  mfaSetupResponseSchema,
  mfaStatusResponseSchema,
  webAuthnCreationOptionsSchema,
  type MfaMethod,
} from '@/types/api/mfa'

const GeneralSettings = dynamic(() => import('./settings/general'))
const PersonalizationSettings = dynamic(() => import('./settings/personalization'))
const DataSettings = dynamic(() => import('./settings/data'))
const Memories = dynamic(() => import('./settings/memories'))
const FeedbackSection = dynamic(() => import('./settings/feedback').then(module => module.FeedbackSection))
const MCPSettings = dynamic(() => import('./mcp-settings').then(module => module.MCPSettings))

const MFA_METHOD_LABELS: Record<MfaMethod, string> = {
  email: 'email verification',
  authenticator: 'authenticator app',
  security_key: 'security key',
}

/** A started-but-unverified `PATCH /api/user/mfa/method` switch (MFA already enabled). */
type PendingMfaMethodChange =
  | { method: 'email' }
  | { method: 'authenticator'; qrCode: string; manualEntryKey: string }
  | { method: 'security_key' }

/** Server errors meaning the pending switch is gone and has to be started again. */
const isExpiredMfaChangeError = (error: string | undefined) =>
  error === 'Verification code expired' ||
  error === 'No pending method change found' ||
  error === 'Setup session expired' ||
  error === 'No WebAuthn setup in progress'

/** An MFA API failure; `expired` means the pending setup/switch has to be started again. */
class MfaRequestError extends Error {
  readonly expired: boolean

  constructor(message: string, expired: boolean) {
    super(message)
    this.name = 'MfaRequestError'
    this.expired = expired
  }
}

const base64urlToArrayBuffer = (base64url: string): ArrayBuffer => {
  const padding = '='.repeat((4 - (base64url.length % 4)) % 4)
  const base64 = (base64url + padding).replace(/-/g, '+').replace(/_/g, '/')
  const rawData = window.atob(base64)
  const outputArray = new Uint8Array(rawData.length)
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i)
  }
  return outputArray.buffer
}

const cloneBufferSource = (value: ArrayBufferLike | ArrayBuffer | Uint8Array): ArrayBuffer => {
  const source = value instanceof Uint8Array ? value : new Uint8Array(value)
  const copy = new Uint8Array(source.length)
  copy.set(source)
  return copy.buffer
}

const arrayBufferToBase64url = (buffer: ArrayBuffer | ArrayBufferView): string => {
  const bytes =
    buffer instanceof ArrayBuffer
      ? new Uint8Array(buffer)
      : new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength)
  let binary = ''
  bytes.forEach(byte => {
    binary += String.fromCharCode(byte)
  })
  const base64 = btoa(binary)
  return base64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '')
}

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
  const { fetchWithStepUp } = useMFA()
  const { setIsOpen: setSidebarOpen } = useSidebar()
  const [activeSection, setActiveSection] = useState(initialSection ?? 'general')
  const [pendingSection, setPendingSection] = useState<string | null>(null)
  const [touchStartY, setTouchStartY] = useState(0)
  const [touchStartScrollTop, setTouchStartScrollTop] = useState(0)
  const [isDragging, setIsDragging] = useState(false)

  const [mfaEnabled, setMfaEnabled] = useState(false)
  const [mfaMethod, setMfaMethod] = useState<'email' | 'authenticator' | 'security_key'>('email')
  const [loadingMfa, setLoadingMfa] = useState(false)
  const [showMfaSetup, setShowMfaSetup] = useState(false)
  const [backupCodes, setBackupCodes] = useState<string[]>([])
  const [showBackupCodes, setShowBackupCodes] = useState(false)
  const [qrCodeUrl, setQrCodeUrl] = useState('')
  const [manualEntryKey, setManualEntryKey] = useState('')
  const [verificationCode, setVerificationCode] = useState('')
  const [setupStep, setSetupStep] = useState<'method' | 'verify' | 'backup'>('method')
  const [pendingMethodChange, setPendingMethodChange] = useState<PendingMfaMethodChange | null>(
    null
  )
  const [methodChangeCode, setMethodChangeCode] = useState('')
  const [methodChangeError, setMethodChangeError] = useState<{
    message: string
    expired: boolean
  } | null>(null)
  const [showBackupCodesReveal, setShowBackupCodesReveal] = useState(false)
  const [mfaAvailability, setMfaAvailability] = useState<{
    email: boolean
    authenticator: boolean
    security_key: boolean
  }>({
    email: true,
    authenticator: true,
    security_key: true,
  })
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

    const mfaSection = Promise.allSettled([
      fetchJsonIfOk('/api/user/mfa', mfaStatusResponseSchema, signal),
      fetchJsonIfOk('/api/user/mfa/availability', mfaAvailabilityResponseSchema, signal),
    ]).then(([statusResult, availabilityResult]) => {
      if (signal.aborted) return
      let loadedMfaMethod: MfaMethod = 'email'

      if (statusResult.status === 'rejected') {
        logLoadError(statusResult.reason)
      } else if (statusResult.value) {
        const mfaData = statusResult.value
        setMfaEnabled(mfaData.mfaEnabled ?? false)
        loadedMfaMethod =
          mfaData.mfaMethod === 'security_key'
            ? 'security_key'
            : mfaData.mfaMethod === 'authenticator'
              ? 'authenticator'
              : 'email'
        setMfaMethod(loadedMfaMethod)
        setBackupCodes(new Array(mfaData.backupCodesCount || 0).fill('••••••••'))
      }

      if (availabilityResult.status === 'rejected') {
        logLoadError(availabilityResult.reason)
      } else if (availabilityResult.value) {
        const hasWebAuthnSupport = !!(
          window.navigator.credentials &&
          typeof window.navigator.credentials.create === 'function' &&
          window.PublicKeyCredential
        )

        const updatedAvailability = {
          ...availabilityResult.value.availability,
          security_key: availabilityResult.value.availability.security_key && hasWebAuthnSupport,
        }

        setMfaAvailability(updatedAvailability)

        if (!updatedAvailability.email && loadedMfaMethod === 'email') {
          if (updatedAvailability.security_key) {
            setMfaMethod('security_key')
          } else {
            setMfaMethod('authenticator')
          }
        }
      }
    }, logLoadError)

    void mfaSection

    return () => controller.abort()
  }, [open, session?.user?.id])

  const handleMfaToggle = async (enabled: boolean) => {
    if (enabled && !mfaEnabled) {
      setShowMfaSetup(true)
      setSetupStep('method')
      return
    }

    setLoadingMfa(true)
    try {
      const response = await fetchWithStepUp('/api/user/mfa', {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
        },
      })

      if (response.ok) {
        setMfaEnabled(false)
        setBackupCodes([])
        setShowMfaSetup(false)
        cancelMfaMethodChange()
        toast.success('MFA disabled successfully')
      } else {
        throw new Error('Failed to disable MFA')
      }
    } catch (error) {
      console.error('Error disabling MFA:', error)
      toast.error('Failed to disable MFA')
    } finally {
      setLoadingMfa(false)
    }
  }

  const initiateMfaSetup = async () => {
    setLoadingMfa(true)
    try {
      const response = await fetch('/api/user/mfa/setup', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          method: mfaMethod,
        }),
      })

      if (response.ok) {
        const data = await readJson(response, mfaSetupResponseSchema)

        if (mfaMethod === 'authenticator') {
          setQrCodeUrl(data.qrCode || '')
          setManualEntryKey(data.secret || '')
        }

        setSetupStep('verify')

        if (mfaMethod === 'email') {
          toast.success(data.message || 'Verification code sent to your email')
        }
      } else {
        throw new Error('Failed to initiate MFA setup')
      }
    } catch (error) {
      console.error('Error initiating MFA setup:', error)
      toast.error('Failed to initiate MFA setup')
    } finally {
      setLoadingMfa(false)
    }
  }

  /**
   * Registers a WebAuthn credential for the pending `security_key` setup or method switch
   * (`tempMfaMethod`), and returns the backup codes the server regenerated.
   */
  const registerSecurityKey = async (): Promise<string[]> => {
    if (!window.navigator.credentials) {
      throw new Error('WebAuthn is not supported in this browser')
    }

    if (!window.PublicKeyCredential) {
      throw new Error('PublicKeyCredential is not supported in this browser')
    }

    console.log('Starting WebAuthn registration for: security_key')
    console.log('Current origin:', window.location.origin)
    console.log('Is HTTPS:', window.location.protocol === 'https:')
    console.log('Is localhost:', window.location.hostname === 'localhost')

    let isPlatformAvailable = false
    try {
      isPlatformAvailable =
        await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable()
      console.log('Platform authenticator available:', isPlatformAvailable)
    } catch (checkError) {
      console.warn('Could not check platform authenticator availability:', checkError)
    }

    const optionsResponse = await fetchWithStepUp('/api/user/mfa/webauthn/register', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
    })

    if (!optionsResponse.ok) {
      const errorData = await readApiMessage(optionsResponse)
      throw new MfaRequestError(
        errorData.error || 'Failed to get registration options',
        isExpiredMfaChangeError(errorData.error)
      )
    }

    const options = await readJson(optionsResponse, webAuthnCreationOptionsSchema)
    console.log('Received WebAuthn options:', options)
    console.log('Challenge type:', typeof options.challenge, 'Length:', options.challenge?.length)
    console.log('User ID type:', typeof options.user.id, 'Length:', options.user.id?.length)

    const userIdBuffer: BufferSource = base64urlToArrayBuffer(options.user.id)
    const challengeBuffer: BufferSource = base64urlToArrayBuffer(options.challenge)

    const credentialCreationOptions: PublicKeyCredentialCreationOptions = {
      rp: options.rp,
      user: {
        ...options.user,
        id: userIdBuffer,
      },
      challenge: challengeBuffer,
      pubKeyCredParams: options.pubKeyCredParams,
      timeout: Math.min(options.timeout || 60000, 60000), // Cap at 60 seconds
      attestation: 'none', // Use 'none' for better compatibility
      authenticatorSelection: {
        userVerification: 'discouraged', // Most compatible setting
        requireResidentKey: false,
        residentKey: 'discouraged',
      },
    }

    console.log('Final credential creation options:', credentialCreationOptions)

    const methodName = 'security key'
    const instructionText =
      "Please use Windows Hello, Touch ID, external key, or your device's built-in authenticator when prompted"

    toast.info(`Setting up ${methodName}. ${instructionText}`, { duration: 5000 })

    let credential: PublicKeyCredential | null = null

    try {
      console.log('Attempting WebAuthn credential creation...')
      const created = await navigator.credentials.create({
        publicKey: credentialCreationOptions,
      })
      credential = created instanceof PublicKeyCredential ? created : null

      console.log('WebAuthn credential created successfully:', credential?.id)
    } catch (webauthnError) {
      console.error('WebAuthn credential creation failed:', webauthnError)
      const webauthnErrorName = readString(asRecord(webauthnError)?.name)

      if (webauthnErrorName === 'NotAllowedError') {
        throw new Error(
          'Security key registration was cancelled, timed out, or blocked. This could be due to Windows Hello setup issues, an unconnected security key, or browser restrictions. Please ensure your authenticator is ready and try again.'
        )
      } else if (webauthnErrorName === 'InvalidStateError') {
        throw new Error(`This ${methodName} is already registered for your account.`)
      } else if (webauthnErrorName === 'NotSupportedError') {
        throw new Error(`Your ${methodName} is not supported by this browser.`)
      } else if (webauthnErrorName === 'ConstraintError') {
        throw new Error(`The ${methodName} does not meet the security requirements.`)
      } else {
        throw new Error(
          `Failed to create ${methodName}: ${errorMessage(webauthnError) || 'Unknown error occurred'}`
        )
      }
    }

    if (!credential) {
      throw new Error('Failed to create credential - no credential returned')
    }

    const response = credential.response
    if (!(response instanceof AuthenticatorAttestationResponse)) {
      throw new Error('Failed to create credential - unexpected credential response')
    }

    console.log('Sending credential to server for verification...')
    const verifyResponse = await fetchWithStepUp('/api/user/mfa/webauthn/verify', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        credential: {
          id: credential.id,
          rawId: arrayBufferToBase64url(cloneBufferSource(credential.rawId)),
          response: {
            attestationObject: arrayBufferToBase64url(
              cloneBufferSource(response.attestationObject)
            ),
            clientDataJSON: arrayBufferToBase64url(cloneBufferSource(response.clientDataJSON)),
          },
          type: credential.type,
          clientExtensionResults: credential.getClientExtensionResults?.() || {},
        },
        method: 'security_key',
      }),
    })

    if (!verifyResponse.ok) {
      const errorData = await readApiMessage(verifyResponse)
      throw new MfaRequestError(
        errorData.error || 'Failed to register security key',
        isExpiredMfaChangeError(errorData.error)
      )
    }
    const data = await readJson(verifyResponse, mfaBackupCodesResponseSchema)
    return data.backupCodes
  }

  const verifyMfaSetup = async () => {
    if (mfaMethod !== 'security_key' && !verificationCode.trim()) {
      toast.error('Please enter the verification code')
      return
    }

    setLoadingMfa(true)
    try {
      if (mfaMethod === 'security_key') {
        const codes = await registerSecurityKey()
        setBackupCodes(codes)
        setMfaEnabled(true)
        setSetupStep('backup')
        toast.success('Security key registered successfully!')
      } else {
        const response = await fetch('/api/user/mfa/verify', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            code: verificationCode,
            method: mfaMethod,
          }),
        })

        if (response.ok) {
          const data = await readJson(response, mfaBackupCodesResponseSchema)
          setBackupCodes(data.backupCodes)
          setMfaEnabled(true)
          setSetupStep('backup')
          toast.success('MFA setup completed successfully')
        } else {
          const errorData = await readApiMessage(response)
          throw new Error(errorData.error || 'Invalid verification code')
        }
      }
    } catch (error) {
      console.error('Error verifying MFA setup:', error)

      toast.error(errorMessage(error) || 'Failed to verify setup')
    } finally {
      setLoadingMfa(false)
    }
  }

  const completeMfaSetup = () => {
    setShowMfaSetup(false)
    setSetupStep('method')
    setVerificationCode('')
    setQrCodeUrl('')
    setManualEntryKey('')
    toast.success('MFA has been successfully enabled for your account')
  }

  const generateNewBackupCodes = async () => {
    setLoadingMfa(true)
    try {
      const response = await fetchWithStepUp('/api/user/mfa/backup-codes', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
      })

      if (response.ok) {
        const data = await readJson(response, mfaBackupCodesResponseSchema)
        setBackupCodes(data.backupCodes)
        toast.success('New backup codes generated successfully')
      } else {
        throw new Error('Failed to generate backup codes')
      }
    } catch (error) {
      console.error('Error generating backup codes:', error)
      toast.error('Failed to generate backup codes')
    } finally {
      setLoadingMfa(false)
    }
  }

  const downloadBackupCodes = () => {
    const codesText = backupCodes.join('\n')
    const blob = new Blob(
      [
        `The Everything Assistant - MFA Backup Codes\nGenerated: ${new Date().toLocaleString()}\n\nKeep these codes safe and secure:\n\n${codesText}\n\nEach code can only be used once.`,
      ],
      {
        type: 'text/plain',
      }
    )
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `the-everything-assistant-backup-codes-${Date.now()}.txt`
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
    toast.success('Backup codes downloaded')
  }

  const copyBackupCodes = async () => {
    try {
      await navigator.clipboard.writeText(backupCodes.join('\n'))
      toast.success('Backup codes copied to clipboard')
    } catch (error) {
      toast.error('Failed to copy backup codes')
    }
  }

  const handleMfaMethodChange = async (method: 'email' | 'authenticator' | 'security_key') => {
    if (!mfaEnabled && setupStep === 'method') {
      setMfaMethod(method)
      return
    }

    if (!mfaEnabled) {
      setMfaMethod(method)
      return
    }

    if (method === mfaMethod) return

    await startMfaMethodChange(method)
  }

  /**
   * Step 1 of switching method while MFA is on: `PATCH /api/user/mfa/method` without a code
   * stages the new method server-side (TOTP secret, emailed code, or WebAuthn registration).
   * The current method stays active until {@link verifyMfaMethodChange} completes the switch.
   */
  const startMfaMethodChange = async (method: MfaMethod) => {
    setLoadingMfa(true)
    setMethodChangeError(null)
    setMethodChangeCode('')
    try {
      const response = await fetchWithStepUp('/api/user/mfa/method', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          newMethod: method,
        }),
      })

      if (!response.ok) {
        const errorData = await readApiMessage(response)
        throw new Error(errorData.error || 'Failed to update MFA method')
      }

      if (method === 'authenticator') {
        const data = await readJson(response, mfaAuthenticatorChangeStartResponseSchema)
        setPendingMethodChange({
          method,
          qrCode: data.qrCode,
          manualEntryKey: data.manualEntryKey,
        })
      } else if (method === 'email') {
        const data = await readJson(response, mfaEmailChangeStartResponseSchema)
        setPendingMethodChange({ method })
        toast.success(data.message || 'Verification code sent to your email')
      } else {
        const data = await readJson(response, mfaSecurityKeyChangeStartResponseSchema)
        setPendingMethodChange({ method })
        toast.success(data.message || 'Please register your security key')
      }
    } catch (error) {
      console.error('Error updating MFA method:', error)
      toast.error(errorMessage(error) || 'Failed to update MFA method')
    } finally {
      setLoadingMfa(false)
    }
  }

  /** Re-reads the server's MFA state (method/enabled) after a change. */
  const refreshMfaStatus = async () => {
    try {
      const response = await fetch('/api/user/mfa')
      if (!response.ok) return
      const data = await readJson(response, mfaStatusResponseSchema)
      setMfaEnabled(data.mfaEnabled)
      if (data.mfaMethod) setMfaMethod(data.mfaMethod)
    } catch (error) {
      console.error('Error refreshing MFA status:', error)
    }
  }

  /**
   * Step 2: email/authenticator re-send the PATCH with `verificationCode`; security keys
   * register through WebAuthn, which also regenerates the backup codes.
   */
  const verifyMfaMethodChange = async () => {
    if (!pendingMethodChange || loadingMfa) return
    const { method } = pendingMethodChange
    const code = methodChangeCode.trim()

    if (method !== 'security_key' && !/^\d{6}$/.test(code)) {
      setMethodChangeError({ message: 'Enter the 6-digit verification code', expired: false })
      return
    }

    setLoadingMfa(true)
    setMethodChangeError(null)
    try {
      if (method === 'security_key') {
        const codes = await registerSecurityKey()
        setBackupCodes(codes)
        setShowBackupCodes(true)
        setShowBackupCodesReveal(true)
        toast.success(
          'Switched to security key. Your backup codes were regenerated: save the new ones below.'
        )
      } else {
        const response = await fetchWithStepUp('/api/user/mfa/method', {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            newMethod: method,
            verificationCode: code,
          }),
        })

        if (!response.ok) {
          const errorData = await readApiMessage(response)
          throw new MfaRequestError(
            errorData.error || 'Failed to verify code',
            isExpiredMfaChangeError(errorData.error)
          )
        }

        await readJson(response, mfaMethodChangeResponseSchema)
        toast.success(`MFA method changed to ${MFA_METHOD_LABELS[method]}`)
      }

      setMfaMethod(method)
      setPendingMethodChange(null)
      setMethodChangeCode('')
      await refreshMfaStatus()
    } catch (error) {
      console.error('Error verifying MFA method change:', error)
      setMethodChangeError({
        message: errorMessage(error) || 'Failed to verify code',
        expired: error instanceof MfaRequestError && error.expired,
      })
    } finally {
      setLoadingMfa(false)
    }
  }

  const cancelMfaMethodChange = () => {
    setPendingMethodChange(null)
    setMethodChangeCode('')
    setMethodChangeError(null)
  }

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
                <div className="space-y-4 p-4 rounded-lg border border-border bg-muted/10">
                  <div className="flex items-center gap-3">
                    <Key className="w-5 h-5 text-primary" />
                    <h4 className="font-semibold text-base">multi-factor authentication</h4>
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 p-3 rounded-lg border border-border bg-background">
                    <div className="space-y-0.5">
                      <Label htmlFor="mfa-enabled" className="text-sm md:text-base">
                        enable two-factor authentication
                      </Label>
                      <p className="text-xs md:text-sm text-muted-foreground">
                        add an extra layer of security to your account
                      </p>
                    </div>
                    <Switch
                      id="mfa-enabled"
                      checked={mfaEnabled}
                      onCheckedChange={handleMfaToggle}
                      disabled={loadingMfa}
                      className="flex-shrink-0"
                    />
                  </div>

                  {(mfaEnabled || showMfaSetup) && (
                    <div className="space-y-4">
                      {pendingMethodChange ? (
                        <div className="space-y-4">
                          <div className="space-y-1">
                            <Label className="text-sm font-medium">
                              switch to {MFA_METHOD_LABELS[pendingMethodChange.method]}
                            </Label>
                            <p className="text-xs text-muted-foreground">
                              {MFA_METHOD_LABELS[mfaMethod]} stays active until you finish this step
                            </p>
                          </div>

                          {pendingMethodChange.method === 'authenticator' && (
                            <div className="space-y-4">
                              <div className="text-center space-y-3">
                                <h4 className="font-medium">scan qr code</h4>
                                <p className="text-sm text-muted-foreground">
                                  scan this qr code with your authenticator app, then enter the
                                  6-digit code it shows
                                </p>

                                <div className="flex justify-center">
                                  <div className="p-4 bg-white rounded-lg">
                                    <img
                                      src={pendingMethodChange.qrCode}
                                      alt="QR code for your authenticator app"
                                      className="w-48 h-48"
                                    />
                                  </div>
                                </div>

                                <details className="text-left">
                                  <summary className="text-sm text-muted-foreground cursor-pointer hover:text-foreground">
                                    can't scan? enter manually
                                  </summary>
                                  <div className="mt-2 p-3 bg-muted rounded text-xs font-mono break-all">
                                    {pendingMethodChange.manualEntryKey}
                                  </div>
                                </details>
                              </div>
                            </div>
                          )}

                          {pendingMethodChange.method === 'email' && (
                            <div className="space-y-3 text-center">
                              <h4 className="font-medium">check your email</h4>
                              <p className="text-sm text-muted-foreground">
                                we've sent a 6-digit code to{' '}
                                {session?.user?.email || 'your email address'}. it expires in 10
                                minutes.
                              </p>
                            </div>
                          )}

                          {pendingMethodChange.method === 'security_key' && (
                            <div className="space-y-3 text-center">
                              <div className="flex justify-center mb-3">
                                <div className="p-4 bg-blue-50 dark:bg-blue-950/20 rounded-full">
                                  <Fingerprint className="w-8 h-8 text-blue-600 dark:text-blue-400" />
                                </div>
                              </div>
                              <h4 className="font-medium">register your security key</h4>
                              <p className="text-sm text-muted-foreground">
                                click the button below and follow your browser's prompts to register
                                your security key
                              </p>
                              <div className="p-3 bg-muted/50 rounded-lg text-xs text-muted-foreground">
                                your backup codes will be regenerated once the key is registered
                              </div>
                            </div>
                          )}

                          {pendingMethodChange.method !== 'security_key' && (
                            <div className="space-y-3">
                              <Label
                                htmlFor="mfa-method-change-code"
                                className="text-sm font-medium"
                              >
                                enter verification code
                              </Label>
                              <input
                                id="mfa-method-change-code"
                                type="text"
                                inputMode="numeric"
                                autoComplete="one-time-code"
                                pattern="[0-9]*"
                                maxLength={6}
                                value={methodChangeCode}
                                onChange={e => {
                                  setMethodChangeCode(e.target.value.replace(/\D/g, '').slice(0, 6))
                                  setMethodChangeError(null)
                                }}
                                onKeyDown={e => {
                                  if (e.key === 'Enter' && methodChangeCode.length === 6) {
                                    e.preventDefault()
                                    void verifyMfaMethodChange()
                                  }
                                }}
                                disabled={loadingMfa}
                                autoFocus
                                aria-invalid={methodChangeError ? true : undefined}
                                aria-describedby={
                                  methodChangeError ? 'mfa-method-change-error' : undefined
                                }
                                placeholder="000000"
                                className="w-full px-3 py-2 text-center text-lg font-mono tracking-widest border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                              />
                            </div>
                          )}

                          {methodChangeError && (
                            <div
                              id="mfa-method-change-error"
                              role="alert"
                              className="space-y-1 p-3 rounded-lg border border-red-200 bg-red-50/50 text-sm text-red-600 dark:border-red-800 dark:bg-red-950/20 dark:text-red-400"
                            >
                              <p>{methodChangeError.message}</p>
                              {methodChangeError.expired && (
                                <p className="text-xs">
                                  {pendingMethodChange.method === 'authenticator'
                                    ? 'start again to get a new qr code.'
                                    : pendingMethodChange.method === 'email'
                                      ? 'start again to get a new code.'
                                      : 'start again to register your security key.'}
                                </p>
                              )}
                            </div>
                          )}

                          <div className="flex gap-2">
                            {methodChangeError?.expired ? (
                              <Button
                                onClick={() => startMfaMethodChange(pendingMethodChange.method)}
                                disabled={loadingMfa}
                                size="sm"
                                className="flex-1"
                              >
                                {loadingMfa ? (
                                  <>
                                    <Loader2 className="w-3 h-3 mr-1 animate-spin" />
                                    starting...
                                  </>
                                ) : (
                                  'start again'
                                )}
                              </Button>
                            ) : (
                              <Button
                                onClick={verifyMfaMethodChange}
                                disabled={
                                  loadingMfa ||
                                  (pendingMethodChange.method !== 'security_key' &&
                                    methodChangeCode.length !== 6)
                                }
                                size="sm"
                                className="flex-1"
                              >
                                {loadingMfa ? (
                                  <>
                                    <Loader2 className="w-3 h-3 mr-1 animate-spin" />
                                    {pendingMethodChange.method === 'security_key'
                                      ? 'registering...'
                                      : 'verifying...'}
                                  </>
                                ) : pendingMethodChange.method === 'security_key' ? (
                                  'register security key'
                                ) : (
                                  'verify'
                                )}
                              </Button>
                            )}
                            <Button
                              onClick={cancelMfaMethodChange}
                              disabled={loadingMfa}
                              variant="outline"
                              size="sm"
                              className="flex-1"
                            >
                              cancel
                            </Button>
                          </div>

                          {pendingMethodChange.method === 'email' &&
                            !methodChangeError?.expired && (
                              <div className="text-center">
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => startMfaMethodChange('email')}
                                  disabled={loadingMfa}
                                  className="text-xs text-muted-foreground"
                                >
                                  didn't get it? send a new code
                                </Button>
                              </div>
                            )}
                        </div>
                      ) : !showMfaSetup ? (
                        <>
                          <div className="space-y-3">
                            <Label className="text-sm font-medium">
                              current method:{' '}
                              {mfaMethod === 'email'
                                ? 'email verification'
                                : mfaMethod === 'authenticator'
                                  ? 'authenticator app'
                                  : 'security key'}
                            </Label>

                            <div className="space-y-2">
                              {mfaAvailability.email && (
                                <button
                                  onClick={() => handleMfaMethodChange('email')}
                                  disabled={loadingMfa}
                                  className={cn(
                                    'w-full flex items-center justify-between p-3 rounded-lg border transition-colors text-sm md:text-base',
                                    mfaMethod === 'email'
                                      ? 'border-primary bg-primary/5'
                                      : 'border-border hover:bg-muted/50'
                                  )}
                                >
                                  <div className="flex items-center gap-3">
                                    <Mail className="w-4 h-4 flex-shrink-0" />
                                    <div className="text-left">
                                      <div className="font-medium">email verification</div>
                                      <div className="text-xs text-muted-foreground">
                                        receive codes via email
                                      </div>
                                    </div>
                                  </div>
                                  {mfaMethod === 'email' && (
                                    <div className="w-2 h-2 rounded-full bg-primary flex-shrink-0" />
                                  )}
                                </button>
                              )}

                              <button
                                onClick={() => handleMfaMethodChange('authenticator')}
                                disabled={loadingMfa}
                                className={cn(
                                  'w-full flex items-center justify-between p-3 rounded-lg border transition-colors text-sm md:text-base',
                                  mfaMethod === 'authenticator'
                                    ? 'border-primary bg-primary/5'
                                    : 'border-border hover:bg-muted/50'
                                )}
                              >
                                <div className="flex items-center gap-3">
                                  <Smartphone className="w-4 h-4 flex-shrink-0" />
                                  <div className="text-left">
                                    <div className="font-medium">authenticator app</div>
                                    <div className="text-xs text-muted-foreground">
                                      use google authenticator or similar
                                    </div>
                                  </div>
                                </div>
                                {mfaMethod === 'authenticator' && (
                                  <div className="w-2 h-2 rounded-full bg-primary flex-shrink-0" />
                                )}
                              </button>

                              {mfaAvailability.security_key && (
                                <button
                                  onClick={() => handleMfaMethodChange('security_key')}
                                  disabled={loadingMfa}
                                  className={cn(
                                    'w-full flex items-center justify-between p-3 rounded-lg border transition-colors text-sm md:text-base',
                                    mfaMethod === 'security_key'
                                      ? 'border-primary bg-primary/5'
                                      : 'border-border hover:bg-muted/50'
                                  )}
                                >
                                  <div className="flex items-center gap-3">
                                    <Fingerprint className="w-4 h-4 flex-shrink-0" />
                                    <div className="text-left">
                                      <div className="font-medium">security key</div>
                                      <div className="text-xs text-muted-foreground">
                                        use FIDO2/WebAuthn hardware key
                                      </div>
                                    </div>
                                  </div>
                                  {mfaMethod === 'security_key' && (
                                    <div className="w-2 h-2 rounded-full bg-primary flex-shrink-0" />
                                  )}
                                </button>
                              )}
                            </div>
                          </div>


                          <div className="space-y-3 p-3 rounded-lg border border-orange-200 bg-orange-50/50 dark:border-orange-800 dark:bg-orange-950/20">
                            <div className="flex items-center justify-between">
                              <div>
                                <Label className="text-sm font-medium">backup codes</Label>
                                <p className="text-xs text-muted-foreground">
                                  {backupCodes.length} codes available
                                </p>
                              </div>
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => setShowBackupCodes(!showBackupCodes)}
                              >
                                {showBackupCodes ? 'hide' : 'manage'}
                              </Button>
                            </div>

                            {showBackupCodes && (
                              <div className="space-y-3">
                                <div className="flex items-center gap-2 text-xs text-orange-600 dark:text-orange-400">
                                  <Key className="w-3 h-3" />
                                  <span>keep these codes safe - each can only be used once</span>
                                </div>

                                <div className="space-y-2">
                                  <div className="flex items-center justify-between">
                                    <span className="text-sm font-medium">your backup codes</span>
                                    <Button
                                      variant="ghost"
                                      size="sm"
                                      onClick={() =>
                                        setShowBackupCodesReveal(!showBackupCodesReveal)
                                      }
                                      className="h-6 px-2"
                                    >
                                      {showBackupCodesReveal ? (
                                        <EyeOff className="w-3 h-3" />
                                      ) : (
                                        <Eye className="w-3 h-3" />
                                      )}
                                    </Button>
                                  </div>

                                  {showBackupCodesReveal && (
                                    <div className="grid grid-cols-2 gap-2 p-3 bg-background rounded border font-mono text-xs">
                                      {backupCodes.map((code, index) => (
                                        <div key={index} className="text-center py-1">
                                          {code}
                                        </div>
                                      ))}
                                    </div>
                                  )}
                                </div>

                                <div className="flex gap-2">
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={downloadBackupCodes}
                                    className="flex-1"
                                  >
                                    <Download className="w-3 h-3 mr-1" />
                                    download
                                  </Button>
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={copyBackupCodes}
                                    className="flex-1"
                                  >
                                    <Copy className="w-3 h-3 mr-1" />
                                    copy
                                  </Button>
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={generateNewBackupCodes}
                                    disabled={loadingMfa}
                                    className="flex-1"
                                  >
                                    {loadingMfa ? (
                                      <Loader2 className="w-3 h-3 animate-spin" />
                                    ) : (
                                      'regenerate'
                                    )}
                                  </Button>
                                </div>
                              </div>
                            )}
                          </div>
                        </>
                      ) : (
                        <div className="space-y-4">
                          {setupStep === 'method' && (
                            <>
                              <Label className="text-sm font-medium">
                                choose authentication method
                              </Label>
                              <div className="space-y-2">
                                {mfaAvailability.email && (
                                  <button
                                    onClick={() => handleMfaMethodChange('email')}
                                    disabled={loadingMfa}
                                    className={cn(
                                      'w-full flex items-center justify-between p-3 rounded-lg border transition-colors text-sm md:text-base',
                                      mfaMethod === 'email'
                                        ? 'border-primary bg-primary/5'
                                        : 'border-border hover:bg-muted/50'
                                    )}
                                  >
                                    <div className="flex items-center gap-3">
                                      <Mail className="w-4 h-4 flex-shrink-0" />
                                      <div className="text-left">
                                        <div className="font-medium">email verification</div>
                                        <div className="text-xs text-muted-foreground">
                                          receive codes via email
                                        </div>
                                      </div>
                                    </div>
                                    {mfaMethod === 'email' && (
                                      <div className="w-2 h-2 rounded-full bg-primary flex-shrink-0" />
                                    )}
                                  </button>
                                )}

                                {!mfaAvailability.email && (
                                  <div className="p-3 rounded-lg border border-dashed border-muted-foreground/30 bg-muted/20">
                                    <div className="flex items-center gap-3">
                                      <Mail className="w-4 h-4 flex-shrink-0 text-muted-foreground" />
                                      <div className="text-left">
                                        <div className="font-medium text-muted-foreground">
                                          email verification
                                        </div>
                                        <div className="text-xs text-muted-foreground">
                                          unavailable
                                        </div>
                                      </div>
                                    </div>
                                  </div>
                                )}

                                <button
                                  onClick={() => handleMfaMethodChange('authenticator')}
                                  disabled={loadingMfa}
                                  className={cn(
                                    'w-full flex items-center justify-between p-3 rounded-lg border transition-colors text-sm md:text-base',
                                    mfaMethod === 'authenticator'
                                      ? 'border-primary bg-primary/5'
                                      : 'border-border hover:bg-muted/50'
                                  )}
                                >
                                  <div className="flex items-center gap-3">
                                    <Smartphone className="w-4 h-4 flex-shrink-0" />
                                    <div className="text-left">
                                      <div className="font-medium">authenticator app</div>
                                      <div className="text-xs text-muted-foreground">
                                        use google authenticator or similar
                                      </div>
                                    </div>
                                  </div>
                                  {mfaMethod === 'authenticator' && (
                                    <div className="w-2 h-2 rounded-full bg-primary flex-shrink-0" />
                                  )}
                                </button>

                                {mfaAvailability.security_key && (
                                  <button
                                    onClick={() => handleMfaMethodChange('security_key')}
                                    disabled={loadingMfa}
                                    className={cn(
                                      'w-full flex items-center justify-between p-3 rounded-lg border transition-colors text-sm md:text-base',
                                      mfaMethod === 'security_key'
                                        ? 'border-primary bg-primary/5'
                                        : 'border-border hover:bg-muted/50'
                                    )}
                                  >
                                    <div className="flex items-center gap-3">
                                      <Fingerprint className="w-4 h-4 flex-shrink-0" />
                                      <div className="text-left">
                                        <div className="font-medium">security key</div>
                                        <div className="text-xs text-muted-foreground">
                                          use FIDO2/WebAuthn hardware key
                                        </div>
                                      </div>
                                    </div>
                                    {mfaMethod === 'security_key' && (
                                      <div className="w-2 h-2 rounded-full bg-primary flex-shrink-0" />
                                    )}
                                  </button>
                                )}
                              </div>

                              <div className="flex gap-2 pt-2">
                                <Button
                                  onClick={initiateMfaSetup}
                                  disabled={loadingMfa}
                                  size="sm"
                                  className="flex-1"
                                >
                                  {loadingMfa ? (
                                    <>
                                      <Loader2 className="w-3 h-3 mr-1 animate-spin" />
                                      setting up...
                                    </>
                                  ) : (
                                    'continue'
                                  )}
                                </Button>
                                <Button
                                  onClick={() => setShowMfaSetup(false)}
                                  variant="outline"
                                  size="sm"
                                  className="flex-1"
                                >
                                  cancel
                                </Button>
                              </div>
                            </>
                          )}

                          {setupStep === 'verify' && (
                            <>
                              {mfaMethod === 'authenticator' && (
                                <div className="space-y-4">
                                  <div className="text-center space-y-3">
                                    <h4 className="font-medium">scan qr code</h4>
                                    <p className="text-sm text-muted-foreground">
                                      scan this qr code with your authenticator app
                                    </p>

                                    {qrCodeUrl && (
                                      <div className="flex justify-center">
                                        <div className="p-4 bg-white rounded-lg">
                                          <img
                                            src={qrCodeUrl}
                                            alt="QR Code"
                                            className="w-48 h-48"
                                          />
                                        </div>
                                      </div>
                                    )}

                                    <details className="text-left">
                                      <summary className="text-sm text-muted-foreground cursor-pointer hover:text-foreground">
                                        can't scan? enter manually
                                      </summary>
                                      <div className="mt-2 p-3 bg-muted rounded text-xs font-mono break-all">
                                        {manualEntryKey}
                                      </div>
                                    </details>
                                  </div>
                                </div>
                              )}

                              {mfaMethod === 'email' && (
                                <div className="space-y-3 text-center">
                                  <h4 className="font-medium">check your email</h4>
                                  <p className="text-sm text-muted-foreground">
                                    we've sent a verification code to your email address
                                  </p>
                                </div>
                              )}

                              {mfaMethod === 'security_key' && (
                                <div className="space-y-3 text-center">
                                  <div className="flex justify-center mb-3">
                                    <div className="p-4 bg-blue-50 dark:bg-blue-950/20 rounded-full">
                                      <Fingerprint className="w-8 h-8 text-blue-600 dark:text-blue-400" />
                                    </div>
                                  </div>
                                  <h4 className="font-medium">register your security key</h4>
                                  <p className="text-sm text-muted-foreground">
                                    click the button below and follow your browser's prompts to
                                    register your security key
                                  </p>
                                  <div className="p-3 bg-muted/50 rounded-lg text-xs text-muted-foreground">
                                    make sure your security key is connected and ready
                                  </div>
                                </div>
                              )}

                              {mfaMethod !== 'security_key' && (
                                <div className="space-y-3">
                                  <Label className="text-sm font-medium">
                                    enter verification code
                                  </Label>
                                  <input
                                    type="text"
                                    value={verificationCode}
                                    onChange={e => setVerificationCode(e.target.value)}
                                    placeholder="000000"
                                    className="w-full px-3 py-2 text-center text-lg font-mono tracking-widest border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                                    maxLength={6}
                                  />
                                </div>
                              )}

                              <div className="flex gap-2">
                                <Button
                                  onClick={verifyMfaSetup}
                                  disabled={
                                    loadingMfa ||
                                    (mfaMethod !== 'security_key' && !verificationCode.trim())
                                  }
                                  size="sm"
                                  className="flex-1"
                                >
                                  {loadingMfa ? (
                                    <>
                                      <Loader2 className="w-3 h-3 mr-1 animate-spin" />
                                      {mfaMethod === 'security_key'
                                        ? 'registering...'
                                        : 'verifying...'}
                                    </>
                                  ) : mfaMethod === 'security_key' ? (
                                    'register security key'
                                  ) : (
                                    'verify'
                                  )}
                                </Button>
                                <Button
                                  onClick={() => {
                                    setSetupStep('method')
                                    setVerificationCode('')
                                  }}
                                  variant="outline"
                                  size="sm"
                                  className="flex-1"
                                >
                                  back
                                </Button>
                              </div>
                            </>
                          )}

                          {setupStep === 'backup' && (
                            <div className="space-y-4">
                              <div className="text-center space-y-2">
                                <h4 className="font-medium text-green-600">
                                  mfa enabled successfully!
                                </h4>
                                <p className="text-sm text-muted-foreground">
                                  save these backup codes in a secure location
                                </p>
                              </div>

                              <div className="space-y-3 p-4 bg-orange-50 dark:bg-orange-950/20 rounded-lg border border-orange-200 dark:border-orange-800">
                                <div className="flex items-center gap-2 text-sm font-medium text-orange-600 dark:text-orange-400">
                                  <Key className="w-4 h-4" />
                                  backup codes
                                </div>
                                <p className="text-xs text-orange-600 dark:text-orange-400">
                                  each code can only be used once. store them safely!
                                </p>

                                <div className="grid grid-cols-2 gap-2 p-3 bg-background rounded border font-mono text-xs">
                                  {backupCodes.map((code, index) => (
                                    <div key={index} className="text-center py-1">
                                      {code}
                                    </div>
                                  ))}
                                </div>

                                <div className="flex gap-2">
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={downloadBackupCodes}
                                    className="flex-1"
                                  >
                                    <Download className="w-3 h-3 mr-1" />
                                    download
                                  </Button>
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={copyBackupCodes}
                                    className="flex-1"
                                  >
                                    <Copy className="w-3 h-3 mr-1" />
                                    copy
                                  </Button>
                                </div>
                              </div>

                              <Button onClick={completeMfaSetup} size="sm" className="w-full">
                                finish setup
                              </Button>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>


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
      setShowMfaSetup(false)
      setSetupStep('method')
      setVerificationCode('')
      cancelMfaMethodChange()
      setShowBackupCodes(false)
      setShowBackupCodesReveal(false)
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
