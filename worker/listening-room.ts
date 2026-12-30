import { DurableObject, type RoomSocket } from 'cloudflare:workers'
import {
  applyCommand,
  commandSchema,
  openRoom,
  positionAt,
  ROOM_SIZE,
  type Person,
  type Room,
  type RoomMessage,
  type Song,
} from '../lib/listen/room'
import type { RoomClient } from '../lib/listen/rooms'

const HOUR = 60 * 60 * 1000
type Seat = { person: Person; since: number; sent: number }

/** One room. It sleeps between messages, so a quiet room costs nothing. */
export class ListeningRoom extends DurableObject implements RoomClient {
  constructor(ctx: DurableObject['ctx'], env: unknown) {
    super(ctx, env)
    // Keeps idle connections open without waking the room.
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'))
  }

  #read = () => this.ctx.storage.kv.get<Room>('room')

  #people(leaving?: RoomSocket) {
    const people = new Map<string, Person>()
    for (const socket of this.ctx.getWebSockets()) {
      if (socket === leaving || socket.readyState !== WebSocket.OPEN) continue
      const seat = socket.deserializeAttachment<Seat>()
      if (seat) people.set(seat.person.id, seat.person)
    }
    return [...people.values()]
  }

  #tell(room: Room, leaving?: RoomSocket) {
    const people = this.#people(leaving)
    const message = JSON.stringify({
      type: 'room',
      now: Date.now(),
      room,
      people,
    } satisfies RoomMessage)
    for (const socket of this.ctx.getWebSockets())
      if (socket !== leaving && socket.readyState === WebSocket.OPEN) socket.send(message)
    return people.length
  }

  async open(songs: Song[]) {
    if (this.#read()) return false
    this.ctx.storage.kv.put('room', openRoom(songs, Date.now()))
    await this.ctx.storage.setAlarm(Date.now() + HOUR)
    return true
  }

  async admit(person: Person) {
    if (!this.#read()) return null
    const ticket = crypto.randomUUID()
    this.ctx.storage.kv.put('ticket:' + ticket, { person, until: Date.now() + 60_000 })
    return ticket
  }

  async peek() {
    const room = this.#read()
    if (!room) return null
    const songs = [...(room.current ? [room.current] : []), ...room.queue].slice(0, 3)
    return { people: this.#people(), playing: room.playing, songs }
  }

  async fetch(request: Request) {
    const id = 'ticket:' + new URL(request.url).searchParams.get('ticket')
    const { kv } = this.ctx.storage
    const ticket = kv.get<{ person: Person; until: number }>(id)
    kv.delete(id)
    const room = this.#read()
    if (!room) return new Response('this room has ended', { status: 410 })
    if (!ticket || ticket.until < Date.now()) return new Response('no ticket', { status: 403 })
    const people = this.#people()
    if (people.length >= ROOM_SIZE && !people.some(person => person.id === ticket.person.id))
      return new Response('this room is full', { status: 429 })

    const { 0: client, 1: server } = new WebSocketPair()
    this.ctx.acceptWebSocket(server)
    server.serializeAttachment({ person: ticket.person, since: 0, sent: 0 } satisfies Seat)
    // An empty room was paused where the last person left it.
    const next = people.length ? room : { ...room, playing: !!room.current, at: Date.now() }
    if (next !== room) kv.put('room', next)
    this.#tell(next)
    return new Response(null, { status: 101, webSocket: client })
  }

  webSocketMessage(socket: RoomSocket, data: string | ArrayBuffer) {
    const now = Date.now()
    const seat = socket.deserializeAttachment<Seat>()
    const fresh = !seat || now - seat.since > 10_000
    const sent = fresh ? 1 : seat.sent + 1
    if (!seat || sent > 40 || typeof data !== 'string' || data.length > 2000)
      return socket.close(1008, 'too much')
    socket.serializeAttachment({ person: seat.person, since: fresh ? now : seat.since, sent })

    let message: unknown
    try {
      message = JSON.parse(data)
    } catch {
      return
    }
    if (message && typeof message === 'object' && 'clock' in message) {
      if (typeof message.clock === 'number')
        socket.send(
          JSON.stringify({ type: 'clock', sent: message.clock, now } satisfies RoomMessage)
        )
      return
    }
    const command = commandSchema.safeParse(message)
    const room = this.#read()
    if (!command.success || !room) return
    const next = applyCommand(room, command.data, seat.person.name, now)
    if (next !== room) this.ctx.storage.kv.put('room', next)
    // An unchanged room still answers, so a browser that guessed ahead settles back.
    this.#tell(next)
  }

  async webSocketClose(socket: RoomSocket) {
    await this.#left(socket)
  }

  async webSocketError(socket: RoomSocket) {
    await this.#left(socket)
  }

  async #left(socket: RoomSocket) {
    const room = this.#read()
    if (!room || this.#tell(room, socket)) return
    const now = Date.now()
    this.ctx.storage.kv.put('room', {
      ...room,
      playing: false,
      position: positionAt(room, now),
      at: now,
    })
    await this.ctx.storage.setAlarm(now + HOUR)
  }

  async alarm() {
    if (this.#people().length) return
    await this.ctx.storage.deleteAll()
  }
}
