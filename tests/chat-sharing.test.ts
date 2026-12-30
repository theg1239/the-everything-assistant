import assert from 'node:assert/strict'
import test from 'node:test'
import {
  finishDelete,
  getChat,
  getChats,
  getChatShareWithMessages,
  removeFromHistory,
  restoreChat,
  stopSharing,
} from '../lib/db'
import { prisma } from '../lib/prisma'

type Filter = Record<string, unknown>
function matches(row: Filter, where: Filter): boolean {
  return Object.entries(where).every(([key, value]) => {
    if (typeof value === 'object' && value && 'not' in value) return row[key] !== value.not
    return row[key] === value
  })
}

function history(t: test.TestContext) {
  const chats = [
    { id: 'notes', userId: 'owner', archived: false, path: '/chat/notes', messages: [] },
  ]
  const shares = ['first', 'second'].map(id => ({
    id,
    chatId: 'notes',
    userId: 'owner',
    revoked: false,
  }))
  const update =
    (rows: Filter[]) =>
    async ({ where, data }: { where: Filter; data: Filter }) => {
      const selected = rows.filter(row => matches(row, where))
      for (const row of selected) Object.assign(row, data)
      return { count: selected.length }
    }
  const db = {
    chat: {
      findFirst: async ({ where }: { where: Filter }) =>
        chats.find(row => matches(row, where)) ?? null,
      findMany: async ({ where }: { where: Filter }) => chats.filter(row => matches(row, where)),
      updateMany: update(chats),
      deleteMany: async ({ where }: { where: Filter }) => {
        if (chats[0] && matches(chats[0], where)) chats.pop()
      },
    },
    chatShare: {
      updateMany: update(shares),
      findFirst: async ({ where: { chat, ...where } }: { where: Filter & { chat?: Filter } }) => {
        const share = shares.find(row => matches(row, where))
        return share && chats[0] && matches(chats[0], chat ?? {})
          ? { ...share, chat: chats[0] }
          : null
      },
    },
  }
  const { chat, chatShare, $transaction } = prisma
  Object.assign(prisma, db, { $transaction: (run: (tx: typeof db) => unknown) => run(db) })
  t.after(() => {
    Object.assign(prisma, { chat, chatShare, $transaction })
  })
}

test('delete closes every link immediately and undo restores only private history', async t => {
  history(t)
  assert.ok(await getChatShareWithMessages('first'))
  assert.equal(await removeFromHistory('notes', 'other'), false)
  assert.equal(await removeFromHistory('notes', 'owner'), true)
  assert.equal(await getChat('notes', 'owner'), null)
  assert.deepEqual(await getChats('owner', 15, 0, true), [])
  assert.equal(await getChatShareWithMessages('first'), null)
  assert.equal(await getChatShareWithMessages('second'), null)
  assert.equal(await restoreChat('notes', 'owner'), true)
  await finishDelete('notes', 'owner')
  assert.equal((await getChat('notes', 'owner'))?.path, '/chat/notes')
  assert.equal(await getChatShareWithMessages('first'), null)
})

test('only the owner can stop sharing a chat and keep the original', async t => {
  history(t)
  await stopSharing('notes', 'other')
  assert.ok(await getChatShareWithMessages('first'))
  await stopSharing('notes', 'owner')
  assert.equal(await getChatShareWithMessages('first'), null)
  assert.equal(await getChatShareWithMessages('second'), null)
  assert.ok(await getChat('notes', 'owner'))
})
