'use client'

import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { toast } from 'sonner'
import { Play, Sound, SoundOff } from '@/components/icons'
import { controls, useNowPlaying } from '@/lib/listen/now-playing'
import { positionAt } from '@/lib/listen/room'
import { serverNow, tell, useRoom } from '@/lib/listen/use-room'
import { BUFFERING, ENDED, openVideo, PAUSED, PLAYING, type Video } from '@/lib/listen/youtube'
import { useMiniPlayerStore, usePlayhead } from '@/lib/stores/useMiniPlayerStore'

/** The only thing that makes sound. It stays mounted while the panel is closed. */
export function Screen() {
  const { song, playing, together } = useNowPlaying()
  const room = useRoom(state => state.room)
  const box = useRef<HTMLDivElement>(null)
  const [video, setVideo] = useState<Video>()
  const [muted, mute] = useState(false)
  const [blocked, block] = useState(false)
  /** The last song that made a sound. Until then its cover hides YouTube's own buttons. */
  const [heard, hear] = useState<string>()
  const changed = useRef(0)
  const failures = useRef(0)
  /** What the video was last told. Loading a song already says whether to play it. */
  const told = useRef(false)
  const id = song?.id

  const state = useEffectEvent((now: number) => {
    const player = useMiniPlayerStore.getState()
    if (now === PLAYING) {
      failures.current = 0
      block(false)
      hear(id)
      if (!together) player.setIsPlaying((told.current = true))
    }
    // Headphones and keyboards pause the video itself. Changing songs does too, briefly.
    if (now === PAUSED && !together && performance.now() - changed.current > 1500)
      player.setIsPlaying((told.current = false))
    if (now !== ENDED) return
    if (together) return controls.next()
    player.finishTrack()
    const after = useMiniPlayerStore.getState()
    if (after.isPlaying && after.currentId === player.currentId) video?.seekTo(0, true)
  })
  const error = useEffectEvent(() => {
    if (++failures.current > 5) return controls.play(false)
    toast('that song can’t play here', { id: 'song-error' })
    controls.next()
  })

  useEffect(() => {
    const gone = new AbortController()
    openVideo(box.current!, { state: now => state(now), error: () => error() }, gone.signal)
      .then(setVideo)
      .catch(() => {
        if (gone.signal.aborted) return
        toast('youtube didn’t load. check your connection.')
        controls.play(false)
      })
    return () => gone.abort()
  }, [])

  const start = useEffectEvent((next: string) => {
    changed.current = performance.now()
    usePlayhead.setState({ time: 0, length: 0 })
    const from = room ? Math.max(0, positionAt(room, serverNow())) : 0
    told.current = playing
    if (playing) video!.loadVideoById(next, from)
    else video!.cueVideoById(next, from)
  })
  useEffect(() => {
    if (!video) return
    if (id) start(id)
    else video.pauseVideo()
  }, [video, id])

  useEffect(() => {
    if (!video || told.current === playing) return
    told.current = playing
    if (playing) video.playVideo()
    else video.pauseVideo()
  }, [video, playing])

  // A browser may refuse to start sound that nobody tapped for. Then the song is not playing.
  useEffect(() => {
    if (!video || !playing || together) return
    const timer = setTimeout(() => {
      const now = video.getPlayerState()
      if (now === PLAYING || now === BUFFERING) return
      told.current = false
      useMiniPlayerStore.getState().setIsPlaying(false)
      toast('tap play to listen')
    }, 5000)
    return () => clearTimeout(timer)
  }, [video, id, playing, together])

  useEffect(() => {
    if (muted) video?.mute()
    else video?.unMute()
  }, [video, muted])

  useEffect(() => {
    if (!video) return
    const seek = (event: Event) => video.seekTo((event as CustomEvent<number>).detail, true)
    const timer = setInterval(() => {
      const time = video.getCurrentTime() || 0
      const length = video.getDuration() || 0
      const last = usePlayhead.getState()
      if (time !== last.time || length !== last.length) usePlayhead.setState({ time, length })
    }, 400)
    window.addEventListener('seek-song', seek)
    return () => {
      clearInterval(timer)
      window.removeEventListener('seek-song', seek)
    }
  }, [video])

  // Keeps this browser with the room. A jump lands late by however long it loads, so aim ahead.
  const lead = useRef(0)
  const jumped = useRef(false)
  useEffect(() => {
    if (!video || !room?.current) return
    const { key } = room.current
    let silent = 0
    function follow() {
      if (!room || !video) return
      const now = video.getPlayerState()
      const length = video.getDuration()
      const loading = performance.now() - changed.current < 1500
      if (room.playing && !loading && now !== PLAYING && now !== BUFFERING) {
        video.playVideo()
        if (++silent > 2) block(true)
      } else silent = 0
      if (!length || now === BUFFERING) return
      const at = positionAt(room, serverNow())
      if (at > length + 1) return tell({ do: 'next', from: key })
      const behind = at - video.getCurrentTime()
      if (jumped.current && Math.abs(behind) < 6)
        lead.current = Math.min(4, Math.max(0, lead.current + behind))
      jumped.current = Math.abs(behind) > (room.playing ? 0.6 : 0.3)
      if (jumped.current)
        video.seekTo(Math.min(length, at + (room.playing ? lead.current : 0)), true)
    }
    follow()
    const timer = setInterval(follow, 2000)
    return () => clearInterval(timer)
  }, [video, room])

  return (
    <div className="relative aspect-video shrink-0 overflow-hidden rounded-xl bg-well">
      <div
        ref={box}
        className={'song-screen pointer-events-none absolute inset-0 ' + (song ? '' : 'invisible')}
      />
      {song && (
        <button
          type="button"
          aria-hidden
          tabIndex={-1}
          className="absolute inset-0"
          onClick={() => controls.play()}
        >
          {heard !== id && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={`https://i.ytimg.com/vi/${id}/mqdefault.jpg`}
              alt=""
              className="size-full object-cover"
            />
          )}
        </button>
      )}
      {blocked && playing && (
        <button
          type="button"
          className="absolute inset-0 grid place-items-center bg-black/60 text-sm text-white"
          onClick={() => video?.playVideo()}
        >
          <span className="flex items-center gap-2">
            <Play size={20} />
            tap to listen
          </span>
        </button>
      )}
      {song && (
        <button
          type="button"
          aria-label={muted ? 'turn sound on' : 'mute for me'}
          className="absolute bottom-1 right-1 grid size-10 place-items-center rounded-full text-white [filter:drop-shadow(0_1px_3px_rgb(0_0_0/.8))]"
          onClick={() => mute(!muted)}
        >
          {muted ? <SoundOff size={18} /> : <Sound size={18} />}
        </button>
      )}
    </div>
  )
}
