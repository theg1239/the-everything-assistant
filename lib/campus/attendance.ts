const SHORT = 74

export const shownPercent = (attended: number, held: number) =>
  held ? Math.ceil((100 * attended) / held) : 0

export const canMiss = (attended: number, held: number, hours = 1) =>
  Math.max(0, Math.floor((Math.floor((100 * attended - 1) / SHORT) - held) / hours))

export const canMissBy = (attended: number, held: number, left: number) =>
  Math.max(0, attended + left - Math.floor((SHORT * (held + left)) / 100) - 1)

export function mustAttend(attended: number, held: number, hours = 1) {
  const short = SHORT * held - 100 * attended
  return !held || short < 0 ? 0 : Math.ceil((Math.floor(short / (100 - SHORT)) + 1) / hours)
}
