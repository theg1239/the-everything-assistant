import { prisma } from '@/lib/prisma'
import { listVTOPSnapshots } from '@/lib/vtop-snapshots'
import { choice, listCoursePage, lookup, matchesCourse, sameTitle } from './course-page'
import { documentText } from './document-text'
import { withCampusLogin, type Login } from './login'
import { timetableSections } from './normalize'
import { readCampus } from './store'
import { dayMs } from './time'
import type { Course } from './types'

export type CampusDocument = {
  kind: 'assignment' | 'syllabus' | 'lecture'
  course: string
  /** The deadline id, course code for a syllabus, or exact lecture topic. */
  id: string
}

async function downloadDocument(
  login: Login,
  request: CampusDocument,
  course: Course,
  title: string,
  signal: AbortSignal
) {
  const command =
    request.kind === 'lecture' ? 'course-page' : request.kind === 'assignment' ? 'da' : 'syllabus'
  let result = await lookup(login, command, {}, signal)
  let flags: Record<string, string> = {}
  if (command === 'course-page') {
    const [timetable] = await listVTOPSnapshots(login.userId, ['timetable'])
    const page = await listCoursePage(
      login,
      result,
      course,
      timetableSections(timetable?.data).get(course.code),
      signal
    )
    if (!page) return null
    result = page.result
    flags = page.flags
  } else if (result.step?.id === 'course') {
    const index = choice(result, 'course', option => matchesCourse(option, course))
    if (!index) return null
    flags.course = index
    result = await lookup(login, command, flags, signal, command !== 'syllabus')
  }
  if (!result.files?.length && command !== 'syllabus') {
    const step = command === 'da' ? 'assignment' : 'materials'
    const index = choice(result, step, option => sameTitle(option, title))
    if (!index) return null
    result = await lookup(login, command, { ...flags, [step]: index }, signal, false)
  }
  // Older proxies auto-select when there is just one choice.
  return result.success && result.status === 'completed' ? (result.files?.[0] ?? null) : null
}

export async function readCampusDocument(
  userId: string,
  request: CampusDocument
): Promise<string | null> {
  if (
    !['assignment', 'lecture', 'syllabus'].includes(request.kind) ||
    !request.course.trim() ||
    !request.id.trim() ||
    request.course.length > 180 ||
    request.id.length > 512
  )
    return null
  try {
    const result = await withCampusLogin(userId, async login => {
      const state = await readCampus(userId)
      const course = state.courses.find(
        c => c.code === request.course || c.title === request.course
      )
      const assignment = state.deadlines.find(
        d =>
          d.id === request.id &&
          (d.course === request.course || d.course === course?.title || d.course === course?.code)
      )
      const lecture = state.lectures.find(l => l.course === course?.code && l.topic === request.id)
      if (
        (request.kind === 'assignment' && !assignment) ||
        (request.kind === 'lecture' && !lecture) ||
        (request.kind === 'syllabus' && (!course || course.code !== request.id))
      )
        return null
      const target = course ?? {
        code: request.course,
        title: request.course,
        marks: [],
        attendance: null,
        faculty: null,
      }
      const key = JSON.stringify([
        login.credentials.username,
        request.kind,
        request.course,
        request.id,
        lecture?.day,
        assignment?.day,
      ])
      const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key))
      const command =
        'document:' +
        Array.from(new Uint8Array(digest), v => v.toString(16).padStart(2, '0')).join('')
      const [saved] = await listVTOPSnapshots(userId, [command])
      if (saved && +saved.fetchedAt > Date.now() - 7 * dayMs && typeof saved.data === 'string')
        return { text: saved.data }
      const stop = AbortSignal.timeout(120_000)
      const file = await downloadDocument(
        login,
        request,
        target,
        assignment?.title ?? request.id,
        stop
      )
      if (!file) return null
      const text = await documentText(file, stop)
      if (!text) return null
      await prisma.$transaction([
        prisma.campusSync.update({
          where: { userId, claimedAt: login.claimedAt },
          data: { updatedAt: new Date() },
        }),
        prisma.vTOPSnapshot.upsert({
          where: { userId_command: { userId, command } },
          create: { userId, command, data: text },
          update: { data: text, fetchedAt: new Date() },
        }),
        prisma.vTOPSnapshot.deleteMany({
          where: {
            userId,
            command: { startsWith: 'document:' },
            fetchedAt: { lt: new Date(Date.now() - 7 * dayMs) },
          },
        }),
      ])
      return { text }
    })
    return result && typeof result === 'object' ? result.text : null
  } catch {
    return null
  }
}
