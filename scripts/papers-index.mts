import { writeFile } from 'node:fs/promises'
import { COURSE_MAP } from '../lib/course-map'
import { describePapers } from '../lib/papers/course-page'
import { searchPapers } from '../lib/papers/search'

const codes = Object.keys(COURSE_MAP)
const held: Record<string, [count: number, added?: string]> = {}
const unsure: string[] = []

await Promise.all(
  Array.from({ length: 3 }, async () => {
    for (let code = codes.pop(); code; code = codes.pop()) {
      const { papers, unavailable } = await searchPapers(code)
      if (unavailable.some(name => name !== 'Archive')) unsure.push(code)
      const { count, added } = describePapers(papers)
      if (papers.length) held[code] = added ? [count, added] : [count]
    }
  })
)

if (unsure.length > 20) throw new Error(`${unsure.length} courses could not be checked`)
const lines = Object.keys(COURSE_MAP)
  .filter(code => held[code])
  .map(code => `  ${JSON.stringify(code)}: ${JSON.stringify(held[code])}`)
await writeFile(
  new URL('../lib/papers/courses.json', import.meta.url),
  `{\n${lines.join(',\n')}\n}\n`
)
console.log(`${lines.length} courses have papers. not checked: ${unsure.join(' ') || 'none'}`)
process.exit()
