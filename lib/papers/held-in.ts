import { indiaDay } from '../campus/time'

const OLDEST = 2008

function possible(years: Iterable<string>) {
  const newest = Number(indiaDay(new Date()).slice(0, 4))
  return [...new Set(years)].filter(year => Number(year) >= OLDEST && Number(year) <= newest)
}

export function yearsHeld(...labels: (string | undefined)[]) {
  const text = labels.filter(Boolean).join(' ')
  const session = /\b(20\d\d)\s*[-–/]\s*(?:20)?(\d\d)\b/.exec(text)
  const first = Number(session?.[1])
  if (!session || Number(session[2]) !== (first + 1) % 100)
    return possible(text.match(/(?<![A-Za-z\d])20\d\d(?!\d)/g) ?? [])
  if (/\bfall\b/i.test(text)) return possible([String(first)])
  if (/\b(?:winter|summer)\b/i.test(text)) return possible([String(first + 1)])
  return possible([String(first), String(first + 1)])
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
