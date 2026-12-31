import { writeFile } from 'node:fs/promises'
import { COURSE_MAP } from '../lib/course-map'
import { yearsHeld } from '../lib/papers/held-in'
import { searchPapers } from '../lib/papers/search'

const codes = Object.keys(COURSE_MAP)
const held: Record<string, number[]> = {}
const unsure: string[] = []

await Promise.all(
  Array.from({ length: 3 }, async () => {
    for (let code = codes.pop(); code; code = codes.pop()) {
      const { papers, unavailable } = await searchPapers(code)
      if (unavailable.some(name => name !== 'Archive')) unsure.push(code)
      const years = papers
        .flatMap(paper => yearsHeld(paper.year, paper.metadata, paper.title))
        .map(Number)
      if (papers.length)
        held[code] = years.length
          ? [papers.length, Math.min(...years), Math.max(...years)]
          : [papers.length]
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
