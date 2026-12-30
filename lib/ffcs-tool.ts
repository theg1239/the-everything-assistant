import * as z from 'zod'
import { courseLists, readOffered } from './planner/offered'
import { memoizeAsyncByKey, fetchAsset } from './static-data'

export interface Course {
  CODE: string
  TITLE: string
  TYPE: string
  CREDITS: string
  VENUE: string
  SLOT: string
  FACULTY: string
  /** Which students the section is for, such as `2025 or later`. */
  INTAKE: string
}

export interface FFCSToolData {
  allCourses: Course[]
  uniqueCourses: Course[]
}

export type School =
  'smec' | 'score' | 'scope' | 'sbst' | 'sce' | 'scheme' | 'select' | 'sense' | 'shine'

const rawCourseSessionSchema = z.object({
  type: z.string().optional(),
  venue: z.string().optional(),
  slot: z.string().optional(),
  faculty: z.string().optional(),
})

const rawCourseDataSchema = z.record(
  z.string(),
  z.record(z.string(), z.array(rawCourseSessionSchema))
)

async function loadList(id: string): Promise<unknown> {
  const response = await fetchAsset(`/ffcs/${id}.json`)
  if (!response.ok) throw new Error(`Failed to fetch course list ${id}`)
  return response.json()
}

/** One list as courses to register for, theory with its lab. */
export const loadOffered = memoizeAsyncByKey(async (id: string) => readOffered(await loadList(id)))

/**
 * Fetched, validated and flattened once per school per instance. The returned arrays
 * are shared across requests — callers only filter/map them, never mutate.
 */
const loadCourseData = memoizeAsyncByKey(async (school: School): Promise<FFCSToolData> => {
  const lists = await Promise.all(
    courseLists
      .filter(list => list.school === school)
      .map(async list => ({ ...list, data: rawCourseDataSchema.parse(await loadList(list.id)) }))
  )

  const allCourses: Course[] = []
  for (const { data, intake } of lists)
    for (const category of Object.values(data))
      for (const [courseKey, sessions] of Object.entries(category)) {
        const [codePart, ...titleRest] = courseKey.split(' - ')
        const code = (codePart ?? '').trim()
        const title = titleRest.join(' - ').trim()
        for (const session of sessions)
          allCourses.push({
            CODE: code,
            TITLE: title,
            TYPE: session.type ?? '',
            CREDITS: '',
            VENUE: session.venue ?? '',
            SLOT: session.slot ?? '',
            FACULTY: session.faculty ?? '',
            INTAKE: intake,
          })
      }

  // First occurrence of each (CODE, TITLE), in order — O(n) instead of findIndex's O(n²).
  const seen = new Set<string>()
  const uniqueCourses = allCourses.filter(course => {
    const key = `${course.CODE}\u0000${course.TITLE}`
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })

  return { allCourses, uniqueCourses }
})

export async function getCourseData(school: School = 'smec'): Promise<FFCSToolData> {
  return loadCourseData(school)
}
