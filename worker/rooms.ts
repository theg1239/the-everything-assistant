import { exports as workerExports } from 'cloudflare:workers'
import type { RoomClient } from '../lib/listen/rooms'

export type { RoomClient }

export function getRoom(code: string): RoomClient | null {
  return workerExports.ListeningRoom?.getByName(code) ?? null
}
