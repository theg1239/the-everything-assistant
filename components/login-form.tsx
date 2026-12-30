'use client'

import { useState } from 'react'
import Link from 'next/link'
import { signIn } from 'next-auth/react'

const ERROR_MESSAGES: Record<string, string> = {
  SpotifyLinkRequiresSignIn: 'sign in with google first to link spotify.',
  OAuthAccountNotLinked: 'that email is already linked to another sign-in method.',
  AccessDenied: 'sign-in was cancelled or denied.',
  SessionRequired: 'sign in to continue.',
  Configuration: 'sign-in is unavailable right now.',
  Verification: 'that sign-in link has expired. try again.',
}

function messageForError(code?: string): string | null {
  if (!code) return null
  return ERROR_MESSAGES[code] ?? 'couldn’t sign in. try again.'
}

interface LoginFormProps {
  callbackUrl?: string
  error?: string
}

export function LoginForm({ callbackUrl = '/', error }: LoginFormProps) {
  const [signingIn, setSigningIn] = useState(false)
  const [clientNotice, setClientNotice] = useState<string | null>(null)

  const notice = signingIn
    ? 'signing in…'
    : (clientNotice ?? messageForError(error))

  const handleGoogleSignIn = async () => {
    if (signingIn) return
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setClientNotice('offline. reconnect to sign in.')
      return
    }
    setClientNotice(null)
    setSigningIn(true)
    try {
      const result = await signIn('google', { callbackUrl })
      if (result?.error) {
        setSigningIn(false)
        setClientNotice(messageForError(result.error))
      }
    } catch {
      setSigningIn(false)
      setClientNotice('couldn’t sign in. try again.')
    }
  }

  return (
    <div className="w-full max-w-[410px] rounded-[24px] bg-popover p-6 text-popover-foreground shadow-lift sm:p-8">
      <h1 className="mb-7 text-center text-[1.75rem] font-light leading-[1.2] tracking-[-0.025em] text-foreground">
        the everything assistant
      </h1>

      <div className="flex flex-col gap-3">
        <button
          type="button"
          onClick={() => void handleGoogleSignIn()}
          disabled={signingIn}
          className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-[10px] bg-primary px-4 text-[0.9375rem] font-medium text-primary-foreground transition-colors duration-150 hover:bg-primary/90 disabled:cursor-default disabled:opacity-75"
        >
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
        </button>

        <Link
          href="/"
          className="inline-flex min-h-[48px] w-full items-center justify-center rounded-[10px] border border-edge bg-transparent px-4 text-[0.9375rem] font-medium text-foreground transition-colors duration-150 hover:bg-secondary"
        >
          try the assistant
        </Link>
      </div>

      {notice && (
        <p role="status" className="mt-4 text-[0.875rem] leading-[1.45] text-muted-foreground">
          {notice}
        </p>
      )}

      <footer className="mt-6 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-border pt-3">
        <Link
          href="/updates"
          className="inline-flex min-h-[44px] items-center text-[0.8125rem] text-muted-foreground transition-colors duration-150 hover:text-foreground"
        >
          updates
        </Link>
        <Link
          href="/guidelines/terms"
          className="inline-flex min-h-[44px] items-center text-[0.8125rem] text-muted-foreground transition-colors duration-150 hover:text-foreground"
        >
          terms of service
        </Link>
        <Link
          href="/guidelines/privacy"
          className="inline-flex min-h-[44px] items-center text-[0.8125rem] text-muted-foreground transition-colors duration-150 hover:text-foreground"
        >
          privacy policy
        </Link>
      </footer>
    </div>
  )
}
