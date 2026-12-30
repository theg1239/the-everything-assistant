'use client'

import { arrayBufferToBase64url, base64urlToArrayBuffer } from '@/lib/webauthn-browser'
import { useState, useEffect, useRef, type FormEvent, type ReactNode } from 'react'
import { signOut, useSession } from 'next-auth/react'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { toast } from 'sonner'
import { loadMfaStatus, useMFA } from '@/contexts/mfa-context'
import { readApiMessage, readJson } from '@/lib/http'
import { asRecord, errorMessage, readString } from '@/components/narrow'
import type { AuthenticatorTransport } from '@simplewebauthn/server'
import {
  mfaEmailCodeResponseSchema,
  webAuthnRequestOptionsSchema,
  type MfaStatusResponse,
} from '@/types/api/mfa'

const SUPPORTED_AUTHENTICATOR_TRANSPORTS: AuthenticatorTransport[] = [
  'usb',
  'nfc',
  'ble',
  'hybrid',
  'internal',
]

const isAuthenticatorTransport = (value: string): value is AuthenticatorTransport =>
  SUPPORTED_AUTHENTICATOR_TRANSPORTS.some(transport => transport === value)

const normalizeTransports = (
  transports?: readonly string[]
): AuthenticatorTransport[] | undefined => {
  if (!transports) return undefined
  const filtered = transports.filter(isAuthenticatorTransport)
  return filtered.length ? filtered : undefined
}

function webAuthnErrorMessage(error: unknown): string {
  const errorName = readString(asRecord(error)?.name)
  if (errorName === 'NotAllowedError') {
    return 'Authentication was cancelled, timed out, or blocked. Please try again and ensure you approve any browser prompts.'
  }
  if (errorName === 'InvalidStateError') {
    return 'No registered authenticator found. Please check your device settings or try registering again.'
  }
  if (errorName === 'SecurityError') {
    return 'Security error: this may be due to an insecure connection or invalid configuration.'
  }
  if (errorName === 'AbortError') return 'Authentication was aborted. Please try again.'
  if (errorName === 'ConstraintError') {
    return 'Authentication constraints not satisfied. Please check your authenticator settings.'
  }
  return errorMessage(error) || 'Authentication failed'
}

/** Asks the server to email a login/step-up code (it enforces a resend cooldown). */
async function requestEmailCode(): Promise<void> {
  try {
    const response = await fetch('/api/user/mfa/email-code', { method: 'POST' })
    if (!response.ok) {
      const { error } = await readApiMessage(response)
      toast.error(error || 'Failed to send verification code')
      return
    }
    const data = await readJson(response, mfaEmailCodeResponseSchema)
    if (data.sent) toast.success(data.message || 'Verification code sent to your email')
    else if (data.message) toast.info(data.message)
  } catch (error) {
    console.error('Failed to send MFA email code:', error)
    toast.error('Failed to send verification code')
  }
}

interface MfaChallengeCardProps {
  mfaStatus: MfaStatusResponse
  /** Called once the server has recorded the verification for this session. */
  onVerified: () => void | Promise<void>
  /** Escape hatch under the form: "cancel" for step-up, "sign out" for the login challenge. */
  secondaryAction: { label: string; onClick: () => void }
  title: ReactNode
  floating?: boolean
}

const primaryBtnClass =
  'inline-flex min-h-[48px] w-full items-center justify-center rounded-[10px] bg-primary px-4 text-[0.9375rem] font-medium text-primary-foreground transition-colors duration-150 hover:bg-primary/90 disabled:cursor-default disabled:opacity-55'

const subtleBtnClass =
  'inline-flex min-h-[44px] items-center justify-center rounded-[10px] px-3 text-[0.875rem] font-medium text-muted-foreground transition-colors duration-150 hover:bg-secondary hover:text-foreground disabled:cursor-default disabled:opacity-55'

/**
 * The challenge itself (security key, authenticator/email code, or backup code). Every
 * verification endpoint records the result server-side; the caller only refreshes UI state.
 */
function MfaChallengeCard({
  mfaStatus,
  onVerified,
  secondaryAction,
  title,
  floating = false,
}: MfaChallengeCardProps) {
  const [code, setCode] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [isBackupMode, setIsBackupMode] = useState(false)
  const [isSendingEmail, setIsSendingEmail] = useState(false)
  const emailRequested = useRef(false)
  const isEmailMethod = mfaStatus.mfaMethod === 'email'

  const resendEmailCode = async () => {
    setIsSendingEmail(true)
    await requestEmailCode()
    setIsSendingEmail(false)
  }

  // Email users get a code as soon as the challenge opens.
  useEffect(() => {
    if (!isEmailMethod || emailRequested.current) return
    emailRequested.current = true
    void requestEmailCode()
  }, [isEmailMethod])

  const handleWebAuthnAuth = async () => {
    if (mfaStatus.mfaMethod !== 'security_key') return

    setIsLoading(true)
    try {
      const optionsResponse = await fetch('/api/user/mfa/webauthn/authenticate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      })
      if (!optionsResponse.ok) throw new Error('Failed to get authentication options')

      const options = await readJson(optionsResponse, webAuthnRequestOptionsSchema)
      const allowCredentials: PublicKeyCredentialDescriptor[] | undefined =
        options.allowCredentials && options.allowCredentials.length
          ? options.allowCredentials.map(cred => ({
              type: 'public-key' as const,
              id: base64urlToArrayBuffer(cred.id),
              transports: normalizeTransports(cred.transports),
            }))
          : undefined

      const authenticationOptions: PublicKeyCredentialRequestOptions = {
        challenge: base64urlToArrayBuffer(options.challenge),
        timeout: options.timeout,
        rpId: options.rpId,
        allowCredentials,
        userVerification: options.userVerification,
      }

      let credential: PublicKeyCredential | null
      try {
        const assertion = await navigator.credentials.get({ publicKey: authenticationOptions })
        credential = assertion instanceof PublicKeyCredential ? assertion : null
      } catch (getError) {
        console.error('navigator.credentials.get failed:', getError)
        const getErrorMessage = errorMessage(getError)
        if (readString(asRecord(getError)?.name) === 'NotAllowedError') {
          if (getErrorMessage?.includes('cross-origin')) {
            throw new Error(
              "Cross-origin authentication not allowed. Please ensure you're on the correct domain."
            )
          }
          if (getErrorMessage?.includes('timeout')) {
            throw new Error(
              'Authentication timed out. Please try again and respond more quickly to the prompt.'
            )
          }
          throw new Error(
            'Authentication was blocked or cancelled. Please ensure Windows Hello/Touch ID is set up and you approve the prompt.'
          )
        }
        throw getError
      }

      if (!credential) throw new Error('No credential received')
      const response = credential.response
      if (!(response instanceof AuthenticatorAssertionResponse)) {
        throw new Error('Unexpected credential response')
      }

      const verifyResponse = await fetch('/api/user/mfa/webauthn/verify-auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          credential: {
            id: credential.id,
            rawId: arrayBufferToBase64url(credential.rawId),
            response: {
              authenticatorData: arrayBufferToBase64url(response.authenticatorData),
              clientDataJSON: arrayBufferToBase64url(response.clientDataJSON),
              signature: arrayBufferToBase64url(response.signature),
              userHandle: response.userHandle ? arrayBufferToBase64url(response.userHandle) : null,
            },
            type: credential.type,
            clientExtensionResults: credential.getClientExtensionResults?.() || {},
          },
        }),
      })

      const data = await readApiMessage(verifyResponse)
      if (verifyResponse.ok) {
        toast.success('Authentication successful!')
        await onVerified()
      } else {
        toast.error(data.error || 'Authentication failed')
      }
    } catch (error) {
      console.error('WebAuthn authentication error:', error)
      toast.error(webAuthnErrorMessage(error))
    } finally {
      setIsLoading(false)
    }
  }

  const handleVerifyCode = async (e: FormEvent) => {
    e.preventDefault()
    if (!code.trim()) return

    if (isBackupMode && mfaStatus.backupCodesCount === 0) {
      toast.error(
        'No backup codes available. Please use your authenticator app or contact support.'
      )
      return
    }

    setIsLoading(true)
    try {
      const response = await fetch('/api/auth/mfa-verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(isBackupMode ? { backupCode: code.trim() } : { code: code.trim() }),
      })

      const data = await readApiMessage(response)
      if (response.ok) {
        toast.success('MFA verification successful!')
        if (data.message?.includes('remaining')) toast.info(data.message)
        await onVerified()
      } else {
        toast.error(data.error || `Invalid ${isBackupMode ? 'backup code' : 'verification code'}`)
        setCode('')
      }
    } catch (error) {
      console.error('MFA verification error:', error)
      toast.error('Verification failed. Please try again.')
      setCode('')
    } finally {
      setIsLoading(false)
    }
  }

  const toggleMode = () => {
    setIsBackupMode(!isBackupMode)
    setCode('')
  }

  const promptText = isBackupMode
    ? 'enter your backup code'
    : mfaStatus.mfaMethod === 'email'
      ? 'enter the verification code sent to your email'
      : mfaStatus.mfaMethod === 'security_key'
        ? 'use your security key or device authenticator'
        : 'enter the code from your authenticator app'

  const helpText = isBackupMode
    ? 'having trouble? use your primary sign-in method instead.'
    : mfaStatus.mfaMethod === 'email'
      ? 'having trouble? check your email for the latest code.'
      : mfaStatus.mfaMethod === 'security_key'
        ? 'having trouble? check that your security key or device lock is ready.'
        : 'having trouble? check your authenticator app for the latest code.'

  return (
    <div
      className={`w-full max-w-[410px] rounded-[24px] bg-popover p-6 text-popover-foreground sm:p-8 ${floating ? 'shadow-float' : 'shadow-lift'}`}
    >
      <div className="mb-6 space-y-2">
        {title}
        <p className="text-[0.9375rem] leading-[1.45] text-muted-foreground">{promptText}</p>
      </div>

      <div className="space-y-4">
        {!isBackupMode && mfaStatus.mfaMethod === 'security_key' ? (
          <div className="space-y-3">
            <button
              type="button"
              onClick={() => void handleWebAuthnAuth()}
              className={primaryBtnClass}
              disabled={isLoading}
            >
              {isLoading ? 'authenticating…' : 'authenticate with security key'}
            </button>
            <div className="flex justify-center">
              <button
                type="button"
                onClick={toggleMode}
                className={subtleBtnClass}
                disabled={isLoading}
              >
                use backup code instead
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={e => void handleVerifyCode(e)} className="space-y-3">
            <label className="grid gap-1.5 text-[0.875rem] font-medium text-foreground">
              <span>{isBackupMode ? 'backup code' : 'verification code'}</span>
              <input
                type="text"
                placeholder={isBackupMode ? 'enter backup code' : '000000'}
                value={code}
                onChange={e => setCode(e.target.value)}
                className="min-h-[48px] w-full rounded-[10px] border-0 bg-well px-3 py-2.5 text-center text-[1rem] tracking-widest text-foreground placeholder:text-muted-foreground shadow-press tabular-nums"
                maxLength={isBackupMode ? 20 : 6}
                autoComplete="one-time-code"
                disabled={isLoading}
                autoFocus
              />
            </label>
            <button type="submit" className={primaryBtnClass} disabled={isLoading || !code.trim()}>
              {isLoading ? 'verifying…' : 'verify'}
            </button>

            <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1">
              {!isBackupMode && isEmailMethod && (
                <button
                  type="button"
                  onClick={() => void resendEmailCode()}
                  className={subtleBtnClass}
                  disabled={isLoading || isSendingEmail}
                >
                  {isSendingEmail ? 'sending…' : 'resend code'}
                </button>
              )}
              <button
                type="button"
                onClick={toggleMode}
                className={subtleBtnClass}
                disabled={isLoading}
              >
                {isBackupMode
                  ? mfaStatus.mfaMethod === 'security_key'
                    ? 'use security key instead'
                    : mfaStatus.mfaMethod === 'email'
                      ? 'use email code instead'
                      : 'use authenticator app instead'
                  : 'use backup code instead'}
              </button>
            </div>
          </form>
        )}

        <div className="border-t border-border pt-3 flex flex-col items-center gap-2">
          <button
            type="button"
            onClick={secondaryAction.onClick}
            className={subtleBtnClass}
            disabled={isLoading}
          >
            {secondaryAction.label}
          </button>
          <p className="text-center text-[0.8125rem] leading-[1.45] text-muted-foreground">
            {helpText}
          </p>
        </div>
      </div>
    </div>
  )
}

/** Loads the user's MFA method (`GET /api/user/mfa`, which accepts sessions pending MFA). */
function useMfaStatus() {
  const { data: session } = useSession()
  const [status, setStatus] = useState<MfaStatusResponse | 'error' | null>(null)
  const [attempt, setAttempt] = useState(0)
  const userId = session?.user?.id

  useEffect(() => {
    if (!userId) return
    let cancelled = false
    loadMfaStatus().then(
      data => {
        if (!cancelled) setStatus(data)
      },
      () => {
        if (!cancelled) setStatus('error')
      }
    )
    return () => {
      cancelled = true
    }
  }, [userId, attempt])

  function retry() {
    setStatus(null)
    setAttempt(n => n + 1)
  }

  return { status, retry }
}

function StatusError({ retry }: { retry: () => void }) {
  return (
    <div className="w-full max-w-[410px] rounded-[24px] bg-popover p-6 text-popover-foreground shadow-lift sm:p-8 space-y-4">
      <p role="alert" className="text-[0.9375rem] text-foreground">
        could not load verification.
      </p>
      <div className="flex flex-col gap-2">
        <button type="button" onClick={retry} className={primaryBtnClass}>
          retry
        </button>
        <button
          type="button"
          onClick={() => void signOut({ callbackUrl: '/login' })}
          className={subtleBtnClass}
        >
          sign out
        </button>
      </div>
    </div>
  )
}

/** Full-screen challenge shown by `MFAGate` until the session passes MFA. */
export function MFAChallenge() {
  const { status: loadedStatus, retry } = useMfaStatus()
  const { data: session } = useSession()
  const { completeVerification } = useMFA()
  // The session already carries the MFA method, so render the challenge right away (and send
  // email users their code immediately) instead of waiting on GET /api/user/mfa. The loaded
  // status (backup-code counts) replaces this placeholder when it arrives.
  const sessionMethod = session?.user?.mfaMethod ?? null
  const mfaStatus: MfaStatusResponse | null =
    (loadedStatus === 'error' ? null : loadedStatus) ??
    (sessionMethod
      ? { mfaEnabled: true, mfaMethod: sessionMethod, hasBackupCodes: true, backupCodesCount: 1 }
      : null)

  if (!mfaStatus) {
    return (
      <main
        id="main-content"
        className="flex min-h-[100dvh] items-center justify-center bg-background px-4 py-6 text-foreground"
      >
        {loadedStatus === 'error' ? (
          <StatusError retry={retry} />
        ) : (
          <p className="text-center text-[1.75rem] font-light leading-[1.2] tracking-[-0.025em] text-foreground">
            the everything assistant
          </p>
        )}
      </main>
    )
  }

  return (
    <main
      id="main-content"
      className="flex min-h-[100dvh] flex-col items-center justify-center gap-3 bg-background px-4 py-6 text-foreground"
    >
      <MfaChallengeCard
        mfaStatus={mfaStatus}
        onVerified={completeVerification}
        secondaryAction={{
          label: 'sign out',
          onClick: () => void signOut({ callbackUrl: '/login' }),
        }}
        title={
          <h1 className="text-[1.75rem] font-semibold leading-[1.2] tracking-[-0.04em] text-foreground">
            verify your identity
          </h1>
        }
      />
      {loadedStatus === 'error' && (
        <button type="button" className={subtleBtnClass} onClick={retry}>
          retry loading details
        </button>
      )}
    </main>
  )
}

/**
 * Step-up challenge as a dialog (stacks above other Radix dialogs such as settings), opened by
 * `useMFA().requestStepUp()` before sensitive changes.
 */
export function MfaStepUpDialog({
  onVerified,
  onCancel,
}: {
  onVerified: () => void
  onCancel: () => void
}) {
  const { status: mfaStatus, retry } = useMfaStatus()

  return (
    <Dialog open onOpenChange={open => !open && onCancel()}>
      <DialogContent className="max-w-[410px] border-0 bg-transparent p-0 shadow-none">
        <DialogDescription className="sr-only">
          Confirm it is you with your second factor to continue.
        </DialogDescription>
        {mfaStatus === 'error' ? (
          <>
            <DialogTitle className="sr-only">verification</DialogTitle>
            <StatusError retry={retry} />
          </>
        ) : mfaStatus ? (
          <MfaChallengeCard
            mfaStatus={mfaStatus}
            onVerified={onVerified}
            secondaryAction={{ label: 'cancel', onClick: onCancel }}
            floating
            title={
              <DialogTitle className="text-[1.5rem] font-semibold leading-[1.25] tracking-[-0.035em] text-foreground">
                confirm it’s you
              </DialogTitle>
            }
          />
        ) : (
          <DialogTitle className="rounded-[24px] bg-popover p-8 text-center text-[0.9375rem] font-normal text-muted-foreground shadow-float">
            loading…
          </DialogTitle>
        )}
      </DialogContent>
    </Dialog>
  )
}
