'use client'

import { memo } from 'react'
import { AlertCircle, Clock, RefreshCw, ShieldCheck, WifiOff, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { formatRelativeReset, type GuestChatError } from '@/lib/guest-errors'
import type { GuestQuotaReason } from '@/lib/guest-policy'
import type { StoredGuestQuota } from '@/lib/guest-session'

export function GoogleMark({ className = 'w-4 h-4 shrink-0' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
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
  )
}

function formatClockTime(resetAt: number): string | null {
  if (!resetAt || resetAt <= Date.now()) return null
  try {
    return new Date(resetAt).toLocaleTimeString([], {
      hour: 'numeric',
      minute: '2-digit',
    })
  } catch {
    return null
  }
}

interface GuestInlineLimitNoticeProps {
  quota: StoredGuestQuota | null
  reason?: GuestQuotaReason
  onContinueWithGoogle: () => void
}

/**
 * Inline conversation card when a guest reaches their daily limit.
 * Replaces the old modal wall and keeps the composer editable so drafts survive sign-in.
 */
export const GuestInlineLimitNotice = memo(function GuestInlineLimitNotice({
  quota,
  reason = 'guest',
  onContinueWithGoogle,
}: GuestInlineLimitNoticeProps) {
  const limit = quota?.limit ?? 10
  const resetAt = quota?.resetAt ?? 0
  const relative = resetAt > 0 ? formatRelativeReset(resetAt) : 'in 24 hours'
  const clockTime = formatClockTime(resetAt)
  const resetClause = clockTime ? `resets ${relative} (around ${clockTime})` : `resets ${relative}`

  const headline =
    reason === 'ip'
      ? 'this network hit today’s guest limit'
      : reason === 'global'
        ? 'guest mode is at capacity for today'
        : `you’ve used all ${limit} free messages for today`

  const detail =
    reason === 'ip'
      ? `${resetClause}. sign in with Google for your own unlimited session — your chat and draft come with you.`
      : `${resetClause}. sign in with Google to keep chatting right now — your chat and draft come with you.`

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="guest-limit-notice"
      className="w-full max-w-3xl mx-auto px-4"
    >
      <div className="rounded-xl border border-border bg-card/90 p-4 text-sm text-foreground space-y-3">
        <div className="space-y-1">
          <p className="font-medium text-foreground">{headline}</p>
          <p className="text-muted-foreground leading-relaxed">{detail}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            onClick={onContinueWithGoogle}
            className="min-h-[44px] px-4 rounded-lg bg-foreground text-background hover:bg-foreground/90 font-medium select-none touch-manipulation active:scale-[0.98] transition-transform duration-150"
          >
            <GoogleMark className="w-4 h-4 mr-2 shrink-0" />
            continue with Google
          </Button>
        </div>
      </div>
    </div>
  )
})

interface GuestInlineErrorNoticeProps {
  error: GuestChatError
  onRetry: () => void
  onContinueWithGoogle?: () => void
  onDismiss?: () => void
}

/**
 * Distinct inline error card for offline, rate limited, unavailable, Turnstile,
 * and server / mid-stream errors — always keeps the student's text and offers retry.
 */
export const GuestInlineErrorNotice = memo(function GuestInlineErrorNotice({
  error,
  onRetry,
  onContinueWithGoogle,
  onDismiss,
}: GuestInlineErrorNoticeProps) {
  if (error.kind === 'guest_limit') return null

  const icon =
    error.kind === 'offline' ? (
      <WifiOff className="h-4 w-4 text-muted-foreground shrink-0 mt-0.5" aria-hidden="true" />
    ) : error.kind === 'rate_limit' ? (
      <Clock className="h-4 w-4 text-muted-foreground shrink-0 mt-0.5" aria-hidden="true" />
    ) : error.kind === 'turnstile_required' ? (
      <ShieldCheck className="h-4 w-4 text-muted-foreground shrink-0 mt-0.5" aria-hidden="true" />
    ) : (
      <AlertCircle className="h-4 w-4 text-destructive shrink-0 mt-0.5" aria-hidden="true" />
    )

  const title =
    error.kind === 'offline'
      ? 'you’re offline'
      : error.kind === 'rate_limit'
        ? 'too many requests'
        : error.kind === 'unavailable'
          ? 'guest mode is unavailable right now'
          : error.kind === 'turnstile_required'
            ? 'verification needed'
            : error.midStream
              ? 'reply cut off mid-answer'
              : 'couldn’t send that message'

  const resetSuffix =
    error.kind === 'rate_limit' && error.resetAt
      ? ` resets ${formatRelativeReset(error.resetAt)}.`
      : ''

  return (
    <div
      role="alert"
      data-testid={`guest-error-${error.kind}`}
      className="w-full max-w-3xl mx-auto px-4"
    >
      <div className="rounded-xl border border-border bg-card/90 p-4 text-sm space-y-3">
        <div className="flex items-start gap-3">
          {icon}
          <div className="flex-1 min-w-0 space-y-1">
            <p className="font-medium text-foreground">{title}</p>
            <p className="text-muted-foreground leading-relaxed">
              {error.message}
              {resetSuffix}
            </p>
          </div>
          {onDismiss && (
            <button
              type="button"
              onClick={onDismiss}
              aria-label="Dismiss error"
              className="min-h-[44px] min-w-[44px] -mt-2 -mr-2 inline-flex items-center justify-center rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted/50 touch-manipulation"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 pl-7">
          <Button
            type="button"
            variant="outline"
            onClick={onRetry}
            className="min-h-[44px] px-4 rounded-lg border-border hover:bg-accent font-medium select-none touch-manipulation active:scale-[0.98] transition-transform duration-150"
          >
            <RefreshCw className="h-3.5 w-3.5 mr-2 shrink-0" aria-hidden="true" />
            try again
          </Button>
          {error.kind === 'unavailable' && onContinueWithGoogle && (
            <Button
              type="button"
              onClick={onContinueWithGoogle}
              className="min-h-[44px] px-4 rounded-lg bg-foreground text-background hover:bg-foreground/90 font-medium select-none touch-manipulation active:scale-[0.98] transition-transform duration-150"
            >
              <GoogleMark className="w-4 h-4 mr-2 shrink-0" />
              continue with Google
            </Button>
          )}
        </div>
      </div>
    </div>
  )
})

interface GuestPersonalSignInCtaProps {
  question: string
  onContinueWithGoogle: (question: string) => void
}

/**
 * Inline action embedded inside an assistant reply when a guest asks for
 * personal VTOP information (grades, attendance, timetable, etc.).
 */
export const GuestPersonalSignInCta = memo(function GuestPersonalSignInCta({
  question,
  onContinueWithGoogle,
}: GuestPersonalSignInCtaProps) {
  return (
    <div
      data-testid="guest-personal-cta"
      className="mt-2 pt-3 border-t border-border/50 flex flex-wrap items-center justify-between gap-3"
    >
      <span className="text-xs text-muted-foreground">
        we&apos;ll carry this chat over and run your question after sign-in.
      </span>
      <Button
        type="button"
        onClick={() => onContinueWithGoogle(question)}
        className="min-h-[44px] px-4 rounded-lg bg-foreground text-background hover:bg-foreground/90 text-sm font-medium select-none touch-manipulation active:scale-[0.98] transition-transform duration-150"
      >
        <GoogleMark className="w-4 h-4 mr-2 shrink-0" />
        continue with Google
      </Button>
    </div>
  )
})

interface GuestLowQuotaCaptionProps {
  remaining: number
  onSignIn: () => void
}

/**
 * Quiet, muted caption shown below the composer ONLY when remaining messages are running low (<= 3).
 */
export const GuestLowQuotaCaption = memo(function GuestLowQuotaCaption({
  remaining,
  onSignIn,
}: GuestLowQuotaCaptionProps) {
  return (
    <p
      data-testid="guest-low-quota"
      aria-live="polite"
      className="px-4 pt-2 text-center text-xs text-muted-foreground tabular-nums"
    >
      {remaining} message{remaining === 1 ? '' : 's'} left today
      <span className="mx-1.5 opacity-50" aria-hidden="true">
        ·
      </span>
      <button
        type="button"
        onClick={onSignIn}
        className="underline underline-offset-2 text-foreground/80 hover:text-foreground transition-colors touch-manipulation py-1"
      >
        sign in for unlimited
      </button>
    </p>
  )
})

interface GuestImportRetryBannerProps {
  message: string
  isRetrying: boolean
  onRetry: () => void
  onDismiss: () => void
}

/**
 * Inline banner shown after sign-in if moving the local guest chat failed.
 * The local conversation stays intact until the server confirms the import.
 */
export const GuestImportRetryBanner = memo(function GuestImportRetryBanner({
  message,
  isRetrying,
  onRetry,
  onDismiss,
}: GuestImportRetryBannerProps) {
  return (
    <div
      role="alert"
      data-testid="guest-import-retry-banner"
      className="w-full max-w-3xl mx-auto px-4 pt-3"
    >
      <div className="rounded-xl border border-border bg-card/95 p-3.5 text-sm flex flex-col sm:flex-row sm:items-center gap-3">
        <div className="flex items-start gap-2.5 flex-1 min-w-0">
          <AlertCircle className="h-4 w-4 text-destructive shrink-0 mt-0.5" aria-hidden="true" />
          <p className="text-foreground/90 leading-snug">{message}</p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <Button
            type="button"
            variant="outline"
            disabled={isRetrying}
            onClick={onRetry}
            className="min-h-[44px] sm:min-h-[36px] px-3.5 rounded-lg touch-manipulation"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 mr-1.5 ${isRetrying ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            {isRetrying ? 'moving...' : 'retry import'}
          </Button>
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Dismiss import notice"
            className="min-h-[44px] min-w-[44px] sm:min-h-[36px] sm:min-w-[36px] inline-flex items-center justify-center rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted/50 touch-manipulation"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  )
})
