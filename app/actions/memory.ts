'use server'

import * as z from 'zod'
import { runAction, type Result } from '@/lib/action'
import {
  memorySchema,
  memoryService,
  memorySettingsSchema,
  type Memory,
} from '@/lib/memory/memory-service'

const id = z.string().min(1).max(128)
const edit = z.object({ id, patch: memorySchema.partial() })

function serialize(memory: Memory) {
  return {
    ...memory,
    createdAt: memory.createdAt.toISOString(),
    updatedAt: memory.updatedAt.toISOString(),
    lastUsedAt: memory.lastUsedAt.toISOString(),
  }
}

export async function createMemory(input: z.input<typeof memorySchema>) {
  return runAction(
    { role: 'user', schema: memorySchema, limit: null },
    input,
    async (actor, data) => ({
      ok: true,
      data: serialize(await memoryService.createMemory(actor.id, data)),
    })
  )
}

export async function editMemory(input: z.input<typeof edit>) {
  return runAction(
    { role: 'user', schema: edit, limit: null },
    input,
    async (actor, { id, patch }) => {
      const memory = await memoryService.updateOwnedMemory(actor.id, id, patch)
      return memory ? { ok: true, data: serialize(memory) } : { ok: false, code: 'not_found' }
    }
  )
}

export async function deleteMemory(input: string): Promise<Result<null>> {
  return runAction({ role: 'user', schema: id, limit: null }, input, async (actor, memoryId) =>
    (await memoryService.deleteOwnedMemories(actor.id, [memoryId])) > 0
      ? { ok: true, data: null }
      : { ok: false, code: 'not_found' }
  )
}

export async function saveMemorySettings(input: z.input<typeof memorySettingsSchema>) {
  return runAction(
    { role: 'user', schema: memorySettingsSchema, limit: null },
    input,
    async (actor, settings) => ({
      ok: true,
      data: await memoryService.updateMemorySettings(actor.id, settings),
    })
  )
}
