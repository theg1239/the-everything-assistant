import type { CampusPart } from './types'

/**
 * How often the app may open VTOP for one student. It should look like a person who checks now and
 * then: nothing is read again while it is still likely to be right, opening the app never starts a
 * second visit within a few hours, and pressing refresh twice reads once.
 */
const hour = 60 * 60_000
const day = 24 * hour

const keepFor: Record<CampusPart, number> = {
  attendance: 12 * hour,
  da: 12 * hour,
  messages: 12 * hour,
  marks: day,
  exams: day,
  leave: day,
  timetable: 3 * day,
  'library-dues': 3 * day,
  cgpa: 7 * day,
  calendar: 7 * day,
  lectures: 7 * day,
  profile: 30 * day,
}

/** Between visits the app makes by itself. */
export const visitGap = 3 * hour
/** Between visits the student asks for. */
export const askGap = 10 * 60_000

export const askWait = (visited: string | null, now: number) =>
  visited ? Math.max(0, Date.parse(visited) + askGap - now) : 0

export function outdated(part: CampusPart, at: Date | null | undefined, now: number) {
  return !at || now - +at >= keepFor[part]
}

export function shouldRead(
  part: CampusPart,
  read: { at?: Date | null; visited?: Date | null; asked?: boolean },
  now: number
) {
  const since = (time: Date | null | undefined) => (time ? now - +time : Infinity)
  if (read.asked) return Math.min(since(read.at), since(read.visited)) >= askGap
  return outdated(part, read.at, now) && since(read.visited) >= visitGap
}
