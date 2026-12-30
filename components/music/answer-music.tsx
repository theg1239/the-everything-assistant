'use client'

import { useEffect, useRef } from 'react'
import { toast } from 'sonner'
import { asRecord, readString } from '@/components/narrow'
import { controls, playSong, queueSong } from '@/lib/listen/now-playing'
import type { ToolCall } from '@/lib/chat-message'
import { songSchema } from '@/lib/listen/room'
import { useRoom } from '@/lib/listen/use-room'
import { useMiniPlayerStore, type Loop } from '@/lib/stores/useMiniPlayerStore'
import { SongCard } from './song-card'

const KEY = 'ea.musicPlayer.processedToolIds'

function firstTime(id: string) {
  try {
    const done = (sessionStorage.getItem(KEY) ?? '').split(' ')
    if (done.includes(id)) return false
    sessionStorage.setItem(KEY, [...done.slice(-99), id].join(' '))
  } catch {}
  return true
}

const loops: Record<Loop, string> = {
  none: 'repeat is off',
  all: 'repeating every song',
  current: 'repeating this song',
}

const songOf = (result: Record<string, unknown>) => songSchema.safeParse(result.song).data

async function apply(result: Record<string, unknown>) {
  const player = useMiniPlayerStore.getState()
  const inRoom = useRoom.getState().status !== 'out'
  const song = songOf(result)
  switch (readString(result.action)) {
    case 'playSong':
      return song && playSong(song)
    case 'queueSong':
      return song && queueSong(song)
    case 'play':
      if (!inRoom) await player.initializeLibrary()
      return controls.play(true)
    case 'pause':
      return controls.play(false)
    case 'next':
      if (!inRoom) await player.initializeLibrary()
      return controls.next()
    case 'previous':
      return inRoom ? undefined : player.previousTrack()
    case 'toggleShuffle':
      if (inRoom) return
      player.toggleShuffle()
      return toast(player.isShuffled ? 'shuffle is off' : 'shuffle is on')
    case 'setLoopMode': {
      if (inRoom) return
      const mode = readString(result.loopMode)
      if (!mode || !(mode in loops)) return
      player.setLoop(mode as Loop)
      return toast(loops[mode as Loop])
    }
  }
}

export function AnswerMusic({ tools, live }: { tools: ToolCall[]; live: boolean }) {
  const seen = useRef(new Set<string>())
  const written = useRef(false)
  const turn = useRef<Promise<unknown>>(Promise.resolve())
  const done = tools.flatMap(tool => {
    const id = tool.toolCallId
    const result = asRecord(tool.result)
    return tool.toolName === 'musicPlayer' && tool.state === 'result' && result?.success
      ? { id, result }
      : []
  })
  useEffect(() => {
    if (live) written.current = true
    if (!written.current) return
    for (const { id, result } of done) {
      if (seen.current.has(id)) continue
      seen.current.add(id)
      if (firstTime(id)) turn.current = turn.current.then(() => apply(result)).catch(console.error)
    }
  })
  const songs = new Map(
    done.flatMap(({ result }) => {
      const song = songOf(result)
      return song ? [[song.id, song] as const] : []
    })
  )
  if (!songs.size) return null
  return (
    <div className="grid justify-items-start gap-2">
      {[...songs.values()].map(song => (
        <SongCard key={song.id} song={song} />
      ))}
    </div>
  )
}
