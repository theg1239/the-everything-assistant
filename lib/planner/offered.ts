import * as z from 'zod'
import lists from '@/public/ffcs/lists.json'

export const courseLists = lists.lists
export const listedSemester = lists.semester

export function isListed(semester: string) {
  const asked = semester.toLowerCase()
  const season = /\b(fall|winter|summer)\b/.exec(asked)?.[0]
  const years = asked.match(/\b20\d\d\b/g)
  const [first] = listedSemester.match(/20\d\d/)!
  return (
    (!season || listedSemester.includes(season)) &&
    (!years || years.some(year => year === first || Number(year) === Number(first) + 1))
  )
}

export type Section = {
  faculty: string
  slot: string
  room: string
  lab?: { slot: string; room: string }
}
export type Offered = { code: string; title: string; labCode?: string; sections: Section[] }

const listSchema = z.record(
  z.string(),
  z.record(
    z.string(),
    z.array(z.object({ slot: z.string(), venue: z.string().optional(), faculty: z.string() }))
  )
)
type Row = { slot: string; room: string; faculty: string }

const isLab = (slot: string) => /^L\d/.test(slot)
export const personName = (name: string) =>
  name
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase()
    .replace(
      /(^|[\s.'-])(\p{L})/gu,
      (_, before: string, letter: string) => before + letter.toUpperCase()
    )

const inOtherHalf = (theory: string, lab: string) =>
  /1(?:\+|$)/.test(theory) !== Number(lab.match(/\d+/)![0]) <= 30

function withLabs(theory: Row[], labs: Row[]): Section[] {
  return theory.flatMap((section): Section[] => {
    const same = labs.filter(lab => lab.faculty === section.faculty)
    const other = same.filter(lab => inOtherHalf(section.slot, lab.slot))
    return (other.length ? other : same).map(lab => ({
      ...section,
      lab: { slot: lab.slot, room: lab.room },
    }))
  })
}

export function readOffered(list: unknown): Offered[] {
  const courses = new Map<string, { code: string; title: string; rows: Row[] }>()
  for (const group of Object.values(listSchema.parse(list)))
    for (const [name, rows] of Object.entries(group)) {
      const [code = '', ...rest] = name.split(' - ')
      const key = code.trim()
      const course = courses.get(key) ?? { code: key, title: rest.join(' - ').trim(), rows: [] }
      for (const { slot, venue = '', faculty } of rows) {
        const row = {
          slot: slot === 'NIL' ? '' : slot,
          room: venue === 'NIL' ? '' : venue.trim(),
          faculty: personName(faculty),
        }
        if (!course.rows.some(r => r.slot === row.slot && r.faculty === row.faculty))
          course.rows.push(row)
      }
      courses.set(key, course)
    }

  const paired = new Set<string>()
  const offered = [...courses.values()].map((course): Offered => {
    const { code, title, rows } = course
    const theory = rows.filter(row => !isLab(row.slot))
    const labs = rows.filter(row => isLab(row.slot))
    if (theory.length && labs.length) {
      const sections = withLabs(theory, labs)
      return { code, title, labCode: code, sections: sections.length ? sections : theory }
    }
    const lab = code.endsWith('L') ? courses.get(code.slice(0, -1) + 'P') : undefined
    const sections = lab ? withLabs(theory, lab.rows) : []
    if (lab && sections.length) {
      paired.add(lab.code)
      return { code, title, labCode: lab.code, sections }
    }
    return { code, title, sections: rows }
  })
  return offered
    .filter(course => course.sections.length && !paired.has(course.code))
    .sort((a, b) => a.title.localeCompare(b.title))
}
