import assert from 'node:assert/strict'
import test from 'node:test'
import { parseLyrics, searchTerms } from '@/lib/listen/lyrics'
import { songList, toSong, useMiniPlayerStore, videoId } from '@/lib/stores/useMiniPlayerStore'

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
