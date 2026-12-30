'use server'

import * as z from 'zod'
import { runAction, type Result } from '@/lib/action'
import * as db from '@/lib/db'

const ownedChat = { role: 'user', schema: z.string().min(1).max(128), limit: null } as const
const allChats = { role: 'user', schema: z.undefined(), limit: null } as const

export async function deleteChat(id: string): Promise<Result<null>> {
  return runAction(ownedChat, id, async (actor, chatId) =>
    (await db.deleteChat(chatId, actor.id))
      ? { ok: true, data: null }
      : { ok: false, code: 'not_found' }
  )
}

export async function removeFromHistory(id: string): Promise<Result<null>> {
  return runAction(ownedChat, id, async (actor, chatId) =>
    (await db.removeFromHistory(chatId, actor.id))
      ? { ok: true, data: null }
      : { ok: false, code: 'not_found' }
  )
}

export async function finishDelete(id: string): Promise<Result<null>> {
  return runAction(ownedChat, id, async (actor, chatId) => {
    await db.finishDelete(chatId, actor.id)
    return { ok: true, data: null }
  })
}

export async function stopSharing(id: string): Promise<Result<null>> {
  return runAction(ownedChat, id, async (actor, chatId) => {
    await db.stopSharing(chatId, actor.id)
    return { ok: true, data: null }
  })
}

export async function restoreChat(id: string): Promise<Result<null>> {
  return runAction(ownedChat, id, async (actor, chatId) =>
    (await db.restoreChat(chatId, actor.id))
      ? { ok: true, data: null }
      : { ok: false, code: 'not_found' }
  )
}

export async function shareChat(id: string) {
  return runAction(ownedChat, id, async (actor, chatId) => {
    const share = await db.createChatShare(chatId, actor.id)
    if (!share) return { ok: false, code: 'not_found' }
    return { ok: true, data: { shareId: share.id } }
  })
}

export async function archiveAllChats() {
  return runAction(allChats, undefined, async actor => ({
    ok: true,
    data: await db.archiveAllChats(actor.id),
  }))
}

export async function deleteActiveChats() {
  return runAction(allChats, undefined, async actor => ({
    ok: true,
    data: await db.deleteAllChats(actor.id, false),
  }))
}

export async function deleteArchivedChats() {
  return runAction(allChats, undefined, async actor => ({
    ok: true,
    data: await db.deleteAllChats(actor.id, true),
  }))
}
