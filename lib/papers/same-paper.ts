import { normalizeExamLabel } from './exam-names'
import { yearsHeld } from './held-in'
import type { Paper } from './search'

const SLOT = /\b[A-G]\d(?!\d)/i

function sitting({ courseCode, examType, title, metadata, year }: Paper) {
  const held = yearsHeld(year, metadata, title)
  if (!SLOT.test(metadata) || held.length !== 1) return null
  const words = metadata.toLowerCase().match(/[a-z\d]+/g)!
  return [courseCode, normalizeExamLabel(examType, title), held[0], ...words.toSorted()].join(' ')
}

export function oncePerSitting(papers: Paper[]) {
  const sittings = Map.groupBy(papers, sitting)
  sittings.delete(null)
  const extra = new Set<Paper>()
  for (const copies of sittings.values()) {
    const [best, ...others] = [...Map.groupBy(copies, ({ source }) => source).values()].sort(
      (a, b) =>
        b.filter(({ note }) => note).length - a.filter(({ note }) => note).length ||
        b.length - a.length
    )
    if (best) for (const copy of others.flat()) extra.add(copy)
  }
  return papers.filter(paper => !extra.has(paper))
}
