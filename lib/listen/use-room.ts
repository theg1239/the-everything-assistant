import { create } from 'zustand'
import { joinRoom, startRoom } from '@/app/actions/listen'
import {
  applyCommand,
  type Command,
  type Person,
  type Room,
  type RoomMessage,
  type Song,
} from './room'

type State = {
  code?: string
  /** `lost` while the connection is being made again. The last known room stays on screen. */
  status: 'out' | 'joining' | 'in' | 'lost'
  room?: Room
  people: Person[]
  /** Server clock minus this browser's clock, in ms. */
  offset: number
}

const KEY = 'listening-room'
const out: State = { status: 'out', code: undefined, room: undefined, people: [], offset: 0 }
export const useRoom = create<State>()(() => out)

export const serverNow = () => Date.now() + useRoom.getState().offset

let socket: WebSocket | undefined
let retry: ReturnType<typeof setTimeout> | undefined
let failures = 0
/** The quickest clock answer so far. The quicker the answer, the better the estimate. */
let quickest = Infinity

function remember(code?: string) {
  try {
    if (code) sessionStorage.setItem(KEY, code)
    else sessionStorage.removeItem(KEY)
  } catch {
    /* Storage may be disabled. */
  }
}

/** The room this tab was in before it reloaded. */
export function rememberedRoom() {
  try {
    return sessionStorage.getItem(KEY)
  } catch {
    return null
  }
}

function hear(data: unknown) {
  if (typeof data !== 'string' || data === 'pong') return
  const message = JSON.parse(data) as RoomMessage
  if (message.type === 'clock') {
    const took = Date.now() - message.sent
    if (took >= quickest) return
    quickest = took
    useRoom.setState({ offset: message.now + took / 2 - Date.now() })
    return
  }
  useRoom.setState(state => ({
    status: 'in',
    room: message.room,
    people: message.people,
    offset: quickest === Infinity ? message.now - Date.now() : state.offset,
  }))
}

function open(code: string, ticket: string) {
  const live = new WebSocket(
    `${location.origin.replace(/^http/, 'ws')}/listen/socket/${code}?ticket=${ticket}`
  )
  socket?.close()
  socket = live
  quickest = Infinity
  let beat: ReturnType<typeof setInterval>
  live.onopen = () => {
    failures = 0
    for (const wait of [0, 400, 1200])
      setTimeout(() => live.readyState === live.OPEN && live.send(`{"clock":${Date.now()}}`), wait)
    beat = setInterval(() => live.send('ping'), 45_000)
  }
  live.onmessage = event => hear(event.data)
  live.onclose = () => {
    clearInterval(beat)
    // Leaving, or a newer connection, already replaced this one.
    if (socket !== live) return
    socket = undefined
    useRoom.setState({ status: 'lost' })
    retry = setTimeout(() => void enter(code), Math.min(30_000, 1000 * 2 ** failures++))
  }
}

export type Entry = 'in' | 'ended' | 'full' | 'failed'

/** Joins, or joins again after a dropped connection. */
export async function enter(code: string): Promise<Entry> {
  clearTimeout(retry)
  const again = useRoom.getState().code === code && useRoom.getState().room
  if (!again) useRoom.setState({ ...out, code, status: 'joining' })
  const result = await joinRoom(code).catch(() => null)
  if (useRoom.getState().code !== code) return 'failed'
  if (result?.ok) {
    remember(code)
    open(code, result.data.ticket)
    return 'in'
  }
  if (result?.code === 'not_found' || result?.code === 'conflict') {
    leave()
    return result.code === 'conflict' ? 'full' : 'ended'
  }
  if (again) retry = setTimeout(() => void enter(code), Math.min(30_000, 1000 * 2 ** failures++))
  else leave()
  return 'failed'
}

export async function startListening(songs: Song[]) {
  useRoom.setState({ ...out, status: 'joining' })
  const result = await startRoom(songs).catch(() => null)
  if (!result?.ok) {
    leave()
    return false
  }
  const { code, ticket } = result.data
  remember(code)
  useRoom.setState({ code })
  open(code, ticket)
  return true
}

export function leave() {
  clearTimeout(retry)
  const live = socket
  socket = undefined
  live?.close()
  failures = 0
  remember()
  useRoom.setState(out)
}

/** Shows the change at once. The room answers with what really happened. */
export function tell(command: Command, name = '') {
  const { room } = useRoom.getState()
  if (!room || socket?.readyState !== WebSocket.OPEN) return
  useRoom.setState({ room: applyCommand(room, command, name, serverNow()) })
  socket.send(JSON.stringify(command))
}
