'use client'

import { useEffect, useRef, useState, type FormEvent } from 'react'
import { requestSignInCode, signInWithCode } from '@/app/actions/sign-in'
import { doorButton } from '@/components/front-door'
import { GuestTurnstile } from '@/components/guest-turnstile'
import { Busy } from '@/components/ui/pending'
import { useTurnstile } from '@/hooks/use-turnstile'

const KEY = 'tea-sign-in'
const CODE_LASTS = 10 * 60 * 1000
const RESEND_AFTER = 60 * 1000

type Request = { email: string; at: number }

/** The address a code was just sent to from this tab. */
export function savedRequest(): Request | null {
  try {
    const saved = JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as Request | null
    return saved && typeof saved.email === 'string' && Date.now() - saved.at < CODE_LASTS
      ? saved
      : null
  } catch {
    return null
  }
}

function remember(request: Request | null) {
  try {
    if (request) sessionStorage.setItem(KEY, JSON.stringify(request))
    else sessionStorage.removeItem(KEY)
  } catch {
    // Private windows can refuse storage. The page still works until it is reloaded.
  }
}

const problems = {
  invalid: 'check the address and try again.',
  cooldown: 'we just sent a code there. wait a minute, then ask for a new one.',
  limited: 'too many codes for now. try again later, or use google.',
  unavailable: 'couldn’t send the code. try again.',
  check_failed: 'couldn’t check your browser. try again.',
} as const

const field =
  'min-h-[3.25rem] w-full rounded-[14px] bg-well px-4 text-center shadow-press placeholder:text-muted-foreground'
const primary = doorButton + ' w-full bg-primary text-primary-foreground hover:bg-primary/90'
const quiet =
  'inline-flex min-h-[2.75rem] items-center justify-center rounded-[10px] px-3 text-[0.9375rem] text-muted-foreground transition-colors duration-150 hover:text-foreground disabled:opacity-55'

export function EmailSignIn({ callbackUrl, back }: { callbackUrl: string; back: () => void }) {
  const [sent, setSent] = useState(savedRequest)
  const [email, setEmail] = useState(sent?.email ?? '')
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState<'send' | 'check' | null>(null)
  const [notice, setNotice] = useState('')
  const [canResend, setCanResend] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const { sitekey, onToken, onAsk, warm, prove } = useTurnstile()

  useEffect(() => {
    if (!sent) return
    const wait = sent.at + RESEND_AFTER - Date.now()
    const timer = window.setTimeout(() => setCanResend(true), Math.max(0, wait))
    return () => window.clearTimeout(timer)
  }, [sent])

  async function send(event?: FormEvent) {
    event?.preventDefault()
    if (busy) return
    const again = Boolean(sent)
    setBusy('send')
    setNotice('')
    const result = await prove()
      .then(proof => requestSignInCode({ email, proof }))
      .catch(() => 'unavailable' as const)
    setBusy(null)
    if (result !== 'sent') return setNotice(problems[result])
    const request = { email: email.trim().toLowerCase(), at: Date.now() }
    remember(request)
    setCanResend(false)
    setSent(request)
    setCode('')
    if (again) setNotice('sent. use the newest code.')
  }

  async function check(value: string) {
    if (busy || !sent) return
    setBusy('check')
    setNotice('')
    const result = await signInWithCode({ email: sent.email, code: value }).catch(
      () => 'unavailable' as const
    )
    if (result === 'ok') {
      remember(null)
      window.location.assign(callbackUrl)
      return
    }
    setBusy(null)
    setCode('')
    setNotice(
      result === 'limited'
        ? 'too many tries. ask for a new code.'
        : result === 'wrong'
          ? 'that code isn’t right. try again.'
          : 'couldn’t check the code. try again.'
    )
    requestAnimationFrame(() => input.current?.focus())
  }

  function restart() {
    remember(null)
    setSent(null)
    setCode('')
    setNotice('')
  }

  return (
    <div className="mt-8 grid w-full max-w-[21.25rem] gap-3 sm:mt-9">
      {sent ? (
        <form
          className="grid gap-3"
          onSubmit={event => {
            event.preventDefault()
            if (code.length === 6) void check(code)
          }}
        >
          <p className="-mt-2 mb-1 text-center text-[1rem] leading-[1.45] [overflow-wrap:anywhere]">
            we sent a code to {sent.email}
          </p>
          <input
            ref={input}
            key="code"
            aria-label="the code we emailed you"
            placeholder="6 digit code"
            value={code}
            onChange={event => {
              const next = event.target.value.replace(/\D/g, '').slice(0, 6)
              setCode(next)
              if (next.length === 6 && next !== code) void check(next)
            }}
            className={
              field +
              ' text-[1.125rem] tabular-nums tracking-[.12em] placeholder:text-[1rem] placeholder:tracking-normal'
            }
            inputMode="numeric"
            autoComplete="one-time-code"
            readOnly={busy === 'check'}
            autoFocus
          />
          <button type="submit" className={primary} disabled={busy !== null || code.length < 6}>
            <Busy on={busy === 'check'}>sign in</Busy>
          </button>
        </form>
      ) : (
        <form className="grid gap-3" onSubmit={event => void send(event)}>
          <input
            key="email"
            type="email"
            name="email"
            aria-label="your email"
            placeholder="your email"
            value={email}
            onChange={event => {
              setEmail(event.target.value)
              warm()
            }}
            className={field + ' text-[1.0625rem]'}
            autoComplete="email"
            autoCapitalize="none"
            spellCheck={false}
            maxLength={254}
            required
            autoFocus
          />
          <button type="submit" className={primary} disabled={busy !== null || !email.trim()}>
            <Busy on={busy === 'send'}>email me a code</Busy>
          </button>
        </form>
      )}
      {sitekey && <GuestTurnstile sitekey={sitekey} onToken={onToken} onAsk={onAsk} />}
      {/* The line is always there, so a problem appears without moving the links. */}
      <p role="status" className="min-h-[1.45em] text-center text-[0.875rem] leading-[1.45]">
        {notice}
      </p>
      <div className="-mt-2 flex flex-wrap items-center justify-center gap-x-2">
        {sent ? (
          <>
            <button
              type="button"
              onClick={() => void send()}
              className={quiet}
              disabled={busy !== null || !canResend}
            >
              <Busy on={busy === 'send'}>send it again</Busy>
            </button>
            <button type="button" onClick={restart} className={quiet} disabled={busy !== null}>
              use another email
            </button>
          </>
        ) : (
          <button type="button" onClick={back} className={quiet} disabled={busy !== null}>
            other ways to sign in
          </button>
        )}
      </div>
    </div>
  )
}
