import { asRecord } from '@/lib/hub/guards'
import { prisma } from '@/lib/prisma'
import { listVTOPSnapshots } from '@/lib/vtop-snapshots'
import { listCoursePage, lookup, LoginRejected, matchesCourse } from './course-page'
import { withCampusLogin } from './login'
import { lectureRows, timetableSections } from './normalize'
import { readCampus } from './store'
import { dayMs, indiaDay } from './time'
import type { CampusState } from './types'

function rotation(state: CampusState, checked: Record<string, unknown>, today: string) {
  const courses = new Set(state.classes.map(c => c.course))
  const due = [...state.exams, ...state.deadlines.filter(d => !d.done)].filter(
    item => item.day >= today
  )
  const candidates = state.courses
    .filter(c => courses.has(c.code))
    .map(c => {
      const last = checked[c.code]
      const next = due
        .filter(item => item.course === c.code || item.course === c.title)
        .map(item => item.day)
        .sort()[0]
      return { course: c, last: typeof last === 'string' ? last : '', next: next ?? '9999-12-31' }
    })
  // Two a night at most, even across retries, and each course page once a week.
  const weekAgo = new Date(Date.parse(today) - 6 * dayMs).toISOString().slice(0, 10)
  const remaining = Math.max(0, 2 - candidates.filter(c => c.last === today).length)
  return candidates
    .filter(c => c.last < weekAgo)
    .sort((a, b) => a.last.localeCompare(b.last) || a.next.localeCompare(b.next))
    .slice(0, remaining)
}

export async function refreshLectures(userId: string, signal?: AbortSignal) {
  const timeout = AbortSignal.timeout(120_000)
  const stop = signal ? AbortSignal.any([signal, timeout]) : timeout
  return withCampusLogin(userId, async login => {
    const { claimedAt, errors } = login
    const [state, stored] = await Promise.all([
      readCampus(userId),
      listVTOPSnapshots(userId, ['lectures', 'timetable']),
    ])
    const previous = stored.find(s => s.command === 'lectures')
    const data = asRecord(asRecord(previous?.data)?.structured_data)
    const checked = Object.fromEntries(
      Object.entries(asRecord(data?.checked) ?? {}).filter(
        (entry): entry is [string, string] => typeof entry[1] === 'string'
      )
    )
    const sections = timetableSections(stored.find(s => s.command === 'timetable')?.data)
    const today = indiaDay(new Date())
    const picks = rotation(state, checked, today)
    if (!picks.length) return 'ok' as const
    let lectures = state.lectures.filter(l => state.classes.some(c => c.course === l.course))
    let failed = false
    let refreshed = false
    try {
      const catalog = await lookup(login, 'course-page', {}, stop)
      for (const { course } of picks) {
        const page = await listCoursePage(login, catalog, course, sections.get(course.code), stop)
        if (!page) {
          // No listing for this subject is common. An ambiguous selection is not safe to guess.
          if (
            catalog.step?.id === 'course' &&
            !catalog.step.options?.some(option => matchesCourse(option, course))
          )
            refreshed = true
          else failed = true
          checked[course.code] = today
          continue
        }
        const { result } = page
        const found = lectureRows(course.code, result, new Date())
        if (found.length) {
          lectures = lectures.filter(l => l.course !== course.code).concat(found)
          refreshed = true
        } else if (
          result.errorKind === 'not_found' ||
          result.step?.options?.length === 0 ||
          result.status === 'completed'
        ) {
          // An empty page or an older proxy that auto-selected a file has no rows to replace.
          refreshed = true
        } else failed = true
        checked[course.code] = today
      }
    } catch (error) {
      if (error instanceof LoginRejected) return 'link' as const
      failed = true
    }
    if (failed) errors.lectures = 'could not read every course page'
    else delete errors.lectures
    const update = prisma.campusSync.update({ where: { userId, claimedAt }, data: { errors } })
    if (!picks.some(p => checked[p.course.code] === today)) {
      await update
      return 'unavailable' as const
    }
    const payload = {
      command: 'lectures',
      title: 'lectures',
      summary: lectures.length + ' lectures',
      structured_data: { lectures, checked },
    }
    await prisma.$transaction([
      update,
      prisma.vTOPSnapshot.upsert({
        where: { userId_command: { userId, command: 'lectures' } },
        create: { userId, command: 'lectures', data: payload },
        update: { data: payload, fetchedAt: refreshed ? new Date() : previous?.fetchedAt },
      }),
    ])
    return failed ? ('unavailable' as const) : ('ok' as const)
  }).catch(() => 'unavailable' as const)
}
