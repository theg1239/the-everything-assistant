'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { announceChat } from '@/lib/announce-chat'
import type { AppUIMessage } from '@/lib/chat-message'
import type { ChatInputStore } from '@/lib/stores/chat-input-store'
import { parseChatErrorBody } from '@/lib/chat-errors'
import { useTurnstile } from '@/hooks/use-turnstile'
import {
  attemptGuestSessionImport,
  consumePostSignInHandoff,
  parseQuotaFromHeaders,
  readStoredGuestSession,
  savePostSignInHandoff,
  writeStoredGuestSession,
  type GuestQuota,
} from '@/lib/guest-session'

export function useGuestSession({
  isGuest,
  shared,
  resolvedChatId,
  uiMessages,
  inputStore,
  setUiMessages,
  setShowFullChat,
  onSendPendingQuestion,
}: {
  isGuest: boolean
  shared: boolean
  resolvedChatId: string
  uiMessages: AppUIMessage[]
  inputStore: ChatInputStore
  setUiMessages: (messages: AppUIMessage[]) => void
  setShowFullChat: (show: boolean) => void
  onSendPendingQuestion: (question: string) => void
}) {
  const router = useRouter()
  const chatId = useRef(resolvedChatId)
  const [quota, setQuota] = useState<GuestQuota | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [importFailed, setImportFailed] = useState(false)
  const importing = useRef(false)
  const restored = useRef(false)
  const turnstile = useTurnstile()
  const [verified, setVerified] = useState(false)
  const request = useRef(0)
  const pending = useRef<string | null>(null)

  const refreshQuota = useCallback(async () => {
    const id = request.current
    const response = await fetch('/api/guest-chat', { cache: 'no-store' }).catch(() => null)
    if (response?.ok && id === request.current) {
      setQuota(parseQuotaFromHeaders(response.headers))
      setVerified(response.headers.get('x-guest-verified') === '1')
    }
  }, [])

  useEffect(() => {
    if (!isGuest || restored.current) return
    restored.current = true
    const stored = shared ? null : readStoredGuestSession(localStorage)
    if (stored) {
      if (stored.chatId) chatId.current = stored.chatId
      if (stored.messages.length) {
        setUiMessages(stored.messages)
        setShowFullChat(true)
      }
      if (stored.draft && !inputStore.getState().input) inputStore.getState().setInput(stored.draft)
      setQuota(stored.quota)
    }
    void refreshQuota()
  }, [isGuest, shared, inputStore, setShowFullChat, setUiMessages, refreshQuota])

  useEffect(() => {
    if (!isGuest || !quota?.resetAt) return
    const timer = window.setTimeout(
      () => {
        if (Date.now() >= quota.resetAt) setQuota(null)
        void refreshQuota()
      },
      Math.min(2147483647, quota.resetAt - Date.now() + 100)
    )
    return () => window.clearTimeout(timer)
  }, [isGuest, quota, refreshQuota])

  const persist = useCallback(() => {
    if (shared) return
    writeStoredGuestSession(localStorage, {
      chatId: chatId.current,
      messages: uiMessages,
      draft: inputStore.getState().input,
      quota,
      pendingQuestion: pending.current,
    })
  }, [shared, uiMessages, inputStore, quota])

  useEffect(() => {
    if (!isGuest || shared) return
    let timer: number
    const schedule = () => {
      window.clearTimeout(timer)
      timer = window.setTimeout(() => persist(), 150)
    }
    schedule()
    const unsubscribe = inputStore.subscribe(schedule)
    const flush = () => persist()
    window.addEventListener('pagehide', flush)
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener('pagehide', flush)
      unsubscribe()
    }
  }, [isGuest, shared, inputStore, persist])

  const applyHandoff = useCallback(
    ({ draft, pendingQuestion }: { draft: string; pendingQuestion: string | null }) => {
      if (draft && !inputStore.getState().input) inputStore.getState().setInput(draft)
      if (pendingQuestion) onSendPendingQuestion(pendingQuestion)
    },
    [inputStore, onSendPendingQuestion]
  )

  const retryImport = useCallback(async () => {
    if (importing.current) return
    importing.current = true
    setImportFailed(false)
    try {
      const result = await attemptGuestSessionImport(localStorage)
      if (result?.imported) {
        const { chatId, path, title } = result.imported
        const { draft, pendingQuestion } = result
        savePostSignInHandoff(sessionStorage, { draft, pendingQuestion, targetChatId: chatId })
        announceChat({ id: chatId, path, title })
        router.push(path)
      } else if (result) applyHandoff(result)
    } catch {
      setImportFailed(true)
    } finally {
      importing.current = false
    }
  }, [router, applyHandoff])

  useEffect(() => {
    if (isGuest || shared) return
    const handoff = consumePostSignInHandoff(sessionStorage, resolvedChatId)
    if (handoff) applyHandoff(handoff)
    else void retryImport()
  }, [isGuest, shared, resolvedChatId, applyHandoff, retryImport])

  const guestFetch: typeof fetch = async (input, init) => {
    request.current++
    const headers = new Headers(init?.headers)
    if (!verified) {
      const proof = await turnstile.prove()
      if (proof) headers.set('x-turnstile-token', proof)
    }
    const response = await fetch(input, { ...init, headers })
    const current = parseQuotaFromHeaders(response.headers)
    if (current) setQuota(current)
    setVerified(response.headers.get('x-guest-verified') === '1')
    return response
  }

  function handleGuestError(err: unknown) {
    const code = err instanceof Error ? parseChatErrorBody(err.message)?.error : null
    if (code === 'GUEST_LIMIT') return
    setQuota(null)
    void refreshQuota()
    setError(
      !navigator.onLine
        ? "you're offline"
        : code === 'TURNSTILE_REQUIRED'
          ? 'browser check failed'
          : code === 'RATE_LIMIT_EXCEEDED'
            ? 'please wait a moment'
            : code === 'UNAVAILABLE'
              ? 'guest chat unavailable'
              : 'could not answer'
    )
  }

  return {
    quota,
    error,
    importFailed,
    retryImport,
    sitekey: verified ? undefined : turnstile.sitekey,
    markComposerIntent: turnstile.needed ? turnstile.warm : undefined,
    onToken: turnstile.onToken,
    onAsk: turnstile.onAsk,
    guestFetch,
    handleGuestError,
    clearGuestError: () => setError(null),
    signIn(question: string | null = null) {
      pending.current = question
      persist()
      router.push(quota?.remaining === 0 ? '/login?guest=used' : '/login')
    },
    resetGuestConversation() {
      chatId.current = crypto.randomUUID()
      setUiMessages([])
      setShowFullChat(false)
      setError(null)
    },
  }
}
