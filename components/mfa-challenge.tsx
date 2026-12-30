'use client'

import { Bones, Busy } from '@/components/ui/pending'
import { arrayBufferToBase64url, base64urlToArrayBuffer } from '@/lib/webauthn-browser'
import { useState, useEffect, useRef, type FormEvent } from 'react'
import { signOut, useSession } from 'next-auth/react'
import { doorButton, FrontDoor } from '@/components/front-door'
import { Sheet } from '@/components/settings/controls'
import { toast } from 'sonner'
import { loadMfaStatus, useMFA } from '@/contexts/mfa-context'
import { readApiMessage, readJson } from '@/lib/http'
import { asRecord, readString } from '@/components/narrow'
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

function keyProblem(error: unknown): string {
  const name = readString(asRecord(error)?.name)
  if (name === 'NotAllowedError' || name === 'AbortError')
    return 'cancelled or timed out. try again.'
  if (name === 'InvalidStateError') return 'this device has no key for your account.'
  if (name === 'SecurityError') return 'keys only work on www.everything-assistant.com.'
  return 'couldn’t check your key. try again.'
}

/** Asks the server to email a login/step-up code (it enforces a resend cooldown). */
async function requestEmailCode(): Promise<void> {
  try {
    const response = await fetch('/api/user/mfa/email-code', { method: 'POST' })
    if (!response.ok) {
      const { error } = await readApiMessage(response)
      toast.error(error || 'couldn’t send a code. try again.')
      return
    }
    const data = await readJson(response, mfaEmailCodeResponseSchema)
    if (data.sent) toast('code sent')
    else if (data.message) toast.info(data.message)
  } catch (error) {
    console.error('Failed to send MFA email code:', error)
    toast.error('couldn’t send a code. try again.')
  }
}

interface MfaChallengeFormProps {
  mfaStatus: MfaStatusResponse
  /** Called once the server has recorded the verification for this session. */
  onVerified: () => void | Promise<void>
  /** Escape hatch under the form: "cancel" for step-up, "sign out" for the login challenge. */
  secondaryAction: { label: string; onClick: () => void }
}

const primary = doorButton + ' w-full bg-primary text-primary-foreground hover:bg-primary/90'
const quiet =
  'inline-flex min-h-[2.75rem] items-center justify-center rounded-[10px] px-3 text-[0.9375rem] text-muted-foreground transition-colors duration-150 hover:text-foreground disabled:opacity-55'

/**
 * The challenge itself (security key, authenticator/email code, or backup code). Every
 * verification endpoint records the result server-side; the caller only refreshes UI state.
 */
function MfaChallengeForm({ mfaStatus, onVerified, secondaryAction }: MfaChallengeFormProps) {
  const [code, setCode] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [isBackupMode, setIsBackupMode] = useState(false)
  const [isSendingEmail, setIsSendingEmail] = useState(false)
  const [problem, setProblem] = useState('')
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

    setProblem('')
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

      const credential = await navigator.credentials.get({ publicKey: authenticationOptions })
      if (!(credential instanceof PublicKeyCredential)) throw new Error('No credential received')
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

      if (verifyResponse.ok) {
        await onVerified()
      } else {
        setProblem('that key wasn’t accepted.')
      }
    } catch (error) {
      console.error('WebAuthn authentication error:', error)
      setProblem(keyProblem(error))
    } finally {
      setIsLoading(false)
    }
  }

  const handleVerifyCode = async (e: FormEvent) => {
    e.preventDefault()
    if (!code.trim()) return

    if (isBackupMode && mfaStatus.backupCodesCount === 0) {
      return setProblem('no backup codes left.')
    }

    setProblem('')
    setIsLoading(true)
    try {
      const response = await fetch('/api/auth/mfa-verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(isBackupMode ? { backupCode: code.trim() } : { code: code.trim() }),
      })

      const data = await readApiMessage(response)
      if (response.ok) {
        if (data.message?.includes('remaining')) toast.info(data.message)
        await onVerified()
      } else {
        setProblem(
          response.status === 429
            ? 'too many tries. wait a minute.'
            : 'that code isn’t right. try again.'
        )
        setCode('')
      }
    } catch (error) {
      console.error('MFA verification error:', error)
      setProblem('couldn’t check the code. try again.')
    } finally {
      setIsLoading(false)
    }
  }

  const toggleMode = () => {
    setIsBackupMode(!isBackupMode)
    setProblem('')
    setCode('')
  }

  const usesKey = mfaStatus.mfaMethod === 'security_key'
  const label = isBackupMode
    ? 'backup code'
    : isEmailMethod
      ? 'the code we emailed you'
      : 'code from your authenticator app'
  const other = !isBackupMode
    ? 'use a backup code'
    : usesKey
      ? 'use your key'
      : isEmailMethod
        ? 'use an email code'
        : 'use your authenticator app'

  return (
    <div className="grid w-full max-w-[21.25rem] gap-3">
      {usesKey && !isBackupMode ? (
        <button
          type="button"
          onClick={() => void handleWebAuthnAuth()}
          className={primary}
          disabled={isLoading}
        >
          <Busy on={isLoading}>use your key or passkey</Busy>
        </button>
      ) : (
        <form onSubmit={e => void handleVerifyCode(e)} className="grid gap-3">
          <input
            key={label}
            type="text"
            aria-label={label}
            placeholder={label}
            value={code}
            onChange={e =>
              setCode(isBackupMode ? e.target.value : e.target.value.replace(/\D/g, '').slice(0, 6))
            }
            className="min-h-[3.25rem] w-full rounded-[14px] bg-well px-4 text-center text-[1.125rem] tabular-nums tracking-[.12em] shadow-press placeholder:text-[1rem] placeholder:tracking-normal placeholder:text-muted-foreground"
            maxLength={isBackupMode ? 20 : undefined}
            inputMode={isBackupMode ? 'text' : 'numeric'}
            autoComplete="one-time-code"
            disabled={isLoading}
            autoFocus
          />
          <button type="submit" className={primary} disabled={isLoading || !code.trim()}>
            <Busy on={isLoading}>continue</Busy>
          </button>
        </form>
      )}
      {/* The line is always there, so a problem appears without moving the links. */}
      <p role="alert" className="min-h-[1.45em] text-center text-[0.875rem] leading-[1.45]">
        {problem}
      </p>
      <div className="-mt-2 flex flex-wrap items-center justify-center gap-x-2">
        {isEmailMethod && !isBackupMode && (
          <button
            type="button"
            onClick={() => void resendEmailCode()}
            className={quiet}
            disabled={isLoading || isSendingEmail}
          >
            <Busy on={isSendingEmail}>send it again</Busy>
          </button>
        )}
        <button type="button" onClick={toggleMode} className={quiet} disabled={isLoading}>
          {other}
        </button>
        <button
          type="button"
          onClick={secondaryAction.onClick}
          className={quiet}
          disabled={isLoading}
        >
          {secondaryAction.label}
        </button>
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
    <div className="grid w-full max-w-[21.25rem] gap-3">
      <p role="alert" className="text-center text-[0.9375rem]">
        couldn’t load this. check your connection.
      </p>
      <button type="button" onClick={retry} className={primary}>
        try again
      </button>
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

  const leave = () => void signOut({ callbackUrl: '/login' })
  return (
    <FrontDoor title="confirm it’s you">
      <div className="mt-8 flex w-full flex-col items-center sm:mt-9">
        {mfaStatus ? (
          <MfaChallengeForm
            mfaStatus={mfaStatus}
            onVerified={completeVerification}
            secondaryAction={{ label: 'sign out', onClick: leave }}
          />
        ) : (
          loadedStatus === 'error' && <StatusError retry={retry} />
        )}
      </div>
    </FrontDoor>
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
    <Sheet title="confirm it’s you" close={onCancel}>
      {mfaStatus === 'error' ? (
        <StatusError retry={retry} />
      ) : mfaStatus ? (
        <MfaChallengeForm
          mfaStatus={mfaStatus}
          onVerified={onVerified}
          secondaryAction={{ label: 'cancel', onClick: onCancel }}
        />
      ) : (
        <Bones of="verification" widths={[74, 100, 100]} className="bones-code" />
      )}
    </Sheet>
  )
}
