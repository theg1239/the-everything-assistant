import assert from 'node:assert/strict'
import test from 'node:test'
import { beginTurn, TurnConflict } from '../app/api/chat/lib/turn'
import { prepareFinalMessages } from '../app/api/chat/lib/message-prep'
import { prisma } from '../lib/prisma'

const saved = ['remember PLUM', 'ok', 'correction: ZEBRA', 'noted'].map((content, i) => ({
  id: String(i),
  chatId: 'chat',
  created_at: new Date(i),
  role: i % 2 ? 'assistant' : 'user',
  content,
  tool_invocations: null,
  attachments: null,
}))
const question = { id: '4', role: 'user' as const, content: 'what word?' }

function transcript(t: test.TestContext) {
  const rows = [...saved]
  const chat = { userId: 'owner', title: 'study', path: '/chat/chat' }
  const tx = {
    chat: { findUnique: async () => chat },
    message: {
      findMany: async ({ take }: { take: number }) => rows.slice(-take).reverse(),
      findFirst: async ({ where }: { where: { id?: string } }) =>
        where.id ? rows.find(m => m.id === where.id) : rows.at(-1),
      delete: async ({ where }: { where: { id: string } }) => {
        const index = rows.findIndex(m => m.id === where.id)
        if (index >= 0) rows.splice(index, 1)
      },
      deleteMany: async () => rows.splice(1),
      create: async ({ data }: { data: (typeof saved)[number] }) => rows.push(data),
    },
  }
  const original = prisma.$transaction
  Object.assign(prisma, { $transaction: async (run: (db: typeof tx) => unknown) => run(tx) })
  t.after(() => {
    prisma.$transaction = original
  })
  return rows
}

test('a follow-up uses the saved correction even when the tab only saw PLUM', async t => {
  transcript(t)
  const turn = await beginTurn('owner', 'chat', question)
  const context = await prepareFinalMessages(turn.history)
  assert.deepEqual(context.at(-3)?.content, [{ type: 'text', text: 'correction: ZEBRA' }])
  assert.deepEqual(context.at(-1)?.content, [{ type: 'text', text: 'what word?' }])
})

test('regenerating from a stale tab cannot remove a later correction', async t => {
  const rows = transcript(t)
  await assert.rejects(
    beginTurn('owner', 'chat', { ...question, id: '0', content: 'remember PLUM' }, '1'),
    TurnConflict
  )
  assert.deepEqual(rows, saved)
})

test('regenerating the last answer keeps every question exactly once', async t => {
  const rows = transcript(t)
  const turn = await beginTurn(
    'owner',
    'chat',
    { ...question, id: '2', content: 'correction: ZEBRA' },
    '3'
  )
  assert.deepEqual(rows.slice(0, -1), saved.slice(0, -1))
  assert.equal(rows.at(-1)?.id, turn.id)
  assert.deepEqual(
    turn.history.map(m => m.content),
    saved.slice(0, -1).map(m => m.content)
  )
})

test('the owner sees a saved downvote when reopening a page of answers', async t => {
  const { getMessagesPage } = await import('../lib/db')
  const { toStoredMessage, chatHistoryPageResponseSchema } = await import('../lib/chat-history')
  const { message } = prisma
  Object.assign(prisma, {
    message: {
      findMany: async () => [{ ...saved[3], votes: [{ is_upvoted: false }] }],
    },
  })
  t.after(() => {
    Object.assign(prisma, { message })
  })
  const page = await getMessagesPage('chat', { limit: 2 })
  const response = Response.json({
    ...page,
    title: 'a chat',
    messages: page.messages.map(toStoredMessage),
  })
  const chat = chatHistoryPageResponseSchema.parse(await response.json())
  assert.equal(chat.messages[0]?.metadata?.vote, false)
})

test('an answer they stopped is still known, and one that failed or never began is not', async () => {
  const reply = (id: string, status: string, content: string) => ({
    id,
    role: 'assistant' as const,
    content,
    toolInvocations: [
      { toolCallId: id, toolName: 'chatTurn', state: 'result' as const, result: { status } },
    ],
  })
  const context = await prepareFinalMessages([
    { ...question, id: 'q1' },
    reply('1', 'stopped', 'module one is about'),
    { ...question, id: 'q2' },
    reply('2', 'stopped', 'stopped.'),
    { ...question, id: 'q3' },
    reply('3', 'failed', 'half'),
    { ...question, id: 'q4' },
  ])
  assert.deepEqual(
    context.filter(({ role }) => role === 'assistant').map(({ content }) => content),
    [[{ type: 'text', text: 'module one is about' }]]
  )
})
