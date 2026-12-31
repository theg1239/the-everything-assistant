import * as z from 'zod'
import { embedQuery, getRagPool } from '../knowledge-tools'
import { descriptions } from '../tool-descriptions'
import { nearestNotes } from './store'

export const studentQuestion = z.object({
  question: z.string().trim().min(3).max(300).describe(descriptions.studentExperience.question),
})

const shown = 30

export async function searchStudentNotes(
  { question }: z.infer<typeof studentQuestion>,
  { abortSignal }: { abortSignal?: AbortSignal } = {}
) {
  const [vector, pool] = await Promise.all([embedQuery(question, abortSignal), getRagPool()])
  return nearestNotes(pool, vector, shown)
}
