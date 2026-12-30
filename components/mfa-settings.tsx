'use client'

import { Bones } from '@/components/ui/pending'
import { useEffect, useState } from 'react'
import { useSession } from 'next-auth/react'
import { Fingerprint, Mail, Phone } from '@/components/icons'
import { toast } from 'sonner'
import { confirmMfa, disableMfa, regenerateBackupCodes, startMfa } from '@/app/actions/mfa'
import { Button } from '@/components/ui/button'
import { Confirm, Toggle, field } from './settings/controls'
import { useMFA } from '@/contexts/mfa-context'
import type { Result } from '@/lib/action'
import { readJson } from '@/lib/http'
import { arrayBufferToBase64url, base64urlToArrayBuffer } from '@/lib/webauthn-browser'
import {
  mfaStatusResponseSchema,
  type ConfirmMfa,
  type MfaMethod,
  type MfaStatusResponse,
} from '@/types/api/mfa'

const methods = [
  { method: 'email', label: 'email verification', Icon: Mail },
  { method: 'authenticator', label: 'authenticator app', Icon: Phone },
  { method: 'security_key', label: 'security key', Icon: Fingerprint },
] as const

type Pending = Extract<Awaited<ReturnType<typeof startMfa>>, { ok: true }>['data']

async function registration(
  pending: Extract<Pending, { method: 'security_key' }>,
  changing: boolean
): Promise<ConfirmMfa> {
  const { options } = pending
  const key = await navigator.credentials.create({
    publicKey: {
      rp: options.rp,
      user: { ...options.user, id: base64urlToArrayBuffer(options.user.id) },
      challenge: base64urlToArrayBuffer(options.challenge),
      pubKeyCredParams: options.pubKeyCredParams,
      timeout: options.timeout,
      authenticatorSelection: options.authenticatorSelection,
      attestation: 'none',
    },
  })
  if (
    !(key instanceof PublicKeyCredential) ||
    !(key.response instanceof AuthenticatorAttestationResponse)
  ) {
    throw new Error('Registration cancelled')
  }
  return {
    method: 'security_key',
    changing,
    credential: {
      type: 'public-key',
      id: key.id,
      rawId: arrayBufferToBase64url(key.rawId),
      response: {
        attestationObject: arrayBufferToBase64url(key.response.attestationObject),
        clientDataJSON: arrayBufferToBase64url(key.response.clientDataJSON),
      },
    },
  }
}

function downloadCodes(codes: string[]) {
  const file = new Blob(
    [
      'Everything Assistant backup codes\nKeep these private. Use each code once.\n\n',
      codes.join('\n'),
    ],
    { type: 'text/plain' }
  )
  const link = document.createElement('a')
  link.href = URL.createObjectURL(file)
  link.download = 'everything-assistant-backup-codes.txt'
  link.click()
  URL.revokeObjectURL(link.href)
}

export function MfaSettings() {
  const { data: session, update } = useSession()
  const { requestStepUp } = useMFA()
  const [status, setStatus] = useState<MfaStatusResponse | null>(null)
  const [pending, setPending] = useState<Pending | null>(null)
  const [choosing, setChoosing] = useState(false)
  const [code, setCode] = useState('')
  const [codes, setCodes] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [reload, setReload] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    fetch('/api/user/mfa', { signal, cache: 'no-store' })
      .then(async response => {
        const data = await readJson(response, mfaStatusResponseSchema)
        if (!data.availability) throw new Error('Verification required')
        if (!signal.aborted) setStatus(data)
      })
      .catch(() => {
        if (!signal.aborted) setError('could not load verification settings.')
      })
    return () => controller.abort()
  }, [session?.user?.id, reload])

  if (!status?.availability) {
    return error ? (
      <Button
        variant="outline"
        onClick={() => {
          setError('')
          setReload(reload + 1)
        }}
      >
        {error} Retry
      </Button>
    ) : (
      <Bones of="verification settings" widths={[52, 86, 64]} className="py-4" />
    )
  }

  const { mfaEnabled: enabled, availability, mfaMethod } = status

  async function run<T>(
    action: () => Promise<Result<T>>,
    success: (data: T) => void,
    email = false
  ) {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      let result = await action()
      if (!result.ok && result.code === 'step_up_required') {
        if (!(await requestStepUp())) return
        result = await action()
      }
      if (result.ok) return success(result.data)
      switch (result.code) {
        case 'limited':
          return setError(
            email
              ? 'wait at least one minute before requesting another code. You can request five in 15 minutes.'
              : 'too many attempts. Please try again later.'
          )
        case 'conflict':
          return setError('setup expired or changed. Go back and start again.')
        case 'invalid':
          return setError('verification failed. Check the code or key and try again.')
        case 'unavailable':
          if (email) return setError('email codes are unavailable. Please try again later.')
      }
      setError('could not update verification settings. Please try again.')
    } catch {
      setError('could not reach the server. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  function start(method: MfaMethod) {
    return run(
      () => startMfa({ method, changing: enabled }),
      data => {
        setPending(data)
        setCode('')
      },
      method === 'email'
    )
  }

  function showCodes(fresh: string[]) {
    setCodes(fresh)
    setStatus(
      previous => previous && { ...previous, hasBackupCodes: true, backupCodesCount: fresh.length }
    )
  }

  function changed(method: MfaMethod | null) {
    setStatus(
      previous =>
        previous && {
          ...previous,
          mfaEnabled: !!method,
          mfaMethod: method,
          ...(!method && { hasBackupCodes: false, backupCodesCount: 0 }),
        }
    )
    setChoosing(false)
    setPending(null)
    setCode('')
    setCodes([])
    void update().catch(() => undefined)
    toast.success('verification updated. Other devices have been signed out.')
  }

  async function verify() {
    if (!pending || busy) return
    let input: ConfirmMfa
    if (pending.method === 'security_key') {
      setBusy(true)
      try {
        input = await registration(pending, enabled)
      } catch {
        return setError(
          'Security key registration was cancelled or failed. Check your key and retry.'
        )
      } finally {
        setBusy(false)
      }
    } else {
      input = { method: pending.method, changing: enabled, code }
    }
    await run(
      () => confirmMfa(input),
      data => {
        changed(pending.method)
        if (data.backupCodes) showCodes(data.backupCodes)
      }
    )
  }

  return (
    <section className="space-y-4 [&_button]:h-auto [&_button]:min-h-11 [&_button]:whitespace-normal">
      {!enabled && (
        <Toggle
          label="two-step sign-in"
          checked={choosing}
          disabled={busy || !!pending}
          onChange={setChoosing}
        />
      )}
      <p className="text-sm text-muted-foreground">
        changing verification signs you out on other devices.
      </p>
      {codes.length > 0 ? (
        <div className="space-y-3">
          <p className="text-sm">
            save these backup codes now. Each works once and won’t be shown again.
          </p>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(min(10em,100%),1fr))] gap-2 text-center font-mono rounded border bg-background p-3">
            {codes.map(value => (
              <span key={value}>{value}</span>
            ))}
          </div>
          <div className="flex gap-2 flex-wrap">
            <Button size="sm" variant="outline" onClick={() => downloadCodes(codes)}>
              download
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                navigator.clipboard.writeText(codes.join('\n')).then(
                  () => toast.success('codes copied'),
                  () => toast.error('could not copy codes')
                )
              }
            >
              copy
            </Button>
            <Button size="sm" onClick={() => setCodes([])}>
              done
            </Button>
          </div>
        </div>
      ) : pending ? (
        <div className="space-y-3 text-sm">
          {enabled && <p>your current method stays active until you finish.</p>}
          {pending.method === 'authenticator' && (
            <>
              <p>scan this QR code in your authenticator app or enter the key below.</p>
              <img className="mx-auto" alt="Authenticator setup QR code" src={pending.qrCode} />
              <code className="block break-all text-center">{pending.manualEntryKey}</code>
            </>
          )}
          {pending.method === 'email' && (
            <p>
              check {session?.user?.email || 'your email'} for a code. It expires in 10 minutes.
            </p>
          )}
          {pending.method !== 'security_key' && (
            <input
              aria-label="Verification code"
              autoComplete="one-time-code"
              inputMode="numeric"
              placeholder="6-digit code"
              className={field + ' w-full'}
              value={code}
              onChange={e => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              onKeyDown={e => {
                if (e.key === 'Enter' && code.length === 6) void verify()
              }}
            />
          )}
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              disabled={busy || (pending.method !== 'security_key' && code.length !== 6)}
              onClick={verify}
            >
              {pending.method === 'security_key' ? 'register security key' : 'verify'}
            </Button>
            {pending.method === 'email' && (
              <Button size="sm" disabled={busy} variant="outline" onClick={() => start('email')}>
                resend
              </Button>
            )}
            <Button
              size="sm"
              variant="outline"
              disabled={busy}
              onClick={() => {
                setPending(null)
                setCode('')
                setError('')
              }}
            >
              back
            </Button>
          </div>
        </div>
      ) : (
        (enabled || choosing) && (
          <div className="space-y-3">
            {methods.map(({ method, label, Icon }) => {
              const active = enabled && mfaMethod === method
              const available =
                availability[method] &&
                (method !== 'security_key' ||
                  (typeof PublicKeyCredential !== 'undefined' && !!navigator.credentials?.create))
              return (
                <Button
                  key={method}
                  className="w-full flex-wrap justify-start gap-2 text-left"
                  variant="outline"
                  disabled={busy || active || !available}
                  onClick={() => start(method)}
                >
                  <Icon className="size-4 mr-2" />
                  {label}
                  <span className="ml-auto text-xs">
                    {active ? 'current' : !available ? 'unavailable' : ''}
                  </span>
                </Button>
              )
            })}
            {!enabled && (
              <Button
                size="sm"
                variant="outline"
                disabled={busy}
                onClick={() => {
                  setChoosing(false)
                  setError('')
                }}
              >
                cancel
              </Button>
            )}
            {enabled && (
              <div className="flex flex-wrap gap-3 items-center justify-between text-sm">
                <span>{status.backupCodesCount} backup codes left</span>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={busy}
                  onClick={() => run(regenerateBackupCodes, showCodes)}
                >
                  replace codes
                </Button>
              </div>
            )}
          </div>
        )
      )}
      {enabled && !pending && !codes.length && !busy && (
        <Confirm
          label="disable two-step sign-in"
          action={() => run(disableMfa, () => changed(null))}
        >
          future sign-ins will no longer require a second step.
        </Confirm>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </section>
  )
}
