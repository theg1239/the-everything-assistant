import { pickOption } from './decisions'
import type { Course } from './campus/types'
import type { VtopOption } from './vtop-schema'
import type { Intent } from './vtop-contract'

const normal = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
const initials = (s: string) =>
  normal(s)
    .split(' ')
    .filter(w => !['and', 'of', 'the'].includes(w))
    .map(w => w[0])
    .join('')
export const identity = (o: VtopOption) =>
  JSON.stringify([o.label, o.description ?? '', Object.entries(o.values ?? {}).sort()])
export function cell(option: VtopOption, name: string) {
  return Object.entries(option.values ?? {}).find(([k]) => normal(k) === name)?.[1] ?? ''
}

export function courseMatch(courses: Course[], query: string) {
  const matches = courses.filter(c =>
    [normal(c.code), normal(c.title), initials(c.title)].includes(normal(query))
  )
  return matches.length === 1 ? matches[0] : undefined
}

const stems = (s: string) =>
  normal(s)
    .split(' ')
    .filter(w => w.length > 2 && !/^(?:and|for|the|lab|theory|course|introduction)$/.test(w))
    .map(w => w.slice(0, 4))

export function couldBeTheirs(courses: Course[], query: string) {
  const wanted = new Set(stems(query))
  if (!courses.length || !wanted.size || courseMatch(courses, query)) return true
  const words = normal(query).split(' ')
  return courses.some(
    c => words.includes(initials(c.title)) || stems(c.title).some(stem => wanted.has(stem))
  )
}

export async function resolveOptions(
  field: string,
  options: VtopOption[],
  input: Intent,
  courses: Course[],
  request: string,
  signal?: AbortSignal,
  pick = pickOption,
  slots?: Map<string, Set<string>>
) {
  const course = 'course' in input && input.course ? courseMatch(courses, input.course) : undefined
  const topic = 'topic' in input ? input.topic : undefined
  const query =
    field === 'semester' && 'semester' in input
      ? input.semester
      : field === 'course' && 'course' in input
        ? input.course
        : field === 'faculty'
          ? ('faculty' in input && input.faculty) || course?.faculty
          : field === 'category' && 'category' in input
            ? input.category
            : topic
  if (field === 'semester' && query === 'previous')
    return options.length >= 2 ? options.slice(-2, -1) : []
  if (field === 'semester' && query === 'list') return []
  let candidates = options
  if (field === 'faculty' && course && !('faculty' in input && input.faculty)) {
    const enrolled = slots?.get(course.code)
    if (enrolled && options.some(o => cell(o, 'slot')))
      candidates = options.filter(o =>
        cell(o, 'slot')
          .toUpperCase()
          .split(/[+, ]+/)
          .some(s => enrolled.has(s))
      )
    if (!candidates.length) return []
  }
  if (
    field === 'materials' &&
    'kind' in input &&
    (input.kind === 'materials' || input.kind === 'archive')
  ) {
    if (input.module)
      candidates = options.filter(o => Number(cell(o, 'module').match(/\d+/)?.[0]) === input.module)
    if (!topic || /^(slides?|ppts?|notes?|materials?)$/i.test(topic)) {
      if (input.module || input.all) return candidates
      return candidates.length === 1 ? candidates : []
    }
  }
  if (!query) return candidates.length === 1 ? candidates : []
  const q = normal(query)
  if (!q) return []
  const targets = [q]
  if (field === 'course' && course) targets.push(normal(course.code), normal(course.title))
  const exact = candidates.filter(o =>
    [o.label, ...Object.values(o.values ?? {})].some(v => targets.includes(normal(v)))
  )
  if (exact.length) return exact.length === 1 || field === 'materials' ? exact : []
  const matches = candidates.filter(o => {
    const title = cell(o, 'course name') || cell(o, 'course title') || o.label
    return (
      (field === 'course' && initials(title) === q) ||
      (' ' + normal(o.label) + ' ').includes(' ' + q + ' ')
    )
  })
  if (matches.length) return matches.length === 1 || field === 'materials' ? matches : []
  if (!request || !candidates.length || candidates.length > 24) return []
  const choice = await pick({
    request,
    subject: field,
    options: candidates.map(({ id, label, description }) => ({ id, label, description })),
    abortSignal: signal,
  })
  return choice.status === 'picked' ? candidates.filter(o => o.id === choice.id) : []
}

export function rankOptions(field: string, options: VtopOption[], input: Intent) {
  const query =
    field === 'course' && 'course' in input
      ? input.course
      : field === 'semester' && 'semester' in input
        ? input.semester
        : field === 'faculty' && 'faculty' in input
          ? input.faculty
          : 'topic' in input
            ? input.topic
            : undefined
  if (!query) return options
  const words = normal(query).split(' ')
  const score = (option: VtopOption) => {
    const title = normal(option.label)
    return words.filter(word => title.includes(word)).length
  }
  return [...options].sort((a, b) => score(b) - score(a))
}
