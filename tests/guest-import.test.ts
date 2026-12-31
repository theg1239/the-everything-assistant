import assert from 'node:assert/strict'
import test from 'node:test'
import {
  computeMessagesToAppend,
  toImportedMessages,
  type ImportedMessage,
} from '../lib/guest-import'
import {
  GUEST_STORAGE_KEY,
  attemptGuestSessionImport,
  consumePostSignInHandoff,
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

test('a repeated import only appends new turns', () => {
  const first: ImportedMessage = { role: 'user', content: 'hello' }
  const second: ImportedMessage = { role: 'assistant', content: 'hi' }
  assert.deepEqual(computeMessagesToAppend([first], [first]), [])
  assert.deepEqual(computeMessagesToAppend([first], [first, second]), [second])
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

  await assert.rejects(
    attemptGuestSessionImport(storage, async () => new Response(null, { status: 500 }))
  )
  assert.ok(storage.getItem(GUEST_STORAGE_KEY))
  const result = await attemptGuestSessionImport(storage, async () =>
    Response.json({ chatId: 'g-chat-99' })
  )
  assert.equal(result?.draft, 'what about dinner?')
  assert.equal(result?.targetChatId, 'g-chat-99')
  assert.equal(storage.getItem(GUEST_STORAGE_KEY), null)
})

test('a pending question reaches the imported chat once', () => {
  const storage = createMemoryStorage()
  savePostSignInHandoff(storage, {
    draft: 'draft',
    pendingQuestion: 'show my grades',
    targetChatId: 'c1',
  })
  assert.equal(consumePostSignInHandoff(storage, 'wrong'), null)
  assert.deepEqual(consumePostSignInHandoff(storage, 'c1'), {
    draft: 'draft',
    pendingQuestion: 'show my grades',
  })
  assert.equal(consumePostSignInHandoff(storage, 'c1'), null)
})

test('an old shared preview never replaces a guest chat or imports on sign-in', async () => {
  const storage = createMemoryStorage()
  writeStoredGuestSession(storage, {
    chatId: 'preview',
    messages: [
      {
        id: 'a',
        role: 'assistant',
        metadata: { sharedHistory: true, shareId: 'quiz' },
        parts: [{ type: 'text', text: 'quiz' }],
      },
    ],
    draft: '',
    pendingQuestion: null,
    quota: null,
  })
  assert.equal(readStoredGuestSession(storage), null)
  await attemptGuestSessionImport(storage, async () => assert.fail('imported a public chat'))
})

test('a question left without a reply comes back with a way to retry, and is imported alone', async () => {
  const storage = createMemoryStorage()
  writeStoredGuestSession(storage, {
    chatId: 'c1',
    messages: [{ id: 'q', role: 'user', parts: [{ type: 'text', text: 'explain deadlock' }] }],
    draft: '',
    pendingQuestion: null,
    quota: null,
  })
  const reply = readStoredGuestSession(storage)?.messages.at(-1)
  assert.equal(reply?.role, 'assistant')
  assert.equal(reply?.metadata?.retryable, true)
  await attemptGuestSessionImport(storage, async (_, init) => {
    assert.equal(JSON.parse(String(init?.body)).messages.length, 1)
    return Response.json({ chatId: 'c2' })
  })
})
