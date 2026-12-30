import { planHash, type SavedPlan } from './link'
import { courseLists, listedSemester, type Offered } from './offered'
import { anyHours, planWeeks, type Hours, type Pick } from './plan'
import { meetingsOf, weekdays, type Weekday } from './slots'

export type PlanRequest = {
  school?: string
  intake?: string
  courses: { course: string; faculty?: string[] }[]
  /** Hours of the day, 8 to 20. */
  from?: number
  until?: number
  daysOff?: Weekday[]
}

const plain = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()

function findCourse(offered: Offered[], wanted: string) {
  const query = plain(wanted)
  const words = query.split(' ')
  const code = query.replace(/ /g, '')
  const is = (test: (course: Offered) => boolean) => offered.find(test)
  return (
    is(c => plain(c.code) === code || plain(c.labCode ?? '') === code) ??
    is(c => plain(c.title) === query) ??
    offered
      .filter(c => {
        const title = plain(c.title).split(' ')
        return words.every(word => title.some(part => part.startsWith(word)))
      })
      .sort((a, b) => a.title.length - b.title.length)[0]
  )
}

/** Turns what a student asked for in chat into a plan they can open and change. */
export async function planFromRequest(
  { school, intake, courses, from, until, daysOff }: PlanRequest,
  load: (list: string) => Promise<Offered[]>
) {
  const lists = await Promise.all(
    courseLists
      .filter(list => (!school || list.school === school) && (!intake || list.intake === intake))
      .map(async ({ id }) => ({ id, offered: await load(id) }))
  )
  // Students rarely say which list is theirs, so use the one that knows the most of their courses.
  const matched = lists.map(({ id, offered }) => ({
    id,
    found: courses.map(({ course }) => findCourse(offered, course)),
  }))
  const count = (found: (Offered | undefined)[]) => found.filter(Boolean).length
  const best = matched.sort((a, b) => count(b.found) - count(a.found))[0]
  if (!best || !count(best.found))
    return {
      success: false as const,
      semester: listedSemester,
      message: 'None of these courses are in the current section lists for that school and intake.',
    }

  const picks = new Map<string, Pick>()
  for (const [i, course] of best.found.entries()) {
    if (!course || picks.has(course.code)) continue
    const names = [...new Set(course.sections.map(section => section.faculty))]
    const faculty = (courses[i]!.faculty ?? []).flatMap(wanted => {
      const words = plain(wanted).split(' ')
      return names.filter(name => {
        const parts = plain(name).split(' ')
        return words.every(word => parts.some(part => part.startsWith(word)))
      })
    })
    picks.set(course.code, { ...course, faculty: [...new Set(faculty)], slots: [], labs: [] })
  }
  const hours: Hours = {
    from: (from ?? 0) * 60 || anyHours.from,
    until: (until ?? 0) * 60 || anyHours.until,
    off: (daysOff ?? []).map(day => weekdays.indexOf(day)),
  }
  const { weeks, more, problem } = planWeeks([...picks.values()], hours)
  const saved: SavedPlan = {
    list: best.id,
    courses: [...picks.values()].map(({ code, faculty }) => ({
      code,
      list: best.id,
      faculty,
      slots: [],
      labs: [],
    })),
    hours,
  }
  const { school: listSchool, intake: listIntake } = courseLists.find(({ id }) => id === best.id)!
  return {
    success: true as const,
    semester: listedSemester,
    sections: `${listSchool.toUpperCase()}, ${listIntake}`,
    fits: weeks.length,
    more,
    problem: problem?.text,
    notListed: courses.flatMap(({ course }, i) => (best.found[i] ? [] : [course])),
    timetable: weeks[0]?.courses.map(({ code, sections: [first, ...others] }) => ({
      code,
      title: picks.get(code)!.title,
      faculty: first!.faculty,
      slot: first!.slot,
      room: first!.room,
      lab: first!.lab,
      others: others.slice(0, 5).map(section => section.faculty),
      times: [first!.slot, first!.lab?.slot ?? '']
        .flatMap(meetingsOf)
        .map(
          m =>
            `${weekdays[m.day]} ${Math.floor(m.start / 60)}:${String(m.start % 60).padStart(2, '0')}`
        ),
    })),
    planner: '/planner#' + planHash(saved),
  }
}
