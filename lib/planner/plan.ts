import type { Section } from './offered'
import { busyBits, meetingsOf, type Meeting } from './slots'

export type Pick = {
  code: string
  title: string
  labCode?: string
  sections: Section[]
  faculty: string[]
  slots: string[]
  labs: string[]
}
export type Hours = { from: number; until: number; off: number[] }
export const anyHours: Hours = { from: 8 * 60, until: 20 * 60, off: [] }

export type Placed = {
  code: string
  sections: Section[]
  meetings: (Meeting & { lab: boolean })[]
}
export type Week = { key: string; courses: Placed[]; days: number; gaps: number }
export type Plan = { weeks: Week[]; more: boolean; problem?: { text: string; codes: string[] } }

type Layout = { key: string; bits: bigint; cost: number; placed: Placed }

const limit = 2000
const maxSteps = 150_000

const rank = (pick: Pick, faculty: string) => {
  const at = pick.faculty.indexOf(faculty)
  return at < 0 ? pick.faculty.length : at
}

function fits({ start, end, day }: Meeting, hours: Hours) {
  return start >= hours.from && end <= hours.until && !hours.off.includes(day)
}

function layoutsOf(pick: Pick, hours: Hours): Layout[] {
  const layouts = new Map<string, Layout>()
  for (const section of pick.sections) {
    if (pick.slots.length && !pick.slots.includes(section.slot)) continue
    if (pick.labs.length && section.lab && !pick.labs.includes(section.lab.slot)) continue
    const key = section.slot + '|' + (section.lab?.slot ?? '')
    const known = layouts.get(key)
    if (known) {
      known.placed.sections.push(section)
      known.cost = Math.min(known.cost, rank(pick, section.faculty))
      continue
    }
    const theory = meetingsOf(section.slot)
    const lab = section.lab ? meetingsOf(section.lab.slot) : []
    const meetings = [...theory, ...lab]
    if (!meetings.every(m => fits(m, hours)) || busyBits(theory) & busyBits(lab)) continue
    layouts.set(key, {
      key: pick.code + ':' + key,
      bits: busyBits(meetings),
      cost: rank(pick, section.faculty),
      placed: {
        code: pick.code,
        sections: [section],
        meetings: [
          ...theory.map(m => ({ ...m, lab: /^L\d/.test(m.slot) })),
          ...lab.map(m => ({ ...m, lab: true })),
        ],
      },
    })
  }
  for (const { placed } of layouts.values())
    placed.sections.sort((a, b) => rank(pick, a.faculty) - rank(pick, b.faculty))
  return [...layouts.values()].sort((a, b) => a.cost - b.cost)
}

function weekOf(layouts: Layout[], order: string[]): Week & { cost: number } {
  const courses = layouts
    .map(layout => layout.placed)
    .sort((a, b) => order.indexOf(a.code) - order.indexOf(b.code))
  const meetings = courses
    .flatMap(course => course.meetings)
    .sort((a, b) => a.day - b.day || a.start - b.start)
  let gaps = 0
  for (const [i, meeting] of meetings.entries()) {
    const before = meetings[i - 1]
    if (before?.day === meeting.day) gaps += Math.max(0, meeting.start - before.end - 10)
  }
  return {
    key: layouts.map(layout => layout.key).join(),
    courses,
    days: new Set(meetings.map(m => m.day)).size,
    gaps,
    cost: layouts.reduce((sum, layout) => sum + layout.cost, 0),
  }
}

function combine(choices: Layout[][], max: number) {
  const found: Layout[][] = []
  const order = [...choices].sort((a, b) => a.length - b.length)
  let steps = 0
  function place(at: number, busy: bigint, chosen: Layout[]) {
    if (at === order.length) {
      found.push(chosen)
      return
    }
    for (const layout of order[at]!) {
      if (found.length >= max || ++steps > maxSteps) return
      if (!(busy & layout.bits)) place(at + 1, busy | layout.bits, [...chosen, layout])
    }
  }
  place(0, 0n, [])
  return { found, more: found.length >= max || steps > maxSteps }
}

const freely = (pick: Pick) => layoutsOf({ ...pick, slots: [], labs: [] }, anyHours)

function problemOf(picks: Pick[], choices: Layout[][], hours: Hours): Plan['problem'] {
  const none = picks.filter((_, i) => !choices[i]!.length)
  if (none.length) {
    const [pick] = none
    const anyTime = layoutsOf(pick!, anyHours).length > 0
    return {
      text: anyTime
        ? `${pick!.title} has nothing in the hours and days you left open.`
        : `${pick!.title} has no section with those choices.`,
      codes: [pick!.code],
    }
  }
  for (let i = 0; i < picks.length; i++)
    for (let j = i + 1; j < picks.length; j++)
      if (!combine([choices[i]!, choices[j]!], 1).found.length)
        return {
          text: `${picks[i]!.title} and ${picks[j]!.title} ${
            combine([freely(picks[i]!), freely(picks[j]!)], 1).found.length
              ? 'clash with these hours or choices.'
              : 'always clash.'
          }`,
          codes: [picks[i]!.code, picks[j]!.code],
        }
  const without = picks.filter(
    (_, i) =>
      combine(
        choices.filter((_, j) => j !== i),
        1
      ).found.length > 0
  )
  return {
    text: without.length
      ? `these do not all fit. it works without ${without
          .slice(0, 3)
          .map(pick => pick.title)
          .join(' or ')}.`
      : hours === anyHours
        ? 'these do not all fit together.'
        : 'these do not all fit in the hours and days you left open.',
    codes: without.map(pick => pick.code),
  }
}

export function openChoices(picks: Pick[], hours: Hours, code: string) {
  const open = new Set<string>()
  const faculty = new Set<string>()
  const at = picks.findIndex(pick => pick.code === code)
  if (at < 0) return { open, faculty }
  const others = picks.filter((_, i) => i !== at).map(pick => layoutsOf(pick, hours))
  for (const layout of layoutsOf({ ...picks[at]!, slots: [], labs: [] }, hours)) {
    const { sections } = layout.placed
    const { slot, lab } = sections[0]!
    const known = open.has(slot) && (!lab || open.has(lab.slot))
    if (known && sections.every(section => faculty.has(section.faculty))) continue
    if (!combine([[layout], ...others], 1).found.length) continue
    open.add(slot)
    if (lab) open.add(lab.slot)
    for (const section of sections) faculty.add(section.faculty)
  }
  return { open, faculty }
}

export function planWeeks(picks: Pick[], hours: Hours): Plan {
  if (!picks.length) return { weeks: [], more: false }
  const choices = picks.map(pick => layoutsOf(pick, hours))
  if (!choices.every(choice => choice.length))
    return { weeks: [], more: false, problem: problemOf(picks, choices, hours) }
  const wanted = choices.map((choice, i) => {
    const liked = choice.filter(layout => layout.cost < picks[i]!.faculty.length)
    return liked.length ? liked : choice
  })
  const first = combine(wanted, limit)
  const rest = combine(choices, limit)
  const more = rest.more
  const found = [
    ...new Map(
      [...first.found, ...rest.found].map(layouts => [
        layouts
          .map(l => l.key)
          .sort()
          .join(),
        layouts,
      ])
    ).values(),
  ]
  if (!found.length) return { weeks: [], more: false, problem: problemOf(picks, choices, hours) }
  const order = picks.map(pick => pick.code)
  return {
    weeks: found
      .map(layouts => weekOf(layouts, order))
      .sort((a, b) => a.cost - b.cost || a.days - b.days || a.gaps - b.gaps),
    more,
  }
}
