export const EXAM_TYPES = ['cat1', 'cat2', 'fat', 'quiz'] as const
export type ExamType = (typeof EXAM_TYPES)[number]

export const examName = (value: string) => value.toLowerCase().replace(/[^a-z0-9]/g, '')

const titled = [
  [/\bcat[-\s]?1\b/i, 'CAT-1'],
  [/\bcat[-\s]?2\b/i, 'CAT-2'],
  [/\bfat\b/i, 'FAT'],
] as const

export const examsIn = (title: string) =>
  titled.flatMap(([pattern, name]) => (pattern.test(title) ? name : []))

const practice = /\b(?:model|mock|sample)[\s_-]*(?:question\s*)?(?:cat|fat|paper|qp)/i
export const isPractice = (...labels: string[]) => labels.some(label => practice.test(label))

export const labelHasExamType = (label: string | undefined, examType: string): boolean =>
  examName(label ?? '').includes(examName(examType)) && !isPractice(label ?? '')
