'use server'

import * as z from 'zod'
import { runAction, type Result } from '@/lib/action'
import { getAccessStore } from '@/lib/access-store'
import { auth } from '@/lib/auth'
import { CODE, newCode, ROOM_SIZE, songsSchema, type Person, type Song } from '@/lib/listen/room'
import { getRoom } from '@/lib/listen/rooms'
import { featureOn } from '@/lib/settings'
import { plainName } from '@/lib/utils'

const spec = {
  role: 'user' as const,
  limit: async (userId: string) => {
    const store = getAccessStore()
    if (!store) return { ok: false, code: 'unavailable' } as const
    const count = await store
      .getByName('listen:' + userId)
      .consumeWindow({ max: 60, windowSeconds: 600 })
    return count ? null : ({ ok: false, code: 'limited' } as const)
  },
}

async function listener(id: string): Promise<Person> {
  const user = (await auth())?.user
  return { id, name: plainName(user?.name) || 'someone', image: user?.image ?? undefined }
}

/** Opens a room and lets its first person in. */
export async function startRoom(songs: Song[]): Promise<Result<{ code: string; ticket: string }>> {
  if (!(await featureOn('rooms'))) return { ok: false, code: 'unavailable' }
  return runAction({ ...spec, schema: songsSchema }, songs, async ({ id }, queue) => {
    for (let tries = 0; tries < 3; tries++) {
      const code = newCode()
      const room = getRoom(code)
      if (!room) break
      if (!(await room.open(queue))) continue
      const ticket = await room.admit(await listener(id))
      if (ticket) return { ok: true, data: { code, ticket } }
    }
    return { ok: false, code: 'unavailable' }
  })
}

/** `not_found` when the room has ended, `conflict` when it is full. */
export async function joinRoom(code: string): Promise<Result<{ ticket: string }>> {
  return runAction({ ...spec, schema: z.string().regex(CODE) }, code, async ({ id }, name) => {
    const room = getRoom(name)
    if (!room) return { ok: false, code: 'unavailable' }
    const people = (await room.peek())?.people
    if (people && people.length >= ROOM_SIZE && !people.some(person => person.id === id))
      return { ok: false, code: 'conflict' }
    const ticket = await room.admit(await listener(id))
    return ticket ? { ok: true, data: { ticket } } : { ok: false, code: 'not_found' }
  })
}
