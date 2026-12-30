import { isRecord } from '@/lib/json'
import type { AppUIMessage } from '@/lib/ai-message-conversion'
import { sanitizePendingGuestQuestion } from '@/lib/guest-personal'

/**
 * Client-side persistence and sign-in handoff for guest chat.
 *
 * Design invariants:
 * - The server is the only quota authority. Any cached quota snapshot includes
 *   `resetAt` and is discarded automatically once `now >= resetAt`.
 * - Legacy `userMessageCount` values (which had no reset time) are ignored so
 *   returning guests are never stuck behind an expired client counter.
 * - `ea.guest-session` is NEVER deleted when `/api/guest/import` fails; it is
 *   cleared only after the server confirms the import with HTTP 200.
 */

export const GUEST_STORAGE_KEY = 'ea.guest-session'
export const GUEST_HANDOFF_KEY = 'ea.guest-signin-handoff'

export interface StoredGuestQuota {
  limit: number
  remaining: number
  resetAt: number
}

export interface StoredGuestSession {
  chatId: string
  messages: AppUIMessage[]
  draft: string
  quota: StoredGuestQuota | null
  pendingQuestion: string | null
  lastUpdated: string
}

export interface PostSignInHandoff {
  draft: string | null
  pendingQuestion: string | null
  targetChatId?: string
}

export interface StorageLike {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem(key: string): void
}

const isStoredUiMessage = (value: unknown): value is AppUIMessage =>
  isRecord(value) &&
  typeof value.id === 'string' &&
  (value.role === 'user' || value.role === 'assistant' || value.role === 'system') &&
  Array.isArray(value.parts)

function parseStoredQuota(raw: unknown, now: number): StoredGuestQuota | null {
  if (!isRecord(raw)) return null
  const limit = typeof raw.limit === 'number' && Number.isFinite(raw.limit) ? raw.limit : null
  const remaining =
    typeof raw.remaining === 'number' && Number.isFinite(raw.remaining) ? raw.remaining : null
  const resetAt =
    typeof raw.resetAt === 'number' && Number.isFinite(raw.resetAt) ? raw.resetAt : null
  if (limit === null || remaining === null || resetAt === null) return null
  // Expired server window -> discard cached snapshot so the guest gets a fresh start.
  if (resetAt > 0 && now >= resetAt) return null
  return {
    limit: Math.max(1, limit),
    remaining: Math.max(0, remaining),
    resetAt: Math.max(0, resetAt),
  }
}

export function readStoredGuestSession(
  storage: StorageLike,
  now: number = Date.now()
): StoredGuestSession | null {
  try {
    const raw = storage.getItem(GUEST_STORAGE_KEY)
    if (!raw) return null
    const parsedJson: unknown = JSON.parse(raw)
    if (!isRecord(parsedJson)) return null

    const chatId = typeof parsedJson.chatId === 'string' ? parsedJson.chatId.trim() : ''
    const rawMessages = Array.isArray(parsedJson.messages) ? parsedJson.messages : []
    const messages = rawMessages.filter(isStoredUiMessage)
    const draft = typeof parsedJson.draft === 'string' ? parsedJson.draft : ''
    const quota = parseStoredQuota(parsedJson.quota, now)
    const pendingQuestion = sanitizePendingGuestQuestion(parsedJson.pendingQuestion)
    const lastUpdated =
      typeof parsedJson.lastUpdated === 'string'
        ? parsedJson.lastUpdated
        : new Date(now).toISOString()

    return {
      chatId,
      messages,
      draft,
      quota,
      pendingQuestion,
      lastUpdated,
    }
  } catch {
    return null
  }
}

export function writeStoredGuestSession(
  storage: StorageLike,
  session: Omit<StoredGuestSession, 'lastUpdated'>,
  now: number = Date.now()
): void {
  try {
    const activeQuota =
      session.quota && (session.quota.resetAt === 0 || now < session.quota.resetAt)
        ? session.quota
        : null
    storage.setItem(
      GUEST_STORAGE_KEY,
      JSON.stringify({
        chatId: session.chatId,
        messages: session.messages,
        draft: session.draft,
        quota: activeQuota,
        pendingQuestion: session.pendingQuestion,
        lastUpdated: new Date(now).toISOString(),
      })
    )
  } catch {
    // Storage full or unavailable in private mode; fail quietly.
  }
}

export function clearStoredGuestSession(storage: StorageLike): void {
  try {
    storage.removeItem(GUEST_STORAGE_KEY)
  } catch {
    // Ignore storage removal errors.
  }
}

export function savePostSignInHandoff(storage: StorageLike, handoff: PostSignInHandoff): void {
  if (!handoff.draft && !handoff.pendingQuestion) return
  try {
    storage.setItem(GUEST_HANDOFF_KEY, JSON.stringify(handoff))
  } catch {
    // Ignore storage errors.
  }
}

export function consumePostSignInHandoff(storage: StorageLike): PostSignInHandoff | null {
  try {
    const raw = storage.getItem(GUEST_HANDOFF_KEY)
    if (!raw) return null
    storage.removeItem(GUEST_HANDOFF_KEY)
    const parsed: unknown = JSON.parse(raw)
    if (!isRecord(parsed)) return null
    const draft = typeof parsed.draft === 'string' && parsed.draft.trim() ? parsed.draft : null
    const pendingQuestion = sanitizePendingGuestQuestion(parsed.pendingQuestion)
    const targetChatId =
      typeof parsed.targetChatId === 'string' && parsed.targetChatId.trim()
        ? parsed.targetChatId.trim()
        : undefined
    if (!draft && !pendingQuestion) return null
    return { draft, pendingQuestion, targetChatId }
  } catch {
    try {
      storage.removeItem(GUEST_HANDOFF_KEY)
    } catch {}
    return null
  }
}

export function parseQuotaFromHeaders(headers: Headers): {
  quota: StoredGuestQuota | null
  verified: boolean | null
} {
  const limitRaw = headers.get('x-guest-limit') ?? headers.get('x-guest-message-limit')
  const remainingRaw = headers.get('x-guest-remaining')
  const resetAtRaw = headers.get('x-guest-reset-at')
  const verifiedRaw = headers.get('x-guest-verified')

  const verified = verifiedRaw === '1' ? true : verifiedRaw === '0' ? false : null

  if (limitRaw === null || remainingRaw === null) {
    return { quota: null, verified }
  }
  const limit = Number.parseInt(limitRaw, 10)
  const remaining = Number.parseInt(remainingRaw, 10)
  const resetAt = resetAtRaw !== null ? Number.parseInt(resetAtRaw, 10) : 0
  if (!Number.isFinite(limit) || !Number.isFinite(remaining)) {
    return { quota: null, verified }
  }

  return {
    quota: {
      limit: Math.max(1, limit),
      remaining: Math.max(0, remaining),
      resetAt: Number.isFinite(resetAt) ? Math.max(0, resetAt) : 0,
    },
    verified,
  }
}

export type GuestImportAttemptResult =
  | { status: 'nothing' }
  | { status: 'draft_only'; draft: string; pendingQuestion: string | null }
  | {
      status: 'imported'
      chatId: string
      path: string
      draft: string | null
      pendingQuestion: string | null
    }
  | { status: 'failed'; message: string; httpStatus?: number }

/**
 * Attempts to move a stored guest chat into the newly signed-in user's account.
 * NEVER deletes `GUEST_STORAGE_KEY` on network or server failure, so the user
 * can retry safely until the server confirms the import with HTTP 200.
 */
export async function attemptGuestSessionImport(
  storage: StorageLike,
  fetchImpl: typeof fetch = fetch,
  now: number = Date.now()
): Promise<GuestImportAttemptResult> {
  const stored = readStoredGuestSession(storage, now)
  if (!stored) return { status: 'nothing' }

  const cleanDraft = stored.draft.trim() ? stored.draft : null
  const cleanPending = stored.pendingQuestion

  // Filter out synthetic error-only bubbles so only real conversation turns import.
  const importableMessages = stored.messages.filter(m => {
    if (m.role !== 'user' && m.role !== 'assistant') return false
    if (isRecord(m.metadata) && m.metadata.error === true) return false
    return m.parts.some(
      p => isRecord(p) && p.type === 'text' && typeof p.text === 'string' && p.text.trim().length > 0
    )
  })

  if (importableMessages.length === 0) {
    clearStoredGuestSession(storage)
    if (cleanDraft || cleanPending) {
      return {
        status: 'draft_only',
        draft: cleanDraft ?? '',
        pendingQuestion: cleanPending,
      }
    }
    return { status: 'nothing' }
  }

  try {
    const res = await fetchImpl('/api/guest/import', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chatId: stored.chatId || undefined,
        messages: importableMessages,
      }),
    })

    if (!res.ok) {
      // Keep localStorage intact so the student never loses their conversation and can retry!
      return {
        status: 'failed',
        httpStatus: res.status,
        message:
          res.status === 401
            ? 'your sign-in session is still finishing — tap retry to move your chat.'
            : "couldn't move your guest chat yet — your messages are still saved locally.",
      }
    }

    const data: unknown = await res.json().catch(() => null)
    const chatId = isRecord(data) && typeof data.chatId === 'string' ? data.chatId : ''
    const path =
      isRecord(data) && typeof data.path === 'string' && data.path.length > 0
        ? data.path
        : chatId
          ? `/chat/${chatId}`
          : ''

    if (!chatId || !path) {
      return {
        status: 'failed',
        message: "received an unexpected import response — your messages are still saved locally.",
      }
    }

    // Only delete local copy AFTER server confirms the import!
    clearStoredGuestSession(storage)
    return {
      status: 'imported',
      chatId,
      path,
      draft: cleanDraft,
      pendingQuestion: cleanPending,
    }
  } catch {
    return {
      status: 'failed',
      message: "couldn't reach the server to move your guest chat — check your connection and retry.",
    }
  }
}
