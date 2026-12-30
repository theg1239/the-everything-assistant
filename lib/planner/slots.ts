import schedule from '@/public/ffcs/schemas/vellore.json'

export const weekdays = ['mon', 'tue', 'wed', 'thu', 'fri'] as const
export type Weekday = (typeof weekdays)[number]
/** One meeting. Times are minutes after midnight. */
export type Meeting = { slot: string; day: number; start: number; end: number }

const minutes = (time: string) => {
  const [hour = 0, minute = 0] = time.match(/\d+/g)!.map(Number)
  return (hour % 12) * 60 + minute + (/PM/.test(time) ? 720 : 0)
}

const meetings = new Map<string, Meeting[]>()
for (const row of [...schedule.theory, ...schedule.lab]) {
  const { start, end, days } = row as {
    start?: string
    end?: string
    days?: Record<string, string>
  }
  if (!start || !end || !days) continue
  for (const [day, slot] of Object.entries(days)) {
    const found = meetings.get(slot) ?? []
    found.push({
      slot,
      day: weekdays.indexOf(day as Weekday),
      start: minutes(start),
      end: minutes(end),
    })
    meetings.set(slot, found)
  }
}

export const slotNames = (slots: string) =>
  slots
    .toUpperCase()
    .split(/[+,\s]+/)
    .filter(Boolean)

export const isSlot = (name: string) => meetings.has(name)

/** Every meeting of a slot such as `A1+TA1`. Lab halves that follow each other are one meeting. */
export function meetingsOf(slots: string): Meeting[] {
  const all = slotNames(slots)
    .flatMap(name => meetings.get(name) ?? [])
    .sort((a, b) => a.day - b.day || a.start - b.start)
  return all.reduce<Meeting[]>((joined, next) => {
    const last = joined.at(-1)
    if (last && /^L\d/.test(last.slot) && last.day === next.day && next.start - last.end <= 1)
      joined[joined.length - 1] = { ...last, slot: last.slot + '+' + next.slot, end: next.end }
    else joined.push(next)
    return joined
  }, [])
}

const dayStart = 8 * 60
const step = 10
const steps = 72
/** The week as bits, ten minutes each, so two slots clash when their bits meet. */
export function busyBits(list: Meeting[]) {
  let bits = 0n
  for (const { day, start, end } of list)
    for (let at = Math.floor((start - dayStart) / step); at * step + dayStart < end; at++)
      bits |= 1n << BigInt(day * steps + at)
  return bits
}
