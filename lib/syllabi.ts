import * as z from 'zod'
import { fetchAsset, memoizeAsync } from './static-data'

const syllabusSchema = z.object({ code: z.string(), title: z.string(), file: z.string() })

export type Syllabus = z.infer<typeof syllabusSchema>

export const loadSyllabi = memoizeAsync(async () => {
  const response = await fetchAsset('/syllabi.json')
  if (!response.ok) throw new Error(`Could not load syllabi.json (${response.status})`)
  return z.array(syllabusSchema).parse(await response.json())
})
