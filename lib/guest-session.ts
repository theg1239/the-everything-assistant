import * as z from 'zod'
import { isRecord } from './json'
import { messageText, type AppUIMessage } from './chat-message'

export const GUEST_STORAGE_KEY = 'ea.guest-session'
const HANDOFF_KEY = 'ea.guest-signin-handoff'

export type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>
const quotaSchema = z.object({
  limit: z.number().positive(),
  remaining: z.number().nonnegative(),
  resetAt: z.number().nonnegative(),
})
export type GuestQuota = z.infer<typeof quotaSchema>
const importedSchema = z.object({ chatId: z.string().min(1), path: z.string(), title: z.string() })
type Handoff = { draft: string; pendingQuestion: string | null }
type GuestSession = Handoff & { chatId: string; messages: AppUIMessage[]; quota: GuestQuota | null }

function sanitizePendingGuestQuestion(raw: unknown) {
  if (typeof raw !== 'string') return null
  const text = raw.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim()
  return text && text.length <= 500 ? text : null
}

function read(storage: StorageLike, key: string) {
  try {
    const data: unknown = JSON.parse(storage.getItem(key) ?? 'null')
    return isRecord(data) ? data : null
  } catch {
    return null
  }
}

function save(storage: StorageLike, key: string, value: unknown) {
  try {
    storage.setItem(key, JSON.stringify(value))
  } catch {}
}

export function readStoredGuestSession(
  storage: StorageLike,
  now = Date.now()
): GuestSession | null {
  const data = read(storage, GUEST_STORAGE_KEY)
  if (!data) return null
  const quota = quotaSchema.safeParse(data.quota).data
  const messages: unknown[] = Array.isArray(data.messages) ? data.messages : []
  if (messages.some(m => isRecord(m) && isRecord(m.metadata) && m.metadata.sharedHistory === true))
    return null
  const kept = messages.filter(
    (m): m is AppUIMessage =>
      isRecord(m) &&
      typeof m.id === 'string' &&
      (m.role === 'user' || m.role === 'assistant') &&
      Array.isArray(m.parts) &&
      m.parts.every(isRecord)
  )
  const last = kept.at(-1)
  if (last?.role === 'user')
    kept.push({
      id: `${last.id}-reply`,
      role: 'assistant',
      parts: [],
      metadata: { retryable: true },
    })
  return {
    chatId: typeof data.chatId === 'string' ? data.chatId : '',
    messages: kept,
    draft: typeof data.draft === 'string' ? data.draft : '',
    quota: quota && quota.resetAt > now ? quota : null,
    pendingQuestion: sanitizePendingGuestQuestion(data.pendingQuestion),
  }
}

export function writeStoredGuestSession(storage: StorageLike, session: GuestSession) {
  save(storage, GUEST_STORAGE_KEY, session)
}

export function savePostSignInHandoff(
  storage: StorageLike,
  handoff: Handoff & { targetChatId: string }
) {
  if (handoff.draft || handoff.pendingQuestion) save(storage, HANDOFF_KEY, handoff)
}

export function consumePostSignInHandoff(storage: StorageLike, chatId: string): Handoff | null {
  const data = read(storage, HANDOFF_KEY)
  if (!data || data.targetChatId !== chatId) return null
  storage.removeItem(HANDOFF_KEY)
  return {
    draft: typeof data.draft === 'string' ? data.draft : '',
    pendingQuestion: sanitizePendingGuestQuestion(data.pendingQuestion),
  }
}

export function parseQuotaFromHeaders(headers: Headers) {
  if (!headers.has('x-guest-remaining')) return null
  return (
    quotaSchema.safeParse({
      limit: Number(headers.get('x-guest-limit')),
      remaining: Number(headers.get('x-guest-remaining')),
      resetAt: Number(headers.get('x-guest-reset-at')),
    }).data ?? null
  )
}

export async function attemptGuestSessionImport(storage: StorageLike, send: typeof fetch = fetch) {
  const stored = readStoredGuestSession(storage)
  if (!stored) return
  const { chatId, draft, pendingQuestion } = stored
  const said = stored.messages.filter(m => !m.metadata?.error && messageText(m).trim())
  const last = said.findLastIndex(m => m.role === 'user')
  const asksAgain =
    pendingQuestion && last >= 0 && messageText(said[last]!).trim() === pendingQuestion
  const messages = asksAgain ? said.slice(0, last) : said
  let imported: { chatId: string; path: string; title: string } | undefined
  if (messages.length) {
    const response = await send('/api/guest/import', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chatId, messages }),
    })
    if (!response.ok) throw new Error('Guest import failed')
    imported = importedSchema.parse(await response.json())
  }
  storage.removeItem(GUEST_STORAGE_KEY)
  return { draft, pendingQuestion, imported }
}
