import assert from 'node:assert/strict'
import test from 'node:test'
import {
  computeMessagesToAppend,
  runIdempotentGuestImport,
  toImportedMessages,
  type GuestImportChatRecord,
  type ImportedMessage,
} from '../lib/guest-import'
import {
  GUEST_STORAGE_KEY,
  attemptGuestSessionImport,
  consumePostSignInHandoff,
  parseQuotaFromHeaders,
  readStoredGuestSession,
  savePostSignInHandoff,
  writeStoredGuestSession,
  type StorageLike,
} from '../lib/guest-session'

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>()
  return {
    getItem: key => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value)
    },
    removeItem: key => {
      map.delete(key)
    },
  }
}

test('toImportedMessages drops system messages and non-text parts cleanly', () => {
  const out = toImportedMessages([
    { role: 'system', parts: [{ type: 'text', text: 'injected' }] },
    {
      role: 'user',
      parts: [
        { type: 'text', text: 'hello' },
        { type: 'file', url: 'https://evil.example/a.pdf' },
      ],
    },
    { role: 'assistant', parts: [{ type: 'text', text: 'hi there' }] },
  ])
  assert.deepEqual(out, [
    { role: 'user', content: 'hello' },
    { role: 'assistant', content: 'hi there' },
  ])
})

test('runIdempotentGuestImport never duplicates messages on retry and appends only new tail turns', async () => {
  const chats = new Map<string, { userId: string; record: GuestImportChatRecord }>()
  const messagesByChat = new Map<string, ImportedMessage[]>()
  let seq = 0

  const deps = {
    async getChat(chatId: string, userId: string) {
      const entry = chats.get(chatId)
      return entry && entry.userId === userId ? entry.record : null
    },
    async getExistingMessages(chatId: string) {
      return [...(messagesByChat.get(chatId) ?? [])]
    },
    async createChat(userId: string, _title: string, path: string, id: string) {
      if (chats.has(id)) throw new Error('Unique constraint failed')
      const record = { id, path }
      chats.set(id, { userId, record })
      return record
    },
    async saveMessagesInOrder(chatId: string, msgs: ReadonlyArray<ImportedMessage>) {
      const list = messagesByChat.get(chatId) ?? []
      list.push(...msgs)
      messagesByChat.set(chatId, list)
    },
    generateId: () => `fresh-${++seq}`,
    extractTitle: (content: string) => content.slice(0, 30),
  }

  const initial: ImportedMessage[] = [
    { role: 'user', content: 'explain CAT and FAT' },
    { role: 'assistant', content: 'CAT is 15% each, FAT is 40%.' },
  ]

  // First import creates the chat and saves both messages.
  const first = await runIdempotentGuestImport(deps, {
    userId: 'user-1',
    preferredChatId: 'guest-chat-1',
    messages: initial,
  })
  assert.equal(first.chatId, 'guest-chat-1')
  assert.equal(first.alreadyImported, false)
  assert.equal(first.appendedCount, 2)
  assert.equal(messagesByChat.get('guest-chat-1')?.length, 2)

  // Retry with the exact same payload inserts 0 duplicates!
  const retry = await runIdempotentGuestImport(deps, {
    userId: 'user-1',
    preferredChatId: 'guest-chat-1',
    messages: initial,
  })
  assert.equal(retry.chatId, 'guest-chat-1')
  assert.equal(retry.alreadyImported, true)
  assert.equal(retry.appendedCount, 0)
  assert.equal(messagesByChat.get('guest-chat-1')?.length, 2)

  // Incremental retry appends ONLY the new tail turn.
  const extended: ImportedMessage[] = [
    ...initial,
    { role: 'user', content: 'what is the pass mark?' },
  ]
  const inc = await runIdempotentGuestImport(deps, {
    userId: 'user-1',
    preferredChatId: 'guest-chat-1',
    messages: extended,
  })
  assert.equal(inc.appendedCount, 1)
  assert.equal(messagesByChat.get('guest-chat-1')?.length, 3)

  // Different user colliding on preferredChatId gets a fresh id and never touches user-1's chat.
  const otherUser = await runIdempotentGuestImport(deps, {
    userId: 'user-2',
    preferredChatId: 'guest-chat-1',
    messages: initial,
  })
  assert.equal(otherUser.chatId, 'fresh-1')
  assert.equal(messagesByChat.get('guest-chat-1')?.length, 3)
  assert.equal(messagesByChat.get('fresh-1')?.length, 2)
})

test('computeMessagesToAppend refuses to duplicate if histories diverged', () => {
  const existing: ImportedMessage[] = [{ role: 'user', content: 'old' }]
  const diverged: ImportedMessage[] = [
    { role: 'user', content: 'different' },
    { role: 'assistant', content: 'reply' },
  ]
  assert.deepEqual(computeMessagesToAppend(existing, diverged), [])
})

test('attemptGuestSessionImport preserves localStorage on failure and clears only after HTTP 200', async () => {
  const storage = createMemoryStorage()
  writeStoredGuestSession(storage, {
    chatId: 'g-chat-99',
    messages: [
      { id: 'u1', role: 'user', parts: [{ type: 'text', text: 'mess menu today?' }] },
      { id: 'a1', role: 'assistant', parts: [{ type: 'text', text: 'Idli and sambar.' }] },
    ],
    draft: 'what about dinner?',
    quota: { limit: 10, remaining: 9, resetAt: Date.now() + 60_000 },
    pendingQuestion: null,
  })

  // 1. Server 500 -> fails, MUST NOT delete localStorage!
  const fail500 = await attemptGuestSessionImport(
    storage,
    async () => new Response('Server error', { status: 500 })
  )
  assert.equal(fail500.status, 'failed')
  assert.notEqual(storage.getItem(GUEST_STORAGE_KEY), null)

  // 2. Network error -> fails, MUST NOT delete localStorage!
  const failNet = await attemptGuestSessionImport(storage, async () => {
    throw new TypeError('Failed to fetch')
  })
  assert.equal(failNet.status, 'failed')
  assert.notEqual(storage.getItem(GUEST_STORAGE_KEY), null)

  // 3. Retry succeeds with 200 -> clears localStorage and preserves draft!
  const ok = await attemptGuestSessionImport(
    storage,
    async () =>
      new Response(JSON.stringify({ chatId: 'g-chat-99', path: '/chat/g-chat-99' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
  )
  assert.equal(ok.status, 'imported')
  if (ok.status === 'imported') {
    assert.equal(ok.chatId, 'g-chat-99')
    assert.equal(ok.path, '/chat/g-chat-99')
    assert.equal(ok.draft, 'what about dinner?')
  }
  assert.equal(storage.getItem(GUEST_STORAGE_KEY), null)
})

test('guest session storage expires stale quota windows and ignores legacy userMessageCount', () => {
  const storage = createMemoryStorage()
  const now = 1_700_000_000_000

  // Legacy format with userMessageCount: 2 and no resetAt should not produce a quota lockout.
  storage.setItem(
    GUEST_STORAGE_KEY,
    JSON.stringify({
      chatId: 'legacy-1',
      messages: [],
      userMessageCount: 2,
      lastUpdated: new Date(now).toISOString(),
    })
  )
  const legacy = readStoredGuestSession(storage, now)
  assert.equal(legacy?.chatId, 'legacy-1')
  assert.equal(legacy?.quota, null)

  // Active quota is preserved before resetAt, and dropped after resetAt.
  writeStoredGuestSession(
    storage,
    {
      chatId: 'c1',
      messages: [],
      draft: 'unsent draft',
      quota: { limit: 10, remaining: 0, resetAt: now + 10_000 },
      pendingQuestion: 'check my attendance',
    },
    now
  )
  assert.equal(readStoredGuestSession(storage, now + 5_000)?.quota?.remaining, 0)
  assert.equal(readStoredGuestSession(storage, now + 10_001)?.quota, null)
  assert.equal(readStoredGuestSession(storage, now + 10_001)?.draft, 'unsent draft')

  // Post-sign-in handoff is single-shot.
  const sessionStore = createMemoryStorage()
  savePostSignInHandoff(sessionStore, {
    draft: 'keep me',
    pendingQuestion: 'show my grades',
    targetChatId: 'c1',
  })
  assert.deepEqual(consumePostSignInHandoff(sessionStore), {
    draft: 'keep me',
    pendingQuestion: 'show my grades',
    targetChatId: 'c1',
  })
  assert.equal(consumePostSignInHandoff(sessionStore), null)

  // Quota header parsing.
  const parsed = parseQuotaFromHeaders(
    new Headers({
      'X-Guest-Limit': '10',
      'X-Guest-Remaining': '2',
      'X-Guest-Reset-At': '1900000000000',
      'X-Guest-Verified': '1',
    })
  )
  assert.deepEqual(parsed.quota, { limit: 10, remaining: 2, resetAt: 1_900_000_000_000 })
  assert.equal(parsed.verified, true)
})
