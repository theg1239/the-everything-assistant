import type { Person, Song } from './room'

/** What the site asks of a room. The live connection goes straight to it through the Worker. */
export interface RoomClient {
  open(songs: Song[]): Promise<boolean>
  /** A single-use ticket for the live connection, or null when the room is gone. */
  admit(person: Person): Promise<string | null>
  peek(): Promise<{ people: Person[]; song?: Song } | null>
}

/** Replaced by `worker/rooms.ts` in the Worker build. Rooms need the Worker. */
export function getRoom(_code: string): RoomClient | null {
  return null
}
