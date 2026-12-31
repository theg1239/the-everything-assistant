export const GRADE_POINTS = {
  S: 10,
  A: 9,
  B: 8,
  C: 7,
  D: 6,
  E: 5,
  F: 0,
} as const

export type Grade = keyof typeof GRADE_POINTS

const EPSILON = 1e-9

export function roundUpTwo(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 0
  return Math.ceil(value * 100 - EPSILON) / 100
}

export function cgpaToPercentage(cgpa: number): number {
  return Math.round(roundUpTwo(cgpa) * 100) / 10
}

export function semesterGpa(courses: readonly { credits: number; grade: Grade }[]) {
  const credits = courses.reduce((sum, course) => sum + course.credits, 0)
  const earned = courses.reduce(
    (sum, course) => sum + course.credits * GRADE_POINTS[course.grade],
    0
  )
  return { credits, earned, value: credits > 0 ? roundUpTwo(earned / credits) : 0 }
}

export function cumulativeCgpa(
  previousCgpa: number,
  previousCredits: number,
  termEarned: number,
  termCredits: number
): number | undefined {
  if (!(previousCgpa >= 0 && previousCgpa <= 10 && previousCredits > 0)) return undefined
  const totalCredits = previousCredits + termCredits
  if (totalCredits <= 0) return undefined
  return roundUpTwo((previousCgpa * previousCredits + termEarned) / totalCredits)
}
