import { callVtopProxy, type VtopOption, type VtopProxyResult } from '@/lib/vtop-proxy'
import { classifyVtopFailure } from '@/lib/vtop-errors'
import { pauseLogin, type Login } from './login'
import type { Course } from './types'

export class LoginRejected extends Error {}

export async function lookup(
  login: Login,
  command: 'course-page' | 'da' | 'syllabus',
  flags: Record<string, string>,
  signal: AbortSignal,
  listing = true
) {
  const body = { ...login.credentials, command, flags, listing }
  const result = await callVtopProxy('/vtop', body, { signal })
  if (classifyVtopFailure(result) === 'auth_rejected') {
    await pauseLogin(login)
    throw new LoginRejected()
  }
  if (!result.success && result.errorKind !== 'not_found') throw new Error('lookup unavailable')
  return result
}

const clean = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '')
function field(option: VtopOption, name: RegExp) {
  return Object.entries(option.values ?? {}).find(([k]) => name.test(k))?.[1]
}

export function choice(
  result: VtopProxyResult,
  step: string,
  matches: (opt: VtopOption) => boolean
) {
  const options = result.step?.options?.filter(matches)
  const id = options?.[0]?.id
  if (result.step?.id !== step || options?.length !== 1 || !id || !/^[1-9]\d{0,3}$/.test(id))
    return null
  return id
}

export function matchesCourse(option: VtopOption, course: Pick<Course, 'code' | 'title'>) {
  const code =
    field(option, /^course code$/i) ?? option.label.match(/\b[A-Z]{2,6}\d{3,4}[A-Z]?\b/i)?.[0]
  if (code && clean(course.code) !== clean(course.title)) return clean(code) === clean(course.code)
  return (
    (code && clean(code) === clean(course.code)) ||
    clean(option.label) === clean(course.title) ||
    clean(field(option, /^course (?:name|title)$/i) ?? '') === clean(course.title)
  )
}

export function sameTitle(option: VtopOption, title: string) {
  return clean(option.label) === clean(title)
}

export async function listCoursePage(
  login: Login,
  catalog: VtopProxyResult,
  course: Course,
  slots: Set<string> | undefined,
  signal: AbortSignal
) {
  let result = catalog
  const flags: Record<string, string> = {}
  if (result.step?.id === 'course') {
    const index = choice(result, 'course', option => matchesCourse(option, course))
    if (!index) return null
    flags.course = index
    result = await lookup(login, 'course-page', flags, signal)
  }
  if (result.step?.id === 'faculty') {
    const index = choice(result, 'faculty', option => {
      const name = field(option, /^(?:faculty(?: name)?|name)$/i) ?? option.label
      const slot = field(option, /^slot$/i)
      if (
        slot &&
        slots &&
        !slot
          .toUpperCase()
          .split(/[+, ]+/)
          .some(s => slots.has(s))
      )
        return false
      if (course.faculty) return clean(name) === clean(course.faculty)
      return !!(slot && slots) || result.step?.options?.length === 1
    })
    if (!index) return null
    flags.faculty = index
    result = await lookup(login, 'course-page', flags, signal)
  }
  return { result, flags }
}
