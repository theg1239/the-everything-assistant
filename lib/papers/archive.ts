import { Pool } from 'pg'
import { requestResource } from '@/lib/request-resource'
import { databaseUrl } from '@/lib/runtime'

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

interface ArchiveFilters {
  courseCode?: string
  subject?: string
  examType?: string
  exam?: string
  year?: string
}

interface ArchivePaper {
  title: string
  url: string
  metadata: string
  examType: string
  year: string
}

export async function searchArchive(filters: ArchiveFilters) {
  const course = filters.courseCode?.trim() || filters.subject?.trim()
  if (!course) throw new Error('Missing archive course')
  const exam = filters.examType?.trim() || filters.exam?.trim()
  // Uploads store CAT-1 and CAT-2. The chat tool sends cat1 and cat2.
  const { rows } = await archivePool().query<ArchivePaper>(
    `SELECT title, file_url AS url, trim(slot || ' ' || semester) AS metadata,
            exam_type AS "examType", year::text AS year
       FROM papers
      WHERE strpos(lower(course_code), lower($1)) > 0
        AND ($2::text IS NULL OR
             strpos(translate(lower(exam_type), '- ', ''), translate(lower($2), '- ', '')) > 0)
        AND ($3::integer IS NULL OR year = $3)
      ORDER BY created_at DESC, id DESC
      LIMIT 50`,
    [course, exam || null, filters.year || null]
  )
  return rows.map(row => ({ ...row, source: 'VIT Papers Archive' }))
}
