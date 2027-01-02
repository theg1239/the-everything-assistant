import { Pool } from 'pg'
import { indiaDay } from '@/lib/campus/time'
import { requestResource } from '@/lib/request-resource'
import { databaseUrl } from '@/lib/runtime'
import type { Found, Paper, PaperQuery } from './search'

const archivePool = requestResource(
  () => {
    const connectionString = databaseUrl('papers')
    if (!connectionString) throw new Error('Papers database is not configured')
    return new Pool({
      connectionString,
      max: 3,
      connectionTimeoutMillis: 1500,
      query_timeout: 3000,
      allowExitOnIdle: true,
    })
  },
  pool => pool.end()
)

export async function searchArchive({ codes, examType, year }: PaperQuery): Promise<Found> {
  const { rows } = await archivePool().query<Omit<Paper, 'source' | 'added'> & { createdAt?: unknown }>(
    `SELECT upper(replace(course_code, ' ', '')) AS "courseCode", title, file_url AS url,
            trim(slot || ' ' || semester) AS metadata, exam_type AS "examType", year::text AS year,
            created_at AS "createdAt"
       FROM papers
      WHERE upper(replace(course_code, ' ', '')) = ANY($1)
        AND ($2::text IS NULL OR
             (strpos(translate(lower(exam_type), '- ', ''), translate(lower($2), '- ', '')) > 0
              AND exam_type !~* '^(model|mock|sample)'))
        AND ($3::integer IS NULL OR year = $3)
      ORDER BY created_at DESC, id DESC
      LIMIT 100`,
    [codes, examType || null, year || null]
  )
  return {
    papers: rows.map(({ createdAt, ...row }) => ({
      ...row,
      source: 'Archive',
      ...(createdAt instanceof Date && { added: indiaDay(createdAt) }),
    })),
    whole: true,
  }
}
