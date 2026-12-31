import { createHash } from 'node:crypto'
import type { Pool } from 'pg'
import * as z from 'zod'
import { campuses, readingInstructions, type StudentNote } from './read'
import { threadLink, threadSchema, threadText, type Thread } from './thread'

type Client = Pick<Pool, 'query'>
export type StoredNote = StudentNote & { vector: number[] }

export const noteText = ({ question, claim }: StudentNote) => `${question}\n${claim}`

export const threadHash = (thread: Thread) =>
  createHash('sha256')
    .update(JSON.stringify([readingInstructions, threadText({ ...thread, comments: [] })]))
    .update(JSON.stringify(thread.comments.map(({ body }) => body).sort()))
    .digest('hex')

export async function createNoteTables(client: Client, dimension: number) {
  await client.query(`
    CREATE TABLE IF NOT EXISTS student_threads (
      id text PRIMARY KEY,
      hash text NOT NULL,
      forum text NOT NULL,
      posted_at timestamptz NOT NULL
    )`)
  await client.query(`
    CREATE TABLE IF NOT EXISTS student_notes (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      thread_id text NOT NULL REFERENCES student_threads (id) ON DELETE CASCADE,
      question text NOT NULL,
      claim text NOT NULL,
      campus text NOT NULL,
      agree int NOT NULL,
      disagree int NOT NULL,
      embedding vector(${dimension}) NOT NULL,
      INDEX (thread_id)
    )`)
  await client.query(
    'CREATE VECTOR INDEX IF NOT EXISTS student_notes_embedding_idx ON student_notes (embedding vector_l2_ops)'
  )
}

const postRow = z.object({
  id: z.string(),
  forum: z.string(),
  postedAt: z.date(),
  title: z.string().nullable(),
  body: z.string().nullable(),
  imageText: z.string().nullable(),
})
const commentRow = z.object({
  thread: z.string(),
  depth: z.number().nullable(),
  score: z.number().nullable(),
  body: z.string().nullable(),
})

export async function savedThreads(client: Client): Promise<Thread[]> {
  const posts = await client.query(
    `SELECT reddit_id AS id, subreddit AS forum, created_utc AS "postedAt", title, content AS body,
            extracted_text AS "imageText"
     FROM reddit_posts WHERE reddit_id LIKE 't3!_%' ESCAPE '!' ORDER BY created_utc`
  )
  const comments = await client.query(
    `SELECT post_reddit_id AS thread, depth, score, content AS body
     FROM reddit_comments ORDER BY score DESC, created_utc`
  )
  const replies = Map.groupBy(z.array(commentRow).parse(comments.rows), ({ thread }) => thread)
  return z
    .array(postRow)
    .parse(posts.rows)
    .map(({ title, body, imageText, ...post }) =>
      threadSchema.parse({
        ...post,
        title: title ?? '',
        body: body ?? '',
        imageText: imageText ?? '',
        comments: (replies.get(post.id) ?? []).map(({ depth, score, body }) => ({
          depth: depth ?? 0,
          score: score ?? 0,
          body: body ?? '',
        })),
      })
    )
}

export async function unreadThreads(client: Client, threads: Thread[]) {
  const { rows } = await client.query('SELECT id, hash FROM student_threads')
  const known = new Map(
    z
      .array(z.object({ id: z.string(), hash: z.string() }))
      .parse(rows)
      .map(({ id, hash }) => [id, hash])
  )
  return threads.filter(thread => known.get(thread.id) !== threadHash(thread))
}

const conflict = z.object({ code: z.literal('40001') })

export async function saveThread(client: Client, thread: Thread, notes: StoredNote[], tries = 5) {
  try {
    await client.query('BEGIN')
    await client.query('DELETE FROM student_notes WHERE thread_id = $1', [thread.id])
    await client.query(
      'UPSERT INTO student_threads (id, hash, forum, posted_at) VALUES ($1, $2, $3, $4)',
      [thread.id, threadHash(thread), thread.forum, thread.postedAt]
    )
    for (const { question, claim, campus, agree, disagree, vector } of notes)
      await client.query(
        `INSERT INTO student_notes (thread_id, question, claim, campus, agree, disagree, embedding)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [thread.id, question, claim, campus, agree, disagree, JSON.stringify(vector)]
      )
    await client.query('COMMIT')
  } catch (error) {
    await client.query('ROLLBACK')
    if (tries > 1 && conflict.safeParse(error).success)
      return saveThread(client, thread, notes, tries - 1)
    throw error
  }
}

const noteRow = z.object({
  claim: z.string(),
  campus: z.enum(campuses),
  agree: z.coerce.number(),
  disagree: z.coerce.number(),
  thread: z.string(),
  postedAt: z.date(),
})

export async function nearestNotes(client: Client, vector: number[], most: number) {
  const { rows } = await client.query(
    `SELECT claim, campus, agree, disagree, thread_id AS thread, posted_at AS "postedAt"
     FROM (
       SELECT *, embedding <-> $1 AS distance FROM student_notes ORDER BY distance LIMIT $2
     ) AS nearest
     JOIN student_threads ON student_threads.id = nearest.thread_id
     ORDER BY distance`,
    [JSON.stringify(vector), most]
  )
  return z
    .array(noteRow)
    .parse(rows)
    .map(({ thread, postedAt, ...note }) => ({
      ...note,
      month: postedAt.toISOString().slice(0, 7),
      link: threadLink(thread),
    }))
}
