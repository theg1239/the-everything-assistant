import { isPractice } from '../scrapers/exam-type'

export const EXAM_TYPE_ORDER = [
  'CAT-1',
  'CAT-2',
  'FAT',
  'CAT',
  'Quiz',
  'Mid-term',
  'Model papers',
  'Other',
] as const

export function normalizeExamLabel(...labels: (string | undefined)[]): string {
  const text = labels.filter(Boolean).join(' ').toLowerCase()
  if (isPractice(text)) return 'Model papers'
  if (/\bcat[-\s]?1\b/.test(text)) return 'CAT-1'
  if (/\bcat[-\s]?2\b/.test(text)) return 'CAT-2'
  if (/\bfat\b|\bfinal\b/.test(text)) return 'FAT'
  if (/\bcat\b/.test(text)) return 'CAT'
  if (/\bquiz\b/.test(text)) return 'Quiz'
  if (/\bmid/.test(text)) return 'Mid-term'
  return 'Other'
}

export function compareExamTypes(a: string, b: string): number {
  const ia = EXAM_TYPE_ORDER.indexOf(a as (typeof EXAM_TYPE_ORDER)[number])
  const ib = EXAM_TYPE_ORDER.indexOf(b as (typeof EXAM_TYPE_ORDER)[number])
  const ra = ia === -1 ? EXAM_TYPE_ORDER.length : ia
  const rb = ib === -1 ? EXAM_TYPE_ORDER.length : ib
  if (ra !== rb) return ra - rb
  return a.localeCompare(b)
}

export function compareYearsDesc(a: string, b: string): number {
  const na = Number.parseInt(a, 10)
  const nb = Number.parseInt(b, 10)
  if (Number.isFinite(na) && Number.isFinite(nb) && na > 0 && nb > 0) return nb - na
  if (Number.isFinite(na) && na > 0) return -1
  if (Number.isFinite(nb) && nb > 0) return 1
  return a.localeCompare(b)
}
