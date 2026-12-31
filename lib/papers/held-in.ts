export function yearsHeld(...labels: (string | undefined)[]) {
  const text = labels.filter(Boolean).join(' ')
  const session = /\b(20\d\d)\s*[-–/]\s*(?:20)?(\d\d)\b/.exec(text)
  const first = Number(session?.[1])
  if (!session || Number(session[2]) !== (first + 1) % 100)
    return [...new Set(text.match(/20\d\d/g))]
  if (/\bfall\b/i.test(text)) return [String(first)]
  if (/\b(?:winter|summer)\b/i.test(text)) return [String(first + 1)]
  return [String(first), String(first + 1)]
}

type Held = { year: string; title: string; metadata: string }
type Wanted = { year?: string; lastYear?: string; term?: string }
const terms = ['fall', 'winter', 'summer']

export function heldWithin(paper: Held, { year, lastYear = year, term }: Wanted) {
  const label = [paper.title, paper.metadata].join(' ').toLowerCase()
  const named = terms.filter(name => new RegExp(`\\b${name}\\b`).test(label))
  if (term && named.length && !named.includes(term)) return false
  if (!year || !lastYear) return true
  return yearsHeld(paper.year, label).some(held => year <= held && held <= lastYear)
}

export const heldIn = (year: string, ...labels: (string | undefined)[]) =>
  yearsHeld(...labels).includes(year)

export function paperKinds(papers: (Held & { examType: string })[]) {
  const kinds = Map.groupBy(papers, ({ year, title, metadata, examType }) =>
    [
      yearsHeld(year, title, metadata).join(' or ') || 'year unknown',
      examType || 'exam unknown',
    ].join(' ')
  )
  return [...kinds]
    .map(([kind, { length }]) => `${kind}: ${length}`)
    .sort()
    .reverse()
}
