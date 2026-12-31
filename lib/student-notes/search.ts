import type { Pool } from 'pg'
import * as z from 'zod'
import { embedQuery, getRagPool } from '../knowledge-tools'
import { descriptions } from '../tool-descriptions'

export const campuses = ['vellore', 'chennai', 'ap', 'bhopal', 'unclear'] as const

export const studentQuestion = z.object({
  question: z.string().trim().min(3).max(300).describe(descriptions.studentExperience.question),
})

const noteRow = z.object({
  claim: z.string(),
  campus: z.enum(campuses),
  agree: z.coerce.number(),
  disagree: z.coerce.number(),
  thread: z.string(),
  postedAt: z.date(),
})
type FoundNote = z.infer<typeof noteRow>

export async function nearestNotes(client: Pick<Pool, 'query'>, vector: number[], most: number) {
  const { rows } = await client.query(
    `SELECT claim, campus, agree, disagree, thread_id AS thread, posted_at AS "postedAt"
     FROM (
       SELECT *, embedding <-> $1 AS distance FROM student_notes ORDER BY distance LIMIT $2
     ) AS nearest
     JOIN student_threads ON student_threads.id = nearest.thread_id
     ORDER BY distance`,
    [JSON.stringify(vector), most]
  )
  return z.array(noteRow).parse(rows)
}

export const noteLine = ({ claim, campus, agree, disagree, postedAt }: FoundNote) =>
  `${postedAt.toISOString().slice(0, 7)}, campus ${campus}, ${agree} agree, ${disagree} disagree: ${claim}`

const withLink = (note: FoundNote) =>
  `${noteLine(note)} ${note.thread.startsWith('t3_') ? `https://www.reddit.com/comments/${note.thread.slice(3)}` : 'no link, a student told this app'}`

export async function searchStudentNotes(
  question: string,
  most: number,
  abortSignal?: AbortSignal
) {
  try {
    const [vector, pool] = await Promise.all([embedQuery(question, abortSignal), getRagPool()])
    return await nearestNotes(pool, vector, most)
  } catch (error) {
    console.error('[studentExperience] failed', error)
    return null
  }
}

export async function askStudents(
  { question }: z.infer<typeof studentQuestion>,
  { abortSignal }: { abortSignal?: AbortSignal } = {}
) {
  const notes = await searchStudentNotes(question, 30, abortSignal)
  return notes
    ? { success: true, notes: notes.map(withLink) }
    : { success: false, message: 'What students say is unavailable right now.' }
}
