import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react'
import { campusFacts } from '@/lib/campus/facts'
import { CAMPUS_PARTS, type CampusState, type CampusPart, type SyncEvent } from '@/lib/campus/types'
import { openStudyHub } from '@/app/hub/actions'

export type Initial = { state: CampusState; now: number; overnight: boolean; wish: string }

export function age(iso: string | null, now: number) {
  if (!iso) return 'not synced'
  const mins = Math.floor((now - Date.parse(iso)) / 60000)
  if (mins < 1) return 'just now'
  if (mins < 60) return mins + ' min ago'
  if (mins < 1440) return Math.floor(mins / 60) + ' hr ago'
  const days = Math.floor(mins / 1440)
  return days === 1 ? 'yesterday' : days + ' days ago'
}

export function factSource(fact: string): CampusPart | undefined {
  const name = fact.replace(/_\d+$/, '')
  if (name.endsWith('_faculty')) return 'timetable'
  if (name.startsWith('next_day_off')) return 'calendar'
  if (/^(today_|week_|gap_|next_)/.test(name)) return 'timetable'
  if (name.startsWith('da_')) return 'da'
  if (name.startsWith('exam_')) return 'exams'
  if (name.startsWith('leave_')) return 'leave'
  if (name === 'library_dues') return 'library-dues'
  if (name === 'cgpa') return 'cgpa'
  if (/_(score|max)$/.test(name)) return 'marks'
  if (/_(attended|total|percent|can_miss|must_attend)$/.test(name)) return 'attendance'
  return undefined
}

// Course pages are read overnight, never because a page was opened.
const needsSync = ({ sync }: CampusState) =>
  CAMPUS_PARTS.some(part => part !== 'lectures' && sync.parts[part].stale)

/** A first page written without these would have to guess. */
const firstPage: CampusPart[] = ['timetable', 'attendance', 'da', 'calendar', 'messages']

async function* events(body: ReadableStream<Uint8Array>) {
  const reader = body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  try {
    while (true) {
      const { done, value } = await reader.read()
      buffer += decoder.decode(value, { stream: !done })
      if (done) break
      const lines = buffer.split('\n')
      buffer = lines.pop()!
      for (const line of lines) if (line.trim()) yield JSON.parse(line) as SyncEvent
    }
    if (buffer.trim()) yield JSON.parse(buffer) as SyncEvent
  } finally {
    reader.releaseLock()
  }
}

export function useCampus(initial: Initial) {
  const [state, setState] = useState(initial.state)
  const [now, setNow] = useState(initial.now)
  const [busy, setBusy] = useState(false)
  const [reading, setReading] = useState<ReadonlySet<CampusPart>>(new Set())
  const [error, setError] = useState('')
  const requested = useRef(false)
  const [ready, setReady] = useState(false)
  const facts = useMemo(
    () => new Map(campusFacts(state, new Date(now)).map(f => [f.name, f])),
    [state, now]
  )

  async function sync(force = false, current = state) {
    if (requested.current || !current.linked || current.sync.state === 'paused') return
    requested.current = true
    setBusy(true)
    setError('')
    // Course pages are read overnight, never here.
    const left = new Set(
      CAMPUS_PARTS.filter(part => part !== 'lectures' && (force || current.sync.parts[part].stale))
    )
    setReading(new Set(left))
    try {
      const response = await fetch('/api/campus/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ force }),
      })
      if (!response.ok || !response.body) throw new Error()
      for await (const event of events(response.body)) {
        if (event.type === 'part') {
          left.delete(event.part)
          setReading(new Set(left))
          if (!firstPage.some(part => left.has(part))) setReady(true)
          setState(s => ({
            ...s,
            sync: { ...s.sync, parts: { ...s.sync.parts, [event.part]: event.status } },
          }))
        } else if (event.type === 'done') {
          setState(event.state)
          setNow(Date.now())
          setReady(true)
          return
        } else if (event.code === 'link') {
          setState(s => ({ ...s, sync: { ...s.sync, state: 'paused' } }))
          return
        } else if (event.code === 'busy') {
          setError('syncing')
          return
        } else throw new Error()
      }
      throw new Error()
    } catch {
      setError(navigator.onLine ? 'could not sync' : 'offline')
    } finally {
      requested.current = false
      setBusy(false)
      setReading(new Set())
    }
  }

  async function reload() {
    try {
      const result = await openStudyHub()
      if (!result.ok) throw new Error()
      setError('')
      setState(result.data.state)
      setNow(result.data.now)
      if (
        result.data.state.linked &&
        result.data.state.sync.state === 'idle' &&
        needsSync(result.data.state)
      )
        await sync(false, result.data.state)
      else setReady(true)
    } catch {
      setError('could not load your data')
    }
  }
  const refresh = useEffectEvent(() => {
    if (!requested.current && state.linked && state.sync.state !== 'paused') void reload()
  })
  const start = useEffectEvent(() => {
    if (state.sync.state === 'syncing') return
    if (needsSync(state)) void sync()
    else setReady(true)
  })
  useEffect(() => {
    start()
    let timer: number
    function tick() {
      clearTimeout(timer)
      const time = Date.now()
      setNow(time)
      timer = window.setTimeout(tick, 60000 - (time % 60000))
    }
    function resume() {
      if (document.visibilityState === 'visible') {
        tick()
        refresh()
      }
    }
    tick()
    document.addEventListener('visibilitychange', resume)
    window.addEventListener('online', resume)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', resume)
      window.removeEventListener('online', resume)
    }
  }, [])
  useEffect(() => {
    if (state.sync.state !== 'syncing' && error !== 'syncing') return
    const timer = setInterval(() => refresh(), 5000)
    return () => clearInterval(timer)
  }, [state.sync.state, error])
  return { state, facts, now, busy, reading, error, sync, reload, ready }
}
