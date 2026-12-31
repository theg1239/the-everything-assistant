const minute = 60_000
export const dayMs = 1440 * minute

export const indiaClock = (now: Date) => new Date(now.getTime() + 330 * minute)
export const indiaDay = (now: Date) => indiaClock(now).toISOString().slice(0, 10)

export function timeLabel(time: number) {
  const hour = Math.floor(time / 60)
  return `${hour % 12 || 12}:${String(time % 60).padStart(2, '0')} ${hour >= 12 ? 'pm' : 'am'}`
}

export const slotLabel = ({ start, end }: { start: number; end: number | null }) =>
  timeLabel(start) + (end === null ? '' : ' to ' + timeLabel(end))

export function soonLabel(at: number, now = Date.now()) {
  const clock = indiaClock(new Date(at))
  const time = timeLabel(clock.getUTCHours() * 60 + clock.getUTCMinutes())
  return indiaDay(new Date(at)) === indiaDay(new Date(now)) ? time : `${time} tomorrow`
}

export function mealAt(now: number) {
  const hour = indiaClock(new Date(now)).getUTCHours()
  return hour < 10 ? 'breakfast' : hour < 15 ? 'lunch' : hour < 18 ? 'snacks' : 'dinner'
}
