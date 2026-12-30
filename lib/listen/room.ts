import * as z from 'zod'

/** A listening room: one shared queue and one shared clock. Used by the room and by every browser. */

export const CODE = /^[2-9A-HJKMNP-Z]{6}$/
const LETTERS = '23456789ABCDEFGHJKMNPQRSTUVWXYZ'
export const ROOM_SIZE = 30
const QUEUE_SIZE = 100

export function newCode() {
  return Array.from(
    crypto.getRandomValues(new Uint8Array(6)),
    n => LETTERS[n % LETTERS.length]
  ).join('')
}

const text = z
  .string()
  .trim()
  .transform(value => value.slice(0, 140))

export const songSchema = z.object({
  id: z.string().regex(/^[\w-]{11}$/),
  title: text.pipe(z.string().min(1)),
  artist: text.optional(),
})
export type Song = z.infer<typeof songSchema>
export const songsSchema = z.array(songSchema).max(QUEUE_SIZE)

/** `by` is set while a song is a request. The songs a room starts with play after the requests. */
export type Queued = Song & { key: number; by?: string }

export type Room = {
  playing: boolean
  /** Seconds into the song at the moment `at` (server clock, ms). */
  position: number
  at: number
  current?: Queued
  queue: Queued[]
  nextKey: number
}

export type Person = { id: string; name: string; image?: string }
/** What an invite shows. `songs` starts with the one playing. */
export type Glimpse = { people: Person[]; playing: boolean; songs: Song[] }

const key = z.number().int()
export const commandSchema = z.discriminatedUnion('do', [
  z.object({ do: z.literal('play') }),
  z.object({ do: z.literal('pause') }),
  z.object({ do: z.literal('seek'), to: z.number().min(0).max(86400) }),
  /** `from` is the song being left, so thirty browsers reaching the end together skip once. */
  z.object({ do: z.literal('next'), from: key }),
  z.object({ do: z.literal('pick'), key }),
  z.object({ do: z.literal('add'), song: songSchema }),
  z.object({ do: z.literal('remove'), key }),
])
export type Command = z.infer<typeof commandSchema>

export type RoomMessage =
  | { type: 'room'; now: number; room: Room; people: Person[] }
  | { type: 'clock'; sent: number; now: number }

export function openRoom(songs: Song[], now: number): Room {
  const queue = songs.map((song, i) => ({ ...song, key: i + 1 }))
  return {
    playing: queue.length > 0,
    position: 0,
    at: now,
    current: queue[0],
    queue: queue.slice(1),
    nextKey: queue.length + 1,
  }
}

export const positionAt = (room: Room, now: number) =>
  room.playing ? room.position + Math.max(0, now - room.at) / 1000 : room.position

/** Moves to `next`. The song being left goes round to the back, so a room never runs dry. */
function moveTo(room: Room, next: Queued | undefined, now: number): Room {
  const { by: _, ...left } = room.current ?? { by: undefined }
  const rest = room.queue.filter(song => song !== next)
  if (room.current) rest.push(left as Queued)
  if (!next) return { ...room, position: 0, at: now }
  return { ...room, current: next, queue: rest, position: 0, at: now, playing: true }
}

/** The room after a command, or the same room when it changes nothing. */
export function applyCommand(room: Room, command: Command, by: string, now: number): Room {
  switch (command.do) {
    case 'play':
      return room.playing || !room.current ? room : { ...room, playing: true, at: now }
    case 'pause':
      return room.playing
        ? { ...room, playing: false, position: positionAt(room, now), at: now }
        : room
    case 'seek':
      return room.current ? { ...room, position: command.to, at: now } : room
    case 'next':
      return room.current?.key === command.from ? moveTo(room, room.queue[0], now) : room
    case 'pick': {
      const song = room.queue.find(item => item.key === command.key)
      return song ? moveTo(room, song, now) : room
    }
    case 'remove':
      return { ...room, queue: room.queue.filter(song => song.key !== command.key) }
    case 'add': {
      if (room.current?.id === command.song.id) return room
      const known = room.queue.find(song => song.id === command.song.id)
      if (known?.by) return room
      if (!known && room.queue.length >= QUEUE_SIZE) return room
      const song = { ...command.song, key: known?.key ?? room.nextKey, by }
      const rest = room.queue.filter(item => item !== known)
      const next = { ...room, nextKey: room.nextKey + (known ? 0 : 1) }
      if (!room.current) return { ...next, current: song, playing: true, position: 0, at: now }
      const requests = rest.findLastIndex(item => item.by) + 1
      return { ...next, queue: rest.toSpliced(requests, 0, song) }
    }
  }
}
