'use server'

import { runAction } from '@/lib/action'
import { publishBroadcast, editBroadcast, removeBroadcast } from '@/lib/broadcast'
import {
  broadcastDeleteSchema,
  broadcastPayloadSchema,
  broadcastUpdateSchema,
  type BroadcastPayload,
  type BroadcastUpdatePayload,
  type BroadcastDeletePayload,
} from '@/types/api/broadcast'

export async function sendBroadcast(input: BroadcastPayload) {
  return runAction(
    { role: 'admin', schema: broadcastPayloadSchema, limit: null },
    input,
    async (_, { slides }) => ({ ok: true, data: await publishBroadcast(slides) })
  )
}

export async function updateBroadcast(input: BroadcastUpdatePayload) {
  return runAction(
    { role: 'admin', schema: broadcastUpdateSchema, limit: null },
    input,
    async (_, { id, slides }) => {
      const data = await editBroadcast(id, slides)
      return data ? { ok: true, data } : { ok: false, code: 'not_found' }
    }
  )
}

export async function deleteBroadcast(input: BroadcastDeletePayload) {
  return runAction(
    { role: 'admin', schema: broadcastDeleteSchema, limit: null },
    input,
    async (_, { id }) =>
      (await removeBroadcast(id)) ? { ok: true, data: null } : { ok: false, code: 'not_found' }
  )
}
