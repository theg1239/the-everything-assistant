import assert from 'node:assert/strict'
import test from 'node:test'
import {
  applyCommand,
  CODE,
  commandSchema,
  newCode,
  openRoom,
  positionAt,
  type Command,
  type Room,
} from '@/lib/listen/room'

const song = (n: number) => ({ id: `song-${n}`.padEnd(11, '0'), title: `song ${n}` })
const room = (count = 3) => openRoom(Array.from({ length: count }, (_, i) => song(i)), 1000)
const titles = (r: Room) => [r.current?.title, ...r.queue.map(s => s.title)]
const run = (r: Room, now: number, ...commands: Command[]) =>
  commands.reduce((state, command) => applyCommand(state, command, 'neha', now), r)

test('codes are easy to read and always valid', () => {
  for (let i = 0; i < 200; i++) assert.match(newCode(), CODE)
})

test('everyone reads the same position, through a pause and a jump', () => {
  let r = room()
  assert.equal(positionAt(r, 11_000), 10)
  r = run(r, 11_000, { do: 'pause' })
  assert.equal(positionAt(r, 60_000), 10)
  r = run(r, 60_000, { do: 'play' })
  assert.equal(positionAt(r, 65_000), 15)
  r = run(r, 65_000, { do: 'seek', to: 90 })
  assert.equal(positionAt(r, 66_000), 91)
})

test('many browsers finishing a song skip it once', () => {
  const r = room()
  const ended: Command = { do: 'next', from: r.current!.key }
  assert.deepEqual(titles(run(r, 5000, ended, ended, ended)), ['song 1', 'song 2', 'song 0'])
})

test('requests play in order, before the songs the room started with', () => {
  const r = run(room(), 2000, { do: 'add', song: song(8) }, { do: 'add', song: song(9) })
  assert.deepEqual(titles(r), ['song 0', 'song 8', 'song 9', 'song 1', 'song 2'])
  // Asking for a song that is already waiting moves it up. Asking twice does nothing.
  const again = run(r, 2000, { do: 'add', song: song(2) }, { do: 'add', song: song(2) })
  assert.deepEqual(titles(again), ['song 0', 'song 8', 'song 9', 'song 2', 'song 1'])
  // A played request goes round as an ordinary song.
  const played = run(r, 3000, { do: 'pick', key: r.queue[0]!.key }, { do: 'pick', key: r.queue[1]!.key })
  assert.equal(played.queue.at(-1)?.title, 'song 8')
  assert.equal(played.queue.at(-1)?.by, undefined)
})

test('an empty room starts with the first request, and a lone song repeats', () => {
  const empty = room(0)
  assert.equal(empty.playing, false)
  const r = run(empty, 4000, { do: 'add', song: song(1) })
  assert.equal(r.playing, true)
  const again = run(r, 9000, { do: 'next', from: r.current!.key })
  assert.equal(again.current?.title, 'song 1')
  assert.equal(positionAt(again, 9000), 0)
  assert.equal(again.queue.length, 0)
})

test('a full queue takes no more songs, and odd messages are refused', () => {
  const full = openRoom(Array.from({ length: 101 }, (_, i) => song(i)), 0)
  assert.equal(run(full, 1, { do: 'add', song: song(500) }).queue.length, 100)
  for (const bad of [
    { do: 'add', song: { id: 'https://x', title: 'x' } },
    { do: 'add', song: { id: 'abcdefghijk', title: '  ' } },
    { do: 'seek', to: -1 },
    { do: 'explode' },
  ])
    assert.equal(commandSchema.safeParse(bad).success, false)
})
