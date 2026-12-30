import assert from 'node:assert/strict'
import test from 'node:test'
import { parseChatRequestPayload } from '@/app/api/chat/lib/request'
import { parseLyrics, searchTerms } from '@/lib/listen/lyrics'
import { musicPlayerState } from '@/lib/listen/now-playing'
import { searchSongs } from '@/lib/listen/search-songs'
import { videoId } from '@/lib/listen/song'
import { useRoom } from '@/lib/listen/use-room'
import { createMusicPlayerTool, type MusicPlayerToolState } from '@/lib/music-player-tool'
import {
  restorePlayerState,
  savedPlayerState,
  songList,
  toSong,
  useMiniPlayerStore,
  usePlayhead,
} from '@/lib/stores/useMiniPlayerStore'

const id = (n: number) => `song-${n}`.padEnd(11, '0')
const track = (n: number) => ({ id: id(n), url: 'https://youtu.be/' + id(n), title: `song ${n}` })
const player = useMiniPlayerStore
const on = () => player.getState().currentId
const fresh = (changes = {}) => {
  usePlayhead.setState({ time: 0, length: 0 })
  useRoom.setState({ status: 'out', code: undefined, room: undefined, people: [], offset: 0 })
  player.setState({
    tracks: [1, 2, 3].map(track),
    playlists: [],
    activePlaylistId: null,
    currentId: id(1),
    played: [],
    upNext: [],
    position: 0,
    playCount: 0,
    isShuffled: false,
    loop: 'all',
    isPlaying: true,
    active: true,
    ...changes,
  })
}

test('every kind of YouTube link gives its video, and nothing else does', () => {
  for (const link of [
    'https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=10',
    'https://youtu.be/dQw4w9WgXcQ?si=abc',
    'music.youtube.com/watch?v=dQw4w9WgXcQ',
    'https://m.youtube.com/shorts/dQw4w9WgXcQ',
    'dQw4w9WgXcQ',
  ])
    assert.equal(videoId(link), 'dQw4w9WgXcQ', link)
  for (const link of ['https://evil.example/watch?v=dQw4w9WgXcQ', 'youtube.com', 'good news', ''])
    assert.equal(videoId(link), null, link)
})

test('previous goes back through what was really played', () => {
  fresh({ isShuffled: true })
  const heard = [on()]
  for (let i = 0; i < 4; i++) {
    player.getState().nextTrack()
    assert.notEqual(on(), heard.at(-1))
    heard.push(on())
  }
  while (heard.length > 1) {
    heard.pop()
    player.getState().previousTrack()
    assert.equal(on(), heard.at(-1))
  }
})

test('a list that does not repeat stops after its last song', () => {
  fresh({ currentId: id(3), loop: 'none' })
  player.getState().finishTrack()
  assert.deepEqual([on(), player.getState().isPlaying], [id(3), false])
  fresh({ currentId: id(3) })
  player.getState().finishTrack()
  assert.equal(on(), id(1))
})

test('a queued song plays before the list goes on, and any song can join it', () => {
  fresh({ loop: 'current', active: true })
  const found = { id: id(9), title: 'song 9' }
  player.getState().queueSong(found)
  player.getState().queueSong(toSong(track(3))!)
  assert.equal(on(), id(1))
  const heard = [1, 2, 3].map(() => (player.getState().finishTrack(), on()))
  assert.deepEqual(heard, [id(9), id(3), id(3)])
  player.getState().playSong(found)
  assert.equal(player.getState().tracks.filter(item => item.id === id(9)).length, 1)
  player.setState({ active: false })
  player.getState().queueSong({ id: id(8), title: 'song 8' })
  assert.equal(on(), id(8))
})

test('the assistant plays only videos YouTube lets it play', async t => {
  t.mock.method(globalThis, 'fetch', async (url: string | URL) =>
    String(url).includes(id(9))
      ? Response.json({ title: 'song 9', author_name: 'someone' })
      : new Response('', { status: 401 })
  )
  const { musicPlayer } = createMusicPlayerTool(null)
  const run = (input: object) =>
    musicPlayer.execute!(input as never, { toolCallId: 'x', messages: [], context: {} })
  const played = await run({ action: 'playSong', songId: 'https://youtu.be/' + id(9) })
  assert.deepEqual(played, {
    success: true,
    action: 'playSong',
    song: { id: id(9), title: 'song 9', artist: 'someone' },
    message: 'Playing now.',
  })
  for (const songId of [id(8), 'not a song', undefined])
    assert.equal(
      ((await run({ action: 'playSong', songId })) as { success: boolean }).success,
      false
    )
})

test('a search leaves out refused videos, and survives YouTube being too busy to name them', async t => {
  process.env.PARALLEL_API_KEY ??= 'test'
  const result = (n: number) => ({
    url: 'https://www.youtube.com/watch?v=' + id(n),
    title: `song ${n} - YouTube`,
  })
  t.mock.method(globalThis, 'fetch', async (url: string | URL | Request) => {
    const to = url instanceof Request ? url.url : String(url)
    if (!to.includes('oembed'))
      return Response.json({ search_id: 's', results: [1, 2, 1].map(result) })
    return new Response('', { status: to.includes(id(1)) ? 401 : 429 })
  })
  assert.deepEqual(await searchSongs('a song'), [{ id: id(2), title: 'song 2' }])
})

test('a removed song leaves the playlists too, and playing moves on', () => {
  fresh()
  player.getState().createPlaylist('gym', id(1))
  player.getState().removeTrack(id(1))
  const state = player.getState()
  assert.deepEqual([on(), state.playlists[0]!.trackIds, state.tracks.length], [id(2), [], 2])
  assert.deepEqual(songList({ ...state, activePlaylistId: state.playlists[0]!.id }), [])
})

test('lyrics keep their times, or read as plain lines without them', () => {
  assert.deepEqual(parseLyrics('[ar:x]\n[01:02.50]hello\n[01:04.00]\n'), [
    { at: 62.5, words: 'hello' },
  ])
  assert.deepEqual(parseLyrics('hello\n\nthere'), [{ words: 'hello' }, { words: 'there' }])
  assert.deepEqual(searchTerms({ ...toSong(track(1))!, title: 'Adele - Hello (Official Video)' }), {
    title: 'Hello',
    artist: 'Adele',
  })
})

test('replaying the same song restarts from zero, while pause and resume keep position', () => {
  fresh()
  player.getState().setPosition(17)
  const before = player.getState().playCount
  player.getState().setIsPlaying(false)
  player.getState().setIsPlaying(true)
  assert.deepEqual(
    [player.getState().position, player.getState().playCount],
    [17, before],
    'pause and resume should not restart'
  )
  player.getState().playSong(toSong(track(1))!)
  assert.deepEqual(
    [on(), player.getState().position, player.getState().playCount, player.getState().played],
    [id(1), 0, before + 1, []]
  )
})

test('removing the current song plays the next queued song, and an empty playlist stops cleanly', () => {
  fresh()
  player.getState().queueSong({ id: id(8), title: 'song 8' })
  player.getState().queueSong({ id: id(9), title: 'song 9' })
  player.getState().removeTrack(id(1))
  assert.deepEqual([on(), player.getState().upNext], [id(8), [id(9)]])
  player.getState().nextTrack()
  assert.equal(on(), id(9))

  fresh({ tracks: [track(1)], currentId: id(1), position: 12 })
  player.getState().createPlaylist('only', id(1))
  player.getState().selectPlaylist(player.getState().playlists[0]!.id)
  player.getState().removeTrack(id(1))
  const empty = player.getState()
  assert.deepEqual([empty.currentId, empty.isPlaying, empty.position], [null, false, 0])
})

test('queue and position are saved for reload and come back paused', () => {
  fresh({ position: 11 })
  player.getState().queueSong({ id: id(8), title: 'song 8' })
  player.getState().queueSong({ id: id(9), title: 'song 9' })
  const saved = savedPlayerState(player.getState())
  assert.deepEqual(saved.upNext, [id(8), id(9)])
  assert.equal(saved.position, 11)
  assert.equal('isPlaying' in saved, false)

  fresh({
    tracks: player.getState().tracks,
    currentId: id(1),
    upNext: [id(8), id(1), 'missing-id0', id(9)],
    position: 11,
    isPlaying: false,
  })
  restorePlayerState(player.getState())
  assert.deepEqual(player.getState().upNext, [id(8), id(9)])
  assert.equal(player.getState().isPlaying, false)
  assert.equal(usePlayhead.getState().time, 11)
})

test('chat sees queued songs in playing order through the request schema and status tool', async () => {
  fresh({ isShuffled: true })
  player.getState().queueSong({ id: id(8), title: 'Ivy', artist: 'Frank Ocean' })
  player.getState().queueSong({ id: id(9), title: 'Godspeed', artist: 'Frank Ocean' })
  const state = musicPlayerState()
  assert.deepEqual(
    state.upNext?.map(song => song.title),
    ['Ivy', 'Godspeed']
  )
  const parsed = parseChatRequestPayload({ musicPlayerState: state })
  assert.deepEqual(
    parsed?.musicPlayerState?.upNext.map(song => song.title),
    ['Ivy', 'Godspeed']
  )
  const { musicPlayer } = createMusicPlayerTool(parsed?.musicPlayerState)
  const status = (await musicPlayer.execute!(
    { action: 'getStatus' },
    { toolCallId: 's', messages: [], context: {} }
  )) as { success: boolean; upNext: Array<{ title: string }>; tracks?: unknown }
  assert.equal(status.success, true)
  assert.equal('tracks' in status, false)
  assert.deepEqual(
    status.upNext.map(song => song.title),
    ['Ivy', 'Godspeed']
  )
})

test('unsupported controls in a listening room fail instead of claiming success', async () => {
  const roomState: MusicPlayerToolState = {
    together: true,
    isPlaying: true,
    currentTrack: { id: id(1), title: 'Good News', artist: 'Mac Miller' },
    progress: '0:07',
    duration: '6:37',
    progressPercent: 2,
    trackPosition: null,
    loopMode: 'all',
    shuffle: true,
    trackCount: 1,
    tracks: [{ id: id(2), title: 'FE!N', artist: 'Travis Scott' }],
    upNext: [{ id: id(2), title: 'FE!N', artist: 'Travis Scott' }],
  }
  const { musicPlayer } = createMusicPlayerTool(roomState)
  const run = (input: object) =>
    musicPlayer.execute!(input as never, { toolCallId: 'r', messages: [], context: {} })

  for (const input of [
    { action: 'previous' },
    { action: 'toggleShuffle' },
    { action: 'setLoopMode', loopMode: 'current' },
  ]) {
    const out = (await run(input)) as { success: boolean; message?: string }
    assert.equal(out.success, false, JSON.stringify(input))
    assert.match(out.message ?? '', /listening room/i)
  }

  const status = (await run({ action: 'getStatus' })) as Record<string, unknown>
  assert.equal(status.success, true)
  assert.equal('loopMode' in status, false)
  assert.equal('shuffle' in status, false)
  assert.deepEqual(status.upNext, roomState.upNext)

  const replay = (await run({ action: 'playSong', songId: id(1) })) as {
    success: boolean
    message?: string
  }
  assert.equal(replay.success, true)
  assert.equal(replay.message, 'Playing now.')
})
