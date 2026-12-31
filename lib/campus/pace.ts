import type { CampusPart } from './types'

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

export const visitGap = 3 * hour
export const askGap = 10 * 60_000
const retryGap = 3 * 60_000

export const askWait = (visited: string | null, failed: boolean, now: number) =>
  visited ? Math.max(0, Date.parse(visited) + (failed ? retryGap : askGap) - now) : 0

export function outdated(part: CampusPart, at: Date | null | undefined, now: number) {
  return !at || now - +at >= keepFor[part]
}

export function shouldRead(
  part: CampusPart,
  read: { at?: Date | null; visited?: Date | null; asked?: boolean; failed?: boolean },
  now: number
) {
  const since = (time: Date | null | undefined) => (time ? now - +time : Infinity)
  const due = outdated(part, read.at, now)
  if (read.asked)
    return (
      since(read.at) >= askGap &&
      since(read.visited) >= (!due ? askGap : read.failed ? retryGap : 0)
    )
  return due && ((!read.at && !read.failed) || since(read.visited) >= visitGap)
}
