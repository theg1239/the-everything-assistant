'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { signInWithGoogle, warmGoogleSignIn } from '@/lib/google-sign-in'
import { doorButton } from '@/components/front-door'
import { EmailSignIn } from '@/components/email-sign-in'
import { useFlags } from '@/contexts/flags-context'
import { Busy } from '@/components/ui/pending'
import type { SignInRequest } from '@/lib/sign-in-request'

const ERROR_MESSAGES: Record<string, string> = {
  SpotifyLinkRequiresSignIn: 'sign in first to link spotify.',
  OAuthAccountNotLinked: 'use “continue with email” for that address.',
  AccessDenied: 'sign-in was cancelled or denied.',
  SessionRequired: 'sign in to continue.',
  Configuration: 'sign-in is unavailable right now.',
  Verification: 'that sign-in link has expired. try again.',
}

function messageForError(code?: string): string | null {
  if (!code) return null
  return ERROR_MESSAGES[code] ?? 'couldn’t sign in. try again.'
}

const secondary = `${doorButton} bg-popover text-foreground shadow-lift hover:bg-secondary dark:bg-[#34405f] dark:hover:bg-[#3d4a6d]`

interface LoginFormProps {
  callbackUrl?: string
  error?: string
  asked?: SignInRequest | null
  guestUsed?: boolean
}

export function LoginForm({ callbackUrl = '/', error, asked = null, guestUsed }: LoginFormProps) {
  const { guests, emailSignIn } = useFlags()
  const [signingIn, setSigningIn] = useState(false)
  const [request, setRequest] = useState(asked)
  const [withEmail, setWithEmail] = useState(Boolean(asked))
  const [clientNotice, setClientNotice] = useState<string | null>(null)
  const notice = clientNotice ?? messageForError(error)

  useEffect(() => {
    warmGoogleSignIn()
    const restore = (event: PageTransitionEvent) => {
      if (event.persisted) setSigningIn(false)
    }
    window.addEventListener('pageshow', restore)
    return () => window.removeEventListener('pageshow', restore)
  }, [])

  const handleGoogleSignIn = async () => {
    if (signingIn) return
    if (!navigator.onLine) {
      setClientNotice('offline. reconnect to sign in.')
      return
    }
    setClientNotice('')
    setSigningIn(true)
    const problem = await signInWithGoogle(callbackUrl).catch(() => 'failed')
    if (!problem) return
    setSigningIn(false)
    setClientNotice(messageForError(problem))
  }

  if (withEmail && emailSignIn)
    return (
      <EmailSignIn
        callbackUrl={callbackUrl}
        asked={request}
        back={() => {
          setRequest(null)
          setWithEmail(false)
        }}
      />
    )

  return (
    <div className="flex w-full flex-col items-center">
      <div className="mt-8 flex w-full max-w-[21.25rem] flex-col gap-3 sm:mt-9 sm:w-auto sm:max-w-none sm:flex-row sm:gap-3.5">
        <button
          type="button"
          onClick={() => void handleGoogleSignIn()}
          aria-busy={signingIn}
          data-signing-in={signingIn || undefined}
          className={`${doorButton} bg-primary text-primary-foreground hover:bg-primary/90`}
        >
          <Busy on={signingIn}>
            <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="currentColor"
                d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
              />
              <path
                fill="currentColor"
                d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
              />
              <path
                fill="currentColor"
                d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
              />
              <path
                fill="currentColor"
                d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
              />
            </svg>
            continue with google
          </Busy>
        </button>

        {emailSignIn && (
          <button
            type="button"
            inert={signingIn}
            onClick={() => {
              setClientNotice('')
              setWithEmail(true)
            }}
            className={secondary}
          >
            continue with email
          </button>
        )}

        {guests && !guestUsed && (
          <Link href="/" inert={signingIn} className={secondary}>
            try without an account
          </Link>
        )}
      </div>

      <p
        role="status"
        className="mt-4 min-h-[1.45em] text-center text-[0.875rem] leading-[1.45] text-muted-foreground"
      >
        {signingIn ? <span className="sr-only">opening google</span> : notice}
      </p>
    </div>
  )
}
