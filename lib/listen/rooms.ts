import type { Glimpse, Person, Song } from './room'

export interface RoomClient {
  open(songs: Song[]): Promise<boolean>
  admit(person: Person): Promise<string | null>
  peek(): Promise<Glimpse | null>
}

export function getRoom(_code: string): RoomClient | null {
  return null
}
