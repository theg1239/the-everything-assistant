'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { signIn } from 'next-auth/react'
import { toast } from 'sonner'
import type { AppUIMessage } from '@/lib/ai-message-conversion'
import type { ChatInputStore } from '@/lib/stores/chat-input-store'
import {
  attemptGuestSessionImport,
  clearStoredGuestSession,
  consumePostSignInHandoff,
  parseQuotaFromHeaders,
  readStoredGuestSession,
  savePostSignInHandoff,
  writeStoredGuestSession,
  type StoredGuestQuota,
} from '@/lib/guest-session'
import { classifyGuestChatError, type GuestChatError } from '@/lib/guest-errors'
import { sanitizePendingGuestQuestion } from '@/lib/guest-personal'

/** Show the quiet remaining-count caption only when at or below this threshold. */
export const GUEST_LOW_QUOTA_THRESHOLD = 3

interface UseGuestSessionOptions {
  isGuest: boolean
  userId?: string
  resolvedChatId: string
  uiMessages: AppUIMessage[]
  inputStore: ChatInputStore
  setUiMessages: React.Dispatch<React.SetStateAction<AppUIMessage[]>>
  setShowFullChat: (show: boolean) => void
  onRestoreChatId: (chatId: string) => void
  onNavigateToChat: (path: string) => void
  onSendPendingQuestion?: (question: string) => void
  guestParamPresent?: boolean
}

export interface GuestImportBannerState {
  status: 'idle' | 'importing' | 'failed'
  message: string | null
}

/**
 * Owns all guest-mode client state outside `ChatInterface`:
 * - Restoring & persisting conversation + draft + server-authoritative quota
 * - Wrapping `/api/guest-chat` fetch to read `X-Guest-*` headers & attach Turnstile tokens
 * - Lazy-loading Turnstile only when the guest shows intent to type or clicks a chip
 * - Structured error handling & draft-preserving retry
 * - Seamless Google sign-in + idempotent, retryable chat import & handoff
 */
export function useGuestSession({
  isGuest,
  userId,
  resolvedChatId,
  uiMessages,
  inputStore,
  setUiMessages,
  setShowFullChat,
  onRestoreChatId,
  onNavigateToChat,
  onSendPendingQuestion,
  guestParamPresent,
}: UseGuestSessionOptions) {
  const [quota, setQuota] = useState<StoredGuestQuota | null>(null)
  const [verified, setVerified] = useState(false)
  const [turnstileRequested, setTurnstileRequested] = useState(false)
  const [turnstileResetKey, setTurnstileResetKey] = useState(0)
  const [guestError, setGuestError] = useState<GuestChatError | null>(null)
  const [lastFailedPrompt, setLastFailedPrompt] = useState<string | null>(null)
  const [importBanner, setImportBanner] = useState<GuestImportBannerState>({
    status: 'idle',
    message: null,
  })
  const [isOnline, setIsOnline] = useState(true)

  const hydratedRef = useRef(false)
  const importingRef = useRef(false)
  const handoffAppliedRef = useRef(false)
  const turnstileTokenRef = useRef<string | null>(null)
  const tokenWaitersRef = useRef<Array<(token: string | null) => void>>([])
  const latestMessagesRef = useRef<AppUIMessage[]>(uiMessages)
  const latestChatIdRef = useRef<string>(resolvedChatId)
  const latestQuotaRef = useRef<StoredGuestQuota | null>(quota)
  const pendingQuestionRef = useRef<string | null>(null)
  const lastResponseWasStreamRef = useRef(false)

  latestMessagesRef.current = uiMessages
  latestChatIdRef.current = resolvedChatId
  latestQuotaRef.current = quota

  // Clean legacy `/?guest=1` query param cleanly without reload.
  useEffect(() => {
    if (!isGuest || !guestParamPresent || typeof window === 'undefined') return
    try {
      const url = new URL(window.location.href)
      url.searchParams.delete('guest')
      window.history.replaceState({}, '', url.toString())
    } catch {
      // Ignore history errors.
    }
  }, [isGuest, guestParamPresent])

  // Track online/offline transitions so the offline notice updates automatically.
  useEffect(() => {
    if (typeof window === 'undefined') return
    setIsOnline(window.navigator.onLine)
    const handleOnline = () => {
      setIsOnline(true)
      setGuestError(prev => (prev?.kind === 'offline' ? null : prev))
    }
    const handleOffline = () => setIsOnline(false)
    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)
    return () => {
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
    }
  }, [])

  // Clear expired quota automatically once `resetAt` passes.
  useEffect(() => {
    if (!quota || quota.resetAt <= 0) return
    const msUntilReset = quota.resetAt - Date.now()
    if (msUntilReset <= 0) {
      setQuota(null)
      setGuestError(prev => (prev?.kind === 'guest_limit' ? null : prev))
      return
    }
    // Schedule automatic unlock if reset is within 24h (clamped below setTimeout 32-bit limit).
    const delay = Math.min(msUntilReset + 250, 2_147_000_000)
    const timer = window.setTimeout(() => {
      setQuota(null)
      setGuestError(prev => (prev?.kind === 'guest_limit' ? null : prev))
    }, delay)
    return () => window.clearTimeout(timer)
  }, [quota])

  // Restore saved guest chat, draft, and non-expired quota on mount.
  useEffect(() => {
    if (!isGuest || typeof window === 'undefined' || hydratedRef.current) return
    hydratedRef.current = true
    const stored = readStoredGuestSession(window.localStorage)
    if (!stored) return

    if (stored.chatId) {
      onRestoreChatId(stored.chatId)
    }
    if (stored.messages.length > 0) {
      setUiMessages(stored.messages)
      setShowFullChat(true)
    }
    if (stored.draft && !inputStore.getState().input) {
      inputStore.getState().setInput(stored.draft)
    }
    if (stored.quota) {
      setQuota(stored.quota)
      // Reconcile low/exhausted cached quota with the server (zero quota spend) so a reset
      // unlocks immediately instead of waiting on a stale browser cache.
      if (stored.quota.remaining <= GUEST_LOW_QUOTA_THRESHOLD) {
        void fetch('/api/guest-chat', { method: 'GET', credentials: 'same-origin', cache: 'no-store' })
          .then(res => {
            if (!res.ok) return
            const parsed = parseQuotaFromHeaders(res.headers)
            if (parsed.quota) setQuota(parsed.quota)
            if (parsed.verified !== null) setVerified(parsed.verified)
          })
          .catch(() => undefined)
      }
    }
  }, [isGuest, inputStore, onRestoreChatId, setShowFullChat, setUiMessages])

  const persistNow = useCallback(
    (overrides?: { draft?: string; pendingQuestion?: string | null }) => {
      if (!isGuest || typeof window === 'undefined') return
      const draft = overrides?.draft ?? inputStore.getState().input
      const pendingQuestion =
        overrides?.pendingQuestion !== undefined
          ? overrides.pendingQuestion
          : pendingQuestionRef.current
      writeStoredGuestSession(window.localStorage, {
        chatId: latestChatIdRef.current,
        messages: latestMessagesRef.current,
        draft,
        quota: latestQuotaRef.current,
        pendingQuestion,
      })
    },
    [isGuest, inputStore]
  )

  // Persist messages & quota whenever they change.
  useEffect(() => {
    if (!isGuest || !hydratedRef.current || typeof window === 'undefined') return
    if (uiMessages.length === 0 && !inputStore.getState().input && !quota) return
    persistNow()
  }, [isGuest, uiMessages, quota, persistNow, inputStore])

  // Persist draft text (debounced) so drafts survive reloads and sign-in.
  useEffect(() => {
    if (!isGuest || typeof window === 'undefined') return
    let timer: ReturnType<typeof setTimeout> | undefined
    const unsubscribe = inputStore.subscribe(state => {
      clearTimeout(timer)
      timer = setTimeout(() => {
        if (state.input || latestMessagesRef.current.length > 0 || latestQuotaRef.current) {
          persistNow({ draft: state.input })
        }
      }, 250)
    })
    return () => {
      clearTimeout(timer)
      unsubscribe()
    }
  }, [isGuest, inputStore, persistNow])

  // Signed-in import: idempotent, never clears localStorage on failure, supports retry.
  const runImport = useCallback(async () => {
    if (!userId || typeof window === 'undefined' || importingRef.current) return
    importingRef.current = true
    setImportBanner({ status: 'importing', message: null })

    const result = await attemptGuestSessionImport(window.localStorage)
    importingRef.current = false

    if (result.status === 'nothing') {
      setImportBanner({ status: 'idle', message: null })
      return
    }

    if (result.status === 'draft_only') {
      setImportBanner({ status: 'idle', message: null })
      if (result.draft && !inputStore.getState().input) {
        inputStore.getState().setInput(result.draft)
      }
      if (result.pendingQuestion && onSendPendingQuestion) {
        onSendPendingQuestion(result.pendingQuestion)
      }
      return
    }

    if (result.status === 'imported') {
      setImportBanner({ status: 'idle', message: null })
      savePostSignInHandoff(window.sessionStorage, {
        draft: result.draft,
        pendingQuestion: result.pendingQuestion,
        targetChatId: result.chatId,
      })
      toast.success('moved your guest chat into your account')
      onNavigateToChat(result.path)
      return
    }

    setImportBanner({ status: 'failed', message: result.message })
  }, [userId, inputStore, onNavigateToChat, onSendPendingQuestion])

  useEffect(() => {
    if (!userId || typeof window === 'undefined') return
    const stored = readStoredGuestSession(window.localStorage)
    if (stored) {
      void runImport()
    }
  }, [userId, runImport])

  // Consume post-sign-in draft / pending personal question after landing on the imported chat.
  useEffect(() => {
    if (!userId || typeof window === 'undefined' || handoffAppliedRef.current) return
    const handoff = consumePostSignInHandoff(window.sessionStorage)
    if (!handoff) return
    handoffAppliedRef.current = true

    if (handoff.draft && !inputStore.getState().input) {
      inputStore.getState().setInput(handoff.draft)
    }
    if (handoff.pendingQuestion && onSendPendingQuestion) {
      // Short tick so the target chat view has mounted before dispatching the single-shot question.
      const q = handoff.pendingQuestion
      window.setTimeout(() => onSendPendingQuestion(q), 120)
    }
  }, [userId, inputStore, onSendPendingQuestion])

  // Lazy Turnstile lifecycle: load script only once the guest intends to type or taps a chip.
  const markComposerIntent = useCallback(() => {
    if (!isGuest || verified) return
    setTurnstileRequested(true)
  }, [isGuest, verified])

  const handleTurnstileToken = useCallback((token: string | null) => {
    turnstileTokenRef.current = token
    if (token && tokenWaitersRef.current.length > 0) {
      const waiters = tokenWaitersRef.current.splice(0)
      for (const resolve of waiters) resolve(token)
    }
  }, [])

  const handleTurnstileError = useCallback(() => {
    turnstileTokenRef.current = null
    if (tokenWaitersRef.current.length > 0) {
      const waiters = tokenWaitersRef.current.splice(0)
      for (const resolve of waiters) resolve(null)
    }
  }, [])

  const waitForTurnstileToken = useCallback(
    (timeoutMs = 6000): Promise<string | null> => {
      if (verified) return Promise.resolve(null)
      if (turnstileTokenRef.current) return Promise.resolve(turnstileTokenRef.current)
      setTurnstileRequested(true)
      return new Promise(resolve => {
        let settled = false
        const finish = (token: string | null) => {
          if (settled) return
          settled = true
          clearTimeout(timer)
          resolve(token)
        }
        const timer = window.setTimeout(() => {
          tokenWaitersRef.current = tokenWaitersRef.current.filter(w => w !== finish)
          finish(turnstileTokenRef.current)
        }, timeoutMs)
        tokenWaitersRef.current.push(finish)
      })
    },
    [verified]
  )

  // Custom fetch for DefaultChatTransport: attaches Turnstile token and reads authoritative quota headers.
  const guestFetch: typeof fetch = useCallback(
    async (input, init) => {
      lastResponseWasStreamRef.current = false
      const headers = new Headers(init?.headers)
      if (!verified) {
        const token = turnstileTokenRef.current ?? (await waitForTurnstileToken(4500))
        if (token) {
          headers.set('x-turnstile-token', token)
        }
      }

      const response = await fetch(input, { ...init, headers })

      const contentType = response.headers.get('content-type') ?? ''
      if (response.ok && contentType.includes('text/event-stream')) {
        lastResponseWasStreamRef.current = true
      }

      const { quota: headerQuota, verified: headerVerified } = parseQuotaFromHeaders(
        response.headers
      )
      if (headerQuota) {
        setQuota(headerQuota)
      }
      if (headerVerified === true) {
        setVerified(true)
        turnstileTokenRef.current = null
      }

      if (!response.ok) {
        // Turnstile tokens are single-use; clear and refresh widget if rejected.
        turnstileTokenRef.current = null
        if (response.status === 403) {
          setTurnstileResetKey(k => k + 1)
        }
      }

      return response
    },
    [verified, waitForTurnstileToken]
  )

  const handleGuestError = useCallback(
    (error: unknown, options: { prompt?: string; midStream?: boolean } = {}) => {
      const effectiveMidStream = Boolean(options.midStream || lastResponseWasStreamRef.current)
      lastResponseWasStreamRef.current = false
      const classified = classifyGuestChatError(error, {
        isOnline: typeof window !== 'undefined' ? window.navigator.onLine : isOnline,
        midStream: effectiveMidStream,
      })

      if (classified.kind === 'guest_limit') {
        setQuota(prev => ({
          limit: classified.limit ?? prev?.limit ?? 10,
          remaining: classified.remaining ?? 0,
          resetAt: classified.resetAt ?? prev?.resetAt ?? 0,
        }))
      }
      if (classified.kind === 'turnstile_required') {
        setVerified(false)
        turnstileTokenRef.current = null
        setTurnstileRequested(true)
        setTurnstileResetKey(k => k + 1)
      }

      setGuestError(classified)

      // Keep the student's text! Restore to composer when nothing was typed since submit,
      // and remember it for the inline retry button.
      if (options.prompt) {
        setLastFailedPrompt(options.prompt)
        if (!effectiveMidStream && !inputStore.getState().input.trim()) {
          inputStore.getState().setInput(options.prompt)
        }
      }

      return classified
    },
    [isOnline, inputStore]
  )

  const clearGuestError = useCallback(() => {
    setGuestError(null)
  }, [])

  const resetGuestConversation = useCallback(() => {
    setUiMessages([])
    setShowFullChat(false)
    setGuestError(null)
    setLastFailedPrompt(null)
    pendingQuestionRef.current = null
    if (typeof window !== 'undefined') {
      // Keep server quota snapshot across "new chat", clear messages & draft.
      writeStoredGuestSession(window.localStorage, {
        chatId: latestChatIdRef.current,
        messages: [],
        draft: '',
        quota: latestQuotaRef.current,
        pendingQuestion: null,
      })
    }
  }, [setShowFullChat, setUiMessages])

  const startGoogleSignIn = useCallback(
    (options?: { pendingQuestion?: string }) => {
      const sanitized = sanitizePendingGuestQuestion(options?.pendingQuestion)
      pendingQuestionRef.current = sanitized
      persistNow({ pendingQuestion: sanitized })
      void signIn('google', { callbackUrl: '/' })
    },
    [persistNow]
  )

  const goToLoginPage = useCallback(() => {
    persistNow()
    window.location.assign('/login')
  }, [persistNow])

  const dismissImportBanner = useCallback(() => {
    setImportBanner({ status: 'idle', message: null })
  }, [])

  const discardFailedImport = useCallback(() => {
    if (typeof window !== 'undefined') {
      clearStoredGuestSession(window.localStorage)
    }
    setImportBanner({ status: 'idle', message: null })
  }, [])

  const isLimitReached =
    guestError?.kind === 'guest_limit' ||
    Boolean(quota && quota.remaining <= 0 && (quota.resetAt === 0 || Date.now() < quota.resetAt))

  const showLowQuotaHint =
    isGuest &&
    !isLimitReached &&
    quota !== null &&
    quota.remaining > 0 &&
    quota.remaining <= GUEST_LOW_QUOTA_THRESHOLD

  return {
    quota,
    verified,
    isOnline,
    isLimitReached,
    showLowQuotaHint,
    turnstileRequested: isGuest && turnstileRequested && !verified,
    turnstileResetKey,
    guestError,
    lastFailedPrompt,
    importBanner,
    markComposerIntent,
    handleTurnstileToken,
    handleTurnstileError,
    guestFetch,
    handleGuestError,
    clearGuestError,
    resetGuestConversation,
    startGoogleSignIn,
    goToLoginPage,
    retryImport: runImport,
    dismissImportBanner,
    discardFailedImport,
  }
}
