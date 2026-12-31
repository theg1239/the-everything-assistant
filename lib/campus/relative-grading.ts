import { GRADE_POINTS, type Grade } from './grades'

export type GradeBand = {
  grade: Grade
  points: number
  min: number | null
  max: number | null
  fallback?: 'top-5-percent'
}

export type RelativeGradeResult = {
  roundedTotal: number
  grade: Grade
  points: number
  sFallback: boolean
  passMark: number
  bands: GradeBand[]
}

const EPSILON = 1e-9

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value))

const ceilSafe = (value: number) => Math.ceil(value - EPSILON)
const nearest = (value: number) => Math.floor(value + 0.5 + EPSILON)

export function roundUpWhole(total: number): number {
  if (!Number.isFinite(total) || total <= 0) return 0
  return Math.min(100, ceilSafe(total))
}

export function relativeGrade({
  mean,
  sd,
  total,
}: {
  mean: number
  sd: number
  total: number
}): RelativeGradeResult {
  const m = Number.isFinite(mean) ? clamp(mean, 0, 100) : 0
  const s = Number.isFinite(sd) ? Math.max(0, sd) : 0
  const roundedTotal = roundUpWhole(total)

  const rawS = Math.max(90, nearest(m + 1.5 * s))
  const sFallback = rawS > 100

  let ceiling = sFallback ? 100 : rawS - 1
  const bands: GradeBand[] = [
    sFallback
      ? { grade: 'S', points: GRADE_POINTS.S, min: null, max: null, fallback: 'top-5-percent' }
      : { grade: 'S', points: GRADE_POINTS.S, min: rawS, max: 100 },
  ]

  const lowerThresholds: readonly [Exclude<Grade, 'S' | 'F'>, number][] = [
    ['A', Math.max(0, nearest(m + 0.5 * s))],
    ['B', Math.max(0, nearest(m - 0.5 * s))],
    ['C', Math.max(0, nearest(m - s))],
    ['D', Math.max(0, nearest(m - 1.5 * s))],
    ['E', Math.max(0, Math.min(50, nearest(m - 2 * s)))],
  ]

  for (const [grade, min] of lowerThresholds) {
    if (ceiling >= 0 && min <= ceiling) {
      bands.push({ grade, points: GRADE_POINTS[grade], min, max: ceiling })
      ceiling = min - 1
    } else {
      bands.push({ grade, points: GRADE_POINTS[grade], min: null, max: null })
    }
  }

  const passMark = Math.max(0, ceiling + 1)
  bands.push(
    ceiling >= 0
      ? { grade: 'F', points: GRADE_POINTS.F, min: 0, max: ceiling }
      : { grade: 'F', points: GRADE_POINTS.F, min: null, max: null }
  )

  const matched =
    bands.find(
      band =>
        band.min !== null &&
        band.max !== null &&
        roundedTotal >= band.min &&
        roundedTotal <= band.max
    ) ?? bands[bands.length - 1]!

  return {
    roundedTotal,
    grade: matched.grade,
    points: matched.points,
    sFallback,
    passMark,
    bands,
  }
}
