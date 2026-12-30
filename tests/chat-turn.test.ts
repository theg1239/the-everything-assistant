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
      findFirst: async ({ where }: { where: { id: string } }) => rows.find(m => m.id === where.id),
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
  const context = prepareFinalMessages(turn.history)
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
