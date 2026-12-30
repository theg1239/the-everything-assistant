export const EXAM_TYPES = ['cat1', 'cat2', 'fat', 'quiz'] as const
export type ExamType = (typeof EXAM_TYPES)[number]

const compact = (value: string) => value.toLowerCase().replace(/[^a-z0-9]/g, '')

export const labelHasExamType = (label: string | undefined, examType: string): boolean =>
  Boolean(label) && compact(label ?? '').includes(compact(examType))
