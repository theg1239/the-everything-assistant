import assert from 'node:assert/strict'
import test from 'node:test'
import { parseLyrics, searchTerms } from '@/lib/listen/lyrics'
import { searchSongs } from '@/lib/listen/search-songs'
import { videoId } from '@/lib/listen/song'
import { createMusicPlayerTool } from '@/lib/music-player-tool'
import { songList, toSong, useMiniPlayerStore } from '@/lib/stores/useMiniPlayerStore'

const id = (n: number) => `song-${n}`.padEnd(11, '0')
const track = (n: number) => ({ id: id(n), url: 'https://youtu.be/' + id(n), title: `song ${n}` })
const player = useMiniPlayerStore
const on = () => player.getState().currentId
const fresh = (changes = {}) =>
  player.setState({
    tracks: [1, 2, 3].map(track),
    playlists: [],
    activePlaylistId: null,
    currentId: id(1),
    played: [],
    upNext: [],
    isShuffled: false,
    loop: 'all',
    isPlaying: true,
    ...changes,
  })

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
