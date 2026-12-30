'use client'

import { useEffect, useRef } from 'react'
import { toast } from 'sonner'
import { asRecord, readString } from '@/components/narrow'
import { controls } from '@/lib/listen/now-playing'
import { tell, useRoom } from '@/lib/listen/use-room'
import { useMiniPlayerStore, type Loop } from '@/lib/stores/useMiniPlayerStore'

/** Minimal shape of a tool invocation this handler inspects. `result` is unvalidated. */
type MusicToolInvocation = {
  toolName?: string
  toolCallId?: string
  id?: string
  state?: string
  result?: unknown
}

const KEY = 'ea.musicPlayer.processedToolIds'

/** Each action runs once in a tab, even when its chat is opened again. */
function firstTime(id: string) {
  try {
    const done = (sessionStorage.getItem(KEY) ?? '').split(' ')
    if (done.includes(id)) return false
    sessionStorage.setItem(KEY, [...done.slice(-99), id].join(' '))
  } catch {
    /* Storage may be disabled. */
  }
  return true
}

const loops: Record<Loop, string> = {
  none: 'repeat is off',
  all: 'repeating every song',
  current: 'repeating this song',
}

async function apply(result: Record<string, unknown>) {
  const player = useMiniPlayerStore.getState()
  await player.initializeLibrary()
  const { tracks, isShuffled, loop } = useMiniPlayerStore.getState()
  const { room, status } = useRoom.getState()
  const id = readString(result.trackId)
  const repeat = (to: Loop) => {
    player.setLoop(to)
    toast(loops[to])
  }
  switch (readString(result.clientAction)) {
    case 'PLAY':
      return controls.play(true)
    case 'PAUSE':
      return controls.play(false)
    case 'TOGGLE_PLAY':
      return controls.play()
    case 'NEXT':
      return controls.next()
    case 'PREVIOUS':
      return status === 'out' ? player.previousTrack() : undefined
    case 'PLAY_TRACK': {
      if (status === 'out') {
        if (tracks.some(track => track.id === id)) player.playTrack(id!)
        else toast('that song is not in your songs')
        return
      }
      const waiting = room?.queue.find(song => song.id === id)
      return waiting && tell({ do: 'pick', key: waiting.key })
    }
    case 'TOGGLE_SHUFFLE':
      player.toggleShuffle()
      return toast(isShuffled ? 'shuffle is off' : 'shuffle is on')
    case 'TOGGLE_LOOP':
      return repeat(loop === 'none' ? 'all' : loop === 'all' ? 'current' : 'none')
    case 'SET_LOOP_MODE': {
      const mode = readString(result.loopMode)
      return mode && mode in loops ? repeat(mode as Loop) : undefined
    }
  }
}

/** Applies `musicPlayer` tool results to the player. Mounted once per message. */
export function MusicPlayerToolHandler({
  toolInvocations,
  live,
}: {
  toolInvocations?: MusicToolInvocation[]
  /** The answer is still being written. Opening an old chat must not start music. */
  live: boolean
}) {
  const seen = useRef(new Set<string>())
  const written = useRef(false)
  useEffect(() => {
    if (live) written.current = true
    if (!written.current) return
    for (const [i, tool] of (toolInvocations ?? []).entries()) {
      const id = tool.toolCallId || tool.id
      const result = asRecord(tool.result)
      if (tool.toolName !== 'musicPlayer' || tool.state !== 'result' || !id || !result) continue
      if (seen.current.has(id)) continue
      seen.current.add(id)
      // Only the last call of an answer acts. Earlier ones are steps towards it.
      if (firstTime(id) && i === toolInvocations!.length - 1) void apply(result)
    }
  }, [toolInvocations, live])
  return null
}
