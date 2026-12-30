import { lookup, listCoursePage } from './campus/course-page'
import { readCampusDocument, type CampusDocument } from './campus/documents'
import { withCampusLogin } from './campus/login'
import { lectureRows, timetableSections } from './campus/normalize'
import { readCampus } from './campus/store'
import type { Lecture } from './campus/types'
import { listVTOPSnapshots } from './vtop-snapshots'
import { inSession } from './vtop-session-id'

/** The sync caller can retain previous rows for ambiguous or unavailable courses. */
export function listVtopLectures(userId: string, signal?: AbortSignal) {
  return inSession(() =>
    withCampusLogin(userId, async login => {
      const timeout = AbortSignal.timeout(240000)
      const stop = signal ? AbortSignal.any([signal, timeout]) : timeout
      const [state, [timetable]] = await Promise.all([
        readCampus(userId),
        listVTOPSnapshots(userId, ['timetable']),
      ])
      const sections = timetableSections(timetable?.data)
      const lectures: Lecture[] = []
      const unresolved: string[] = []
      const catalog = await lookup(login, 'course-page', {}, stop)
      for (const course of state.courses) {
        stop.throwIfAborted()
        const page = await listCoursePage(login, catalog, course, sections.get(course.code), stop)
        if (!page) unresolved.push(course.code)
        else lectures.push(...lectureRows(course.code, page.result, new Date()))
      }
      return { lectures, unresolved }
    })
  )
}

export function readVtopDocument(userId: string, request: CampusDocument) {
  return inSession(() => readCampusDocument(userId, request))
}
