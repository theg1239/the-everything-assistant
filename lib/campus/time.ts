const minute = 60_000
export const dayMs = 1440 * minute

// IST has no daylight saving transitions. Use UTC accessors on the shifted clock.
export const indiaClock = (now: Date) => new Date(now.getTime() + 330 * minute)
export const indiaDay = (now: Date) => indiaClock(now).toISOString().slice(0, 10)

export function timeLabel(time: number) {
  const hour = Math.floor(time / 60)
  return `${hour % 12 || 12}:${String(time % 60).padStart(2, '0')} ${hour >= 12 ? 'pm' : 'am'}`
}

/** The meal being served, or the next one. */
export function mealAt(now: number) {
  const hour = indiaClock(new Date(now)).getUTCHours()
  return hour < 10 ? 'breakfast' : hour < 15 ? 'lunch' : hour < 18 ? 'snacks' : 'dinner'
}
