import { descriptions } from './tool-descriptions'
import { evaluate } from './answers/formula'
import { tool, type Tool, type ToolExecutionOptions } from 'ai'
import { searchTool, extractTool } from '@parallel-web/ai-sdk-tools'
import * as z from 'zod'
import { searchPapers } from './papers/search'
import { heldWithin, paperKinds } from './papers/held-in'
import { breakNames, countDays } from './data/academic-calendar'
import { EXAM_TYPES, examName, isPractice } from './scrapers/exam-type'
import { scrapePlacementInfo } from './scrapers/placement-scraper'
import { getMessMenu, formatMenuItems, organizeMenuByMealType } from './scrapers/mess-menu-scraper'
import {
  MAX_COURSE_SEARCH_LIMIT,
  getCourseByCode,
  isCourseCodeFormat,
  normalizeCourseCode,
  searchCourseCatalog,
} from './course-map'
import { getCourseData, loadOffered, School } from './ffcs-tool'
import { courseLists, listedSemester } from './planner/offered'
import { planFromRequest } from './planner/request'
import { weekdays } from './planner/slots'
import { createKnowledgeTools } from './knowledge-tools'
import { createMemoryTool } from './memory/memory-tools'
import { submitFeedback } from './feedback'
import { feedbackRequestSchema } from '@/types/api/feedback'
import { vtopTools } from './vtop-tool'
import { createMusicPlayerTool, type MusicPlayerToolState } from './music-player-tool'
import { memoizeAsync, fetchAsset } from './static-data'
import { loadSyllabi } from './syllabi'
import { syllabusUrl } from './output-url'
import type {
  FacultyCourseRecord,
  FacultyResultEntry,
  FacultySchoolRecord,
  JsonValue,
} from '@/types/tools'

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const readString = (value: unknown): string | undefined =>
  typeof value === 'string' ? value : undefined

const getErrorMessage = (error: unknown): string | undefined =>
  isRecord(error) ? readString(error.message) : undefined

const jsonValueSchema: z.ZodType<JsonValue> = z.lazy(() =>
  z.union([
    z.string(),
    z.number(),
    z.boolean(),
    z.null(),
    z.array(jsonValueSchema),
    z.record(z.string(), jsonValueSchema),
  ])
)

const deriveSchoolAcronym = (name: string): string => {
  const match = name.match(/\(([^)]+)\)/)
  if (match && match[1]) {
    return match[1].toLowerCase()
  }
  return name.toLowerCase()
}

const facultyCourseSchema = z.object({
  code: z.string().optional(),
  title: z.string().optional(),
  slot: z.string().optional(),
  venue: z.string().optional(),
  type: z.string().optional(),
})

const facultyMemberSchema = z
  .object({
    name: z.string().optional(),
    department: z.string().optional(),
    designation: z.string().optional(),
    email: z.string().optional(),
    phone: z.string().optional(),
    slot: z.string().optional(),
    room: z.string().optional(),
    profile_url: z.string().optional(),
    profileUrl: z.string().optional(),
    image_url: z.string().optional(),
    image: z.string().optional(),
    courses: z.array(facultyCourseSchema).optional(),
  })
  .catchall(jsonValueSchema)

const facultyDepartmentSchema = z.object({
  name: z.string().optional(),
  department: z.string().optional(),
  url: z.string().optional(),
  faculty: z.array(facultyMemberSchema).optional(),
})

const facultySchoolSchema = z.object({
  school: z.string().optional(),
  departments: z.array(facultyDepartmentSchema).optional(),
})

const facultyDataSchema: z.ZodType<FacultySchoolRecord[]> = z.array(facultySchoolSchema)

type FacultyData = z.infer<typeof facultyDataSchema>

const debugLog = (...args: unknown[]) => {
  if (process.env.CHAT_DEBUG === 'true') console.debug(...args)
}

const loadFacultyData = memoizeAsync(async (): Promise<FacultyData> => {
  const res = await fetchAsset('/faculty.json')
  if (!res.ok) throw new Error('Could not load faculty.json')
  return facultyDataSchema.parse(await res.json())
})

type VITToolsOptions = {
  webEnabled?: boolean
  features?: { webSearch: boolean; music: boolean }
  channel?: 'web' | 'guest' | 'hub' | string
  sessionUser?: { name?: string | null; email?: string | null; isGuest?: boolean }
  musicPlayerState?: MusicPlayerToolState | null
}

const SCHOOL_VALUES = [
  'smec',
  'score',
  'scope',
  'sbst',
  'sce',
  'scheme',
  'select',
  'sense',
  'shine',
] as const satisfies School[]

const toSchool = (value: string): School | null => {
  const normalized = value.toLowerCase()
  return SCHOOL_VALUES.find(school => school === normalized) ?? null
}

const nameWords = (name: string) =>
  (name.toLowerCase().match(/[a-z]+/g) ?? []).filter(
    word => !['dr', 'prof', 'mr', 'mrs', 'ms'].includes(word)
  )

const containsText = (haystack: string | undefined, needle: string): boolean =>
  needle.length > 0 && (haystack ?? '').toLowerCase().includes(needle)

const facultyJoinKey = (name: string | undefined) =>
  (name ?? '')
    .replace(/^Dr\.?\s*|\s+/g, '')
    .toLowerCase()
    .trim()

type FfcsCourse = Awaited<ReturnType<typeof getCourseData>>['allCourses'][number]

function coursesTaughtBy(
  facultyName: string,
  allCourses: FfcsCourse[],
  courseFilter: string | null
): FacultyCourseRecord[] {
  const key = facultyJoinKey(facultyName)
  if (!key) return []
  return allCourses
    .filter(course => {
      const courseKey = facultyJoinKey(course.FACULTY)
      const sameFaculty =
        courseKey.length > 0 && (courseKey.includes(key) || key.includes(courseKey))
      return (
        sameFaculty &&
        (!courseFilter ||
          containsText(course.TITLE, courseFilter) ||
          containsText(course.CODE, courseFilter))
      )
    })
    .map(course => ({
      code: course.CODE,
      title: course.TITLE,
      slot: course.SLOT,
      type: course.TYPE,
      venue: course.VENUE,
    }))
}

const SYLLABUS_MATCH_LIMIT = 10

async function readWithLimit<T>(parent: AbortSignal | undefined, read: (signal: AbortSignal) => T) {
  parent?.throwIfAborted()
  const controller = new AbortController()
  const signal = parent ? AbortSignal.any([parent, controller.signal]) : controller.signal
  const timer = setTimeout(() => controller.abort(), 20_000)
  const stopped = Promise.withResolvers<null>()
  const stop = () => stopped.resolve(null)
  signal.addEventListener('abort', stop)
  try {
    const result = await Promise.race([read(signal), stopped.promise])
    parent?.throwIfAborted()
    return result
  } finally {
    clearTimeout(timer)
    signal.removeEventListener('abort', stop)
  }
}

function limitedLookup<I, O>(lookup: Tool<I, O>) {
  return {
    ...lookup,
    execute: async (input: I, options: ToolExecutionOptions<unknown>) => {
      const result = await readWithLimit(options.abortSignal, abortSignal =>
        lookup.execute!(input, { ...options, abortSignal })
      )
      return result ?? { success: false, message: 'lookup timed out' }
    },
  }
}

const dayRange = z.object({ from: z.iso.date(), to: z.iso.date() })

export function createVITTools(userId: string, options: VITToolsOptions = {}) {
  const sessionUser = options.sessionUser

  const webTools =
    options.features?.webSearch !== false &&
    (options.webEnabled ?? Boolean(process.env.PARALLEL_API_KEY?.trim()))
      ? {
          webSearch: limitedLookup(
            tool({
              execute: searchTool.execute!,
              description: descriptions.webSearch.description,
              inputSchema: z.object({
                search_queries: z
                  .array(z.string())
                  .min(1)
                  .max(3)
                  .describe(descriptions.webSearch.search_queries),
                objective: z.string().nullish().describe(descriptions.webSearch.objective),
                mode: z
                  .enum(['turbo', 'fast', 'basic', 'advanced'])
                  .nullable()
                  .default('advanced')
                  .describe(descriptions.webSearch.mode),
              }),
            })
          ),
          webExtract: tool({
            execute: async ({ urls, objective }, options) => {
              const pages = await Promise.all(
                [...new Set(urls)].map(async url => {
                  try {
                    const page = await readWithLimit(options.abortSignal, abortSignal =>
                      extractTool.execute!({ urls: [url], objective }, { ...options, abortSignal })
                    )
                    if (page && 'results' in page && page.results.length) return page.results
                  } catch {
                    options.abortSignal?.throwIfAborted()
                  }
                  return []
                })
              )
              const results = pages.flat()
              const missed = pages.filter(page => !page.length).length
              return {
                results,
                ...(missed && {
                  message: `${missed} ${missed === 1 ? 'page' : 'pages'} could not be read`,
                }),
              }
            },
            description: descriptions.webExtract.description,
            inputSchema: z.object({
              urls: z.array(z.string()).min(1).max(20).describe(descriptions.webExtract.urls),
              objective: z.string().nullish().describe(descriptions.webExtract.objective),
            }),
          }),
        }
      : {}

  const findPastPapersInputSchema = z.object({
    course: z.string().trim().min(2).max(100).describe(descriptions.findPastPapers.course),
    examType: z.enum(EXAM_TYPES).optional().describe(descriptions.findPastPapers.examType),
    year: z
      .string()
      .regex(/^\d{4}$/, 'year must be four digits, e.g. 2023')
      .optional()
      .describe(descriptions.findPastPapers.year),
    lastYear: z
      .string()
      .regex(/^\d{4}$/)
      .optional()
      .describe(descriptions.findPastPapers.lastYear),
    term: z
      .enum(['fall', 'winter', 'summer'])
      .optional()
      .describe(descriptions.findPastPapers.term),
    model: z.boolean().optional().describe(descriptions.findPastPapers.model),
    answers: z.boolean().optional().describe(descriptions.findPastPapers.answers),
  })

  const sendIssue = async (input: unknown, message: string, signal?: AbortSignal) => {
    if (sessionUser?.isGuest || !userId)
      return { success: false, error: 'Sign in to submit feedback.' }
    const parsed = feedbackRequestSchema.safeParse(input)
    if (!parsed.success) return { success: false, error: 'Invalid submission.' }
    const result = await submitFeedback(userId, parsed.data, signal)
    if (!result.ok)
      return {
        success: false,
        error:
          result.code === 'limited' ? 'Hourly submission limit reached.' : 'Submission failed.',
      }
    return { success: true, issueUrl: result.data.issueUrl, message }
  }

  const tools = {
    ...webTools,
    ...createKnowledgeTools(),
    ...createMemoryTool(userId),
    ...createMusicPlayerTool(options.musicPlayerState),
    submitFeedback: tool({
      description: descriptions.submitFeedback.description,
      inputSchema: z.object({
        title: feedbackRequestSchema.options[0].shape.title.describe(
          descriptions.submitFeedback.title
        ),
        body: feedbackRequestSchema.options[0].shape.body.describe(
          descriptions.submitFeedback.body
        ),
      }),
      execute: async ({ title, body }, { abortSignal }) =>
        sendIssue(
          { type: 'feedback', title, body },
          'feedback submitted to GitHub issues',
          abortSignal
        ),
    }),
    contributeKnowledge: tool({
      description: descriptions.contributeKnowledge.description,
      inputSchema: z.object({
        title: feedbackRequestSchema.options[1].shape.contribution.shape.title.describe(
          descriptions.contributeKnowledge.title
        ),
        body: feedbackRequestSchema.options[1].shape.contribution.shape.body.describe(
          descriptions.contributeKnowledge.body
        ),
      }),
      execute: async ({ title, body }, { abortSignal }) =>
        sendIssue(
          {
            type: 'contribution',
            contribution: { title: title || 'knowledge update', body },
          },
          'knowledge contribution logged for review',
          abortSignal
        ),
    }),
    findPastPapers: tool({
      description: descriptions.findPastPapers.description,
      inputSchema: findPastPapersInputSchema,
      execute: async (
        { course, examType, year, lastYear, term, model = false, answers = false },
        { abortSignal }
      ) => {
        try {
          const search = (wanted: string | string[], exam = model ? undefined : examType) =>
            searchPapers(wanted, exam, undefined, abortSignal)
          const code = isCourseCodeFormat(course) ? normalizeCourseCode(course) : undefined
          let result = code ? await search(code) : undefined
          const unlisted = code && !result!.papers.length && !getCourseByCode(code)
          if (!result || unlisted) {
            const { coursesMeant } = await import('./papers/courses')
            const meant = await coursesMeant(course, userId, abortSignal)
            if (!result || meant.length) result = await search(meant)
          }
          const { codes, papers: found, unavailable } = result
          const nearest = unlisted && codes[0] !== code
          const papers = found.filter(
            paper =>
              isPractice(paper.examType, paper.title) === model &&
              heldWithin(paper, { year, lastYear, term }) &&
              (!answers || !!paper.note) &&
              (!model || !examType || examName(paper.examType).includes(examType))
          )
          const instead =
            papers.length || !codes.length
              ? undefined
              : paperKinds(
                  found.length || model || !examType
                    ? found
                    : (await searchPapers(codes, undefined, undefined, abortSignal)).papers
                )
          const byCourse = Map.groupBy(papers, paper => paper.courseCode)
          const shown = codes.filter(code => byCourse.has(code))
          const courses = shown
            .map(code => ({
              code,
              name: getCourseByCode(code)?.name,
              total: byCourse.get(code)!.length,
            }))
            .sort((a, b) => b.total - a.total)
          const years = year && lastYear && lastYear !== year ? `${year} to ${lastYear}` : year
          const filters = [answers && 'answered', examType?.toUpperCase(), term, years]
            .filter(Boolean)
            .join(' ')
          return {
            success: true,
            ...(!courses.length && { found: false }),
            courses,
            papers: courses.flatMap(({ code }) =>
              byCourse.get(code)!.sort((a, b) => b.year.localeCompare(a.year))
            ),
            totalFound: papers.length,
            unavailable,
            ...(instead?.length && { instead }),
            ...(nearest && {
              nearest: `${code} is not a listed course. These are the closest codes, so say which one you mean.`,
            }),
            message: courses.length
              ? `Found ${papers.length} papers.`
              : codes.length
                ? `No ${filters ? `${filters} ` : ''}papers found for ${codes.slice(0, 5).join(', ')}.`
                : `No course in the catalogue fits "${course}".`,
          }
        } catch (error) {
          console.error('[findPastPapers] failed', error)
          return { success: false, papers: [], message: 'Past papers are unavailable right now.' }
        }
      },
      toModelOutput: ({ output }) => {
        const groups = Map.groupBy(output.papers, paper => paper.courseCode)
        const examples = [...groups.values()]
          .slice(0, 5)
          .flatMap(group => group.slice(0, groups.size > 1 ? 5 : 20))
        const { papers, ...summary } = output
        return {
          type: 'text',
          value: JSON.stringify({
            ...summary,
            [examples.length < papers.length ? 'someOfThePapers' : 'papers']: examples,
          }),
        }
      },
    }),
    thinkFirst: tool({
      description: descriptions.thinkFirst.description,
      inputSchema: z.object({}),
      execute: async () => ({ success: true }),
    }),
    readDocuments: tool({
      description: descriptions.readDocuments.description,
      inputSchema: z.object({
        urls: z.array(z.string().max(500)).min(1).max(4).describe(descriptions.readDocuments.urls),
      }),
      execute: async ({ urls }, { abortSignal }) => {
        const { readPaper, Unreadable } = await import('./papers/read')
        const signal = AbortSignal.any([
          AbortSignal.timeout(60_000),
          ...(abortSignal ? [abortSignal] : []),
        ])
        const papers = await Promise.all(
          [...new Set(urls)].map(async url => {
            try {
              return { url, questions: await readPaper(url, userId, signal) }
            } catch (error) {
              abortSignal?.throwIfAborted()
              if (error instanceof Unreadable) return { url, reason: error.message }
              console.error('[readDocuments] failed', error)
              return {
                url,
                reason: signal.aborted
                  ? 'it did not open in time'
                  : 'it could not be read. the file may be damaged, empty or locked',
              }
            }
          })
        )
        const read = papers.filter(paper => 'questions' in paper)
        const missed = papers.filter(paper => 'reason' in paper)
        return { success: read.length > 0, papers: read, ...(missed.length && { missed }) }
      },
    }),
    calculate: tool({
      description: descriptions.calculate.description,
      inputSchema: z.object({
        sums: z
          .array(z.string().trim().min(1).max(256))
          .min(1)
          .max(12)
          .describe(descriptions.calculate.sums),
      }),
      execute: async ({ sums }) => ({
        results: sums.map(sum => {
          const value = evaluate(sum, new Map())
          return { sum, value: value === undefined ? 'not a valid sum' : +value.toPrecision(12) }
        }),
      }),
    }),
    countDays: tool({
      description: descriptions.countDays.description,
      inputSchema: dayRange.extend({
        from: dayRange.shape.from.describe(descriptions.countDays.from),
        to: dayRange.shape.to.describe(descriptions.countDays.to),
        without: z.array(z.enum(breakNames)).optional().describe(descriptions.countDays.without),
        otherDays: z.array(dayRange).max(20).optional().describe(descriptions.countDays.otherDays),
      }),
      execute: async range =>
        range.to < range.from || Date.parse(range.to) - Date.parse(range.from) > 800 * 86_400_000
          ? { error: 'Give a range of at most two years, first day first.' }
          : countDays(range),
    }),
    searchCourseCatalog: tool({
      description: descriptions.searchCourseCatalog.description,
      inputSchema: z.object({
        query: z
          .string()
          .trim()
          .min(1, 'Provide part of a course title or code.')
          .describe(descriptions.searchCourseCatalog.query),
        limit: z
          .number()
          .int()
          .min(1)
          .max(MAX_COURSE_SEARCH_LIMIT)
          .optional()
          .describe(descriptions.searchCourseCatalog.limit),
      }),
      execute: async ({ query, limit }) => {
        const { total, results } = searchCourseCatalog(query, limit)
        return { success: true, query, total, candidates: results }
      },
    }),

    lookupCourseCode: tool({
      description: descriptions.lookupCourseCode.description,
      inputSchema: z.object({
        code: z.string().trim().min(1).describe(descriptions.lookupCourseCode.code),
      }),
      execute: async ({ code }) => {
        const course = getCourseByCode(code)
        return course
          ? { success: true, found: true, code: course.code, name: course.name }
          : { success: true, found: false, code: normalizeCourseCode(code) }
      },
    }),

    getCourseInfo: tool({
      description: descriptions.getCourseInfo.description,
      inputSchema: z.object({
        school: z.enum(SCHOOL_VALUES).describe(descriptions.getCourseInfo.school),
        courseQuery: z.string().trim().min(1).describe(descriptions.getCourseInfo.courseQuery),
        slot: z.string().optional().describe(descriptions.getCourseInfo.slot),
      }),
      execute: async ({ school, courseQuery, slot }) => {
        try {
          const { allCourses } = await getCourseData(school)
          const needle = courseQuery.toLowerCase()

          let filteredCourses = allCourses.filter(
            course => containsText(course.CODE, needle) || containsText(course.TITLE, needle)
          )

          if (slot) {
            const requested = slot
              .toUpperCase()
              .split('+')
              .map(part => part.trim())
            filteredCourses = filteredCourses.filter(course => {
              const parts = course.SLOT.toUpperCase()
                .split('+')
                .map(part => part.trim())
              return requested.every(part => parts.includes(part))
            })
          }

          if (filteredCourses.length === 0) {
            return {
              success: true,
              message:
                `No ${listedSemester} sections matching "${courseQuery}"` +
                (slot ? ` in slot ${slot}` : '') +
                ` in the ${school.toUpperCase()} lists, which cover students who joined: ${
                  courseLists
                    .filter(list => list.school === school)
                    .map(list => list.intake)
                    .join('; ') || 'none yet'
                }.`,
              results: [],
            }
          }

          const sections = Map.groupBy(filteredCourses, course =>
            [course.CODE, course.TYPE, course.SLOT, course.VENUE, course.FACULTY]
              .join('|')
              .replace(/\s+/g, ' ')
              .toUpperCase()
          )
          const results = Array.from(sections.values(), ([course, ...same]) => ({
            code: course!.CODE,
            title: course!.TITLE,
            faculty: course!.FACULTY.replace(/\s+/g, ' ').trim(),
            venue: course!.VENUE,
            slot: course!.SLOT,
            type: course!.TYPE,
            joined: [...new Set([course!, ...same].map(item => item.INTAKE))].join('; '),
          }))

          return {
            success: true,
            message: `Found ${results.length} matching ${listedSemester} section(s).`,
            school: school.toUpperCase(),
            semester: listedSemester,
            results,
          }
        } catch (error) {
          console.error('Error in getCourseInfo tool:', error)
          return {
            success: false,
            message: 'An error occurred while fetching course information.',
          }
        }
      },
    }),

    planTimetable: tool({
      description: descriptions.planTimetable.description,
      inputSchema: z.object({
        courses: z
          .array(
            z.object({
              course: z.string().trim().min(2).max(100).describe(descriptions.planTimetable.course),
              faculty: z
                .array(z.string().trim().min(2).max(80))
                .max(6)
                .optional()
                .describe(descriptions.planTimetable.faculty),
            })
          )
          .min(1)
          .max(12),
        school: z.enum(SCHOOL_VALUES).optional().describe(descriptions.planTimetable.school),
        intake: z
          .enum(['2025 or later', '2024 or earlier', 'integrated m.tech'])
          .optional()
          .describe(descriptions.planTimetable.intake),
        from: z.number().int().min(8).max(19).optional().describe(descriptions.planTimetable.from),
        until: z
          .number()
          .int()
          .min(9)
          .max(20)
          .optional()
          .describe(descriptions.planTimetable.until),
        daysOff: z.array(z.enum(weekdays)).max(4).optional(),
      }),
      execute: request => planFromRequest(request, loadOffered),
    }),

    getFacultyInfo: tool({
      description: descriptions.getFacultyInfo.description,
      inputSchema: z.object({
        department: z
          .string()
          .trim()
          .min(1)
          .optional()
          .describe(descriptions.getFacultyInfo.department),
        facultyName: z
          .string()
          .trim()
          .min(1)
          .optional()
          .describe(descriptions.getFacultyInfo.facultyName),
        includeCourses: z.boolean().optional().describe(descriptions.getFacultyInfo.includeCourses),
        school: z.enum(SCHOOL_VALUES).optional().describe(descriptions.getFacultyInfo.school),
        courseQuery: z
          .string()
          .trim()
          .min(1)
          .optional()
          .describe(descriptions.getFacultyInfo.courseQuery),
      }),
      execute: async ({ department, facultyName, includeCourses = false, school, courseQuery }) => {
        try {
          const schools = await loadFacultyData()

          const results: FacultyResultEntry[] = []
          const deptFilter = department ? department.toLowerCase() : null
          const facultyFilter = facultyName ? nameWords(facultyName) : null
          const similar = new Set<string>()
          const courseFilter = courseQuery ? courseQuery.toLowerCase() : null
          if ((courseFilter || includeCourses) && !facultyFilter && !deptFilter) {
            const schoolKeys = new Set<School>()
            for (const entry of schools) {
              const key = entry.school ? toSchool(deriveSchoolAcronym(entry.school)) : null
              if (key) schoolKeys.add(key)
            }
            await Promise.allSettled([...schoolKeys].map(key => getCourseData(key)))
          }
          for (const schoolEntry of schools) {
            const schoolName = schoolEntry.school
            if (!schoolName) continue
            const schoolKey = toSchool(deriveSchoolAcronym(schoolName))
            if (school && schoolKey !== school) continue
            const wholeSchool = deptFilter !== null && containsText(schoolName, deptFilter)
            for (const dept of schoolEntry.departments || []) {
              const departmentName = dept.department || dept.name || ''
              if (
                deptFilter !== null &&
                !wholeSchool &&
                !containsText(departmentName || schoolName, deptFilter)
              ) {
                continue
              }
              for (const faculty of dept.faculty || []) {
                const facultyNameValue = faculty.name
                if (!facultyNameValue) continue
                if (facultyFilter) {
                  const words = nameWords(facultyNameValue)
                  const hits = facultyFilter.filter(part =>
                    words.some(word => word.startsWith(part))
                  )
                  if (hits.length < facultyFilter.length || !facultyFilter.length) {
                    if (hits.some(part => part.length > 2)) similar.add(facultyNameValue)
                    continue
                  }
                }

                const facultyEntry: FacultyResultEntry = {
                  name: facultyNameValue,
                  department: faculty.department || departmentName || schoolName,
                  school: schoolName,
                  email: faculty.email || undefined,
                  profileUrl: faculty.profile_url || faculty.profileUrl || undefined,
                  ...faculty,
                  image: faculty.image_url || faculty.image || undefined,
                }
                if (courseFilter || includeCourses) {
                  let courses: FacultyCourseRecord[] = []
                  if (schoolKey) {
                    try {
                      const { allCourses } = await getCourseData(schoolKey)
                      courses = coursesTaughtBy(facultyNameValue, allCourses, courseFilter)
                    } catch {
                      courses = []
                    }
                  }
                  if (courseFilter && courses.length === 0) continue
                  if (includeCourses) facultyEntry.courses = courses
                }
                results.push(facultyEntry)
              }
            }
          }

          const [singleFaculty] = results
          if (results.length === 1 && singleFaculty && !courseQuery && !includeCourses) {
            const faculty = singleFaculty
            const schoolAsEnum = faculty.school
              ? toSchool(deriveSchoolAcronym(faculty.school))
              : null

            if (schoolAsEnum && faculty.name) {
              try {
                const { allCourses } = await getCourseData(schoolAsEnum)
                const courses = coursesTaughtBy(faculty.name, allCourses, null)
                faculty.courses = courses

                return {
                  success: true,
                  total: 1,
                  faculty: [faculty],
                  message:
                    `Found faculty member ${faculty.name} in ${faculty.department || faculty.school}.` +
                    `\n\nCourses taught (${courses.length}):` +
                    `\n${courses
                      .map(c => `- ${c.code ?? 'N/A'}: ${c.title ?? 'Unknown'}`)
                      .join('\n')}`,
                }
              } catch (error) {
                console.error('Error fetching courses for faculty:', error)
              }
            }
          }

          return {
            success: true,
            total: results.length,
            faculty: results,
            ...(!results.length && similar.size && { similarNames: [...similar].slice(0, 6) }),
            message: results.length
              ? `Found ${results.length} faculty${department ? ' in ' + department : ''}${facultyName ? ' matching ' + facultyName : ''}${courseQuery ? ' teaching ' + courseQuery : ''}.`
              : 'No faculty found for these filters. Try a shorter or different substring of the name or department.',
          }
        } catch (error) {
          return {
            success: false,
            error: getErrorMessage(error) || 'Failed to search faculty.json',
            message: getErrorMessage(error),
          }
        }
      },
    }),

    getPlacementInfo: tool({
      description:
        'Count placement offers and distinct students. It does not know how many students a branch has. Always pass the requested year, and the branch when one is asked about, so the numbers are only theirs. Without a branch the numbers cover every branch: never give them as one branch’s average. Offers with an unknown campus may be from any campus, so say that in a few words when it matters. If there is no data for a year, say that first and do not substitute other years. CTC is not take-home pay.',
      inputSchema: z.object({
        year: z
          .string()
          .trim()
          .optional()
          .describe(
            'Requested year or academic year, e.g. 2024 or 2024-2025. Omit to include undated offers.'
          ),
        companyFilter: z.string().optional().describe(descriptions.getPlacementInfo.companyFilter),
        campus: z
          .enum(['Vellore', 'Chennai', 'Amaravati', 'Bhopal'])
          .optional()
          .describe(
            'Leaves out offers known to be from another campus. Most offers do not say, and those stay.'
          ),
        branch: z
          .string()
          .trim()
          .toUpperCase()
          .regex(/^[A-Z]{3}$/)
          .optional()
          .describe(
            'Three letters of the registration number. BCE is CSE core, BCI information security, BCT IoT, BDS data science, BAI AI and ML, BKT blockchain, BBS business systems, BIT IT, BEC ECE, BEE EEE, BEI EIE, BME mechanical, BCL civil, BCM chemical, BBT biotechnology.'
          ),
        aboveLpa: z
          .number()
          .positive()
          .optional()
          .describe('Only offers paying more than this, e.g. 15 for “above 15 LPA”.'),
      }),
      execute: async wanted => ({
        ...(await scrapePlacementInfo(wanted)),
        campus: wanted.campus,
        branch: wanted.branch,
      }),
    }),

    getSyllabus: tool({
      description: descriptions.getSyllabus.description,
      inputSchema: z.object({
        query: z
          .string()
          .trim()
          .min(1, 'Provide a course code or part of the course title.')
          .describe(descriptions.getSyllabus.query),
      }),
      execute: async ({ query }, { abortSignal }) => {
        try {
          const syllabi = await loadSyllabi()
          const needle = query.toLowerCase()
          const exact = syllabi.filter(({ code }) => code.toLowerCase() === needle)
          let near = exact.length
            ? exact
            : syllabi.filter(entry =>
                Object.values(entry).some(value => containsText(value, needle))
              )
          if (!near.length) {
            const { coursesMeant } = await import('./papers/courses')
            const codes = await coursesMeant(query, userId, abortSignal)
            near = codes.flatMap(code => syllabi.filter(entry => entry.code === code))
          }
          const matches = near.map(({ code, title, file }) => ({
            filename: file,
            code,
            title,
            url: syllabusUrl(file),
          }))

          const [only] = matches
          if (matches.length === 1 && only) {
            return {
              success: true,
              ...only,
              message: `Found syllabus for ${only.code}`,
            }
          }
          if (matches.length > 1) {
            return {
              success: true,
              ambiguous: true,
              query,
              total: matches.length,
              matches: matches.slice(0, SYLLABUS_MATCH_LIMIT),
              message: `${matches.length} syllabi match "${query}". Choose one.`,
            }
          }

          debugLog('[getSyllabus] no match for query:', query)
          return {
            success: true,
            found: false,
            query,
            message: `no syllabus listed for ${query}`,
          }
        } catch (error) {
          console.error('[getSyllabus] error', error)
          return {
            success: false,
            error: getErrorMessage(error) || String(error),
            message: 'Failed to lookup syllabi.json',
          }
        }
      },
    }),

    getMessMenu: tool({
      description:
        descriptions.getMessMenu.description +
        ' For when a dish is next, call once with dish and today’s date. This searches every published day from that date. Never probe individual days or dates outside the returned range.',
      inputSchema: z.object({
        hostelType: z.enum(['mens', 'ladies']).describe(descriptions.getMessMenu.hostelType),
        messType: z.enum(['special', 'veg', 'nonveg']).describe(descriptions.getMessMenu.messType),
        date: z
          .string()
          .regex(/^\d{4}-\d{2}-\d{2}$/, 'date must be YYYY-MM-DD')
          .optional()
          .describe(descriptions.getMessMenu.date),
        dish: z
          .string()
          .trim()
          .min(1)
          .max(80)
          .optional()
          .describe('Food to find across the published menu, e.g. paneer. Omit for a single day.'),
        week: z
          .boolean()
          .optional()
          .describe('True for a week’s menu. One call returns seven days from date.'),
        mealType: z
          .enum(['breakfast', 'lunch', 'snacks', 'dinner'])
          .optional()
          .describe(descriptions.getMessMenu.mealType),
      }),
      execute: async ({ hostelType, messType, date, mealType, dish, week }, { abortSignal }) => {
        const { availableDateRange, ...found } = await getMessMenu(
          hostelType,
          messType,
          date,
          mealType,
          abortSignal,
          dish
        )
        const result = { availableDateRange, ...found }

        if (week && result.success && result.data?.weekMenu) {
          const { hostelType, messType, weekMenu } = result.data
          const days = weekMenu.map(day => ({
            date: day.date,
            ...organizeMenuByMealType(day.menu),
          }))
          return { ...result, message: 'menu ready', data: { hostelType, messType, days } }
        }

        if (result.success && result.data?.todayMenu) {
          const organizedTodayMenu = organizeMenuByMealType(result.data.todayMenu.menu)

          const formattedMenu = formatMenuItems(result.data.todayMenu.menu)

          return {
            ...result,
            formattedMenu,
            data: {
              ...result.data,
              todayMenu: organizedTodayMenu,
              weekMenu: undefined,
              formattedMenu,
            },
          }
        }

        return result
      },
    }),

    ...vtopTools(userId),

    getCampusInfo: tool({
      description: descriptions.getCampusInfo.description,
      inputSchema: z.object({
        block: z.string().describe(descriptions.getCampusInfo.block),
      }),
      execute: async ({ block }) => {
        const maps = (q: string) =>
          `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
            `${q} VIT Vellore`
          )}`

        const info = {
          sjt: {
            name: 'SJT (Silver Jubilee Tower)',
            description:
              'Built for the 25th anniversary, with rooms from the ground to the eighth floor.',
            usage:
              'Computer science classrooms and labs (SCOPE and SCORE), project labs, the exam and academic offices, and a canteen.',
            location: 'Beside the ladies hostels, next to PRP.',
            note: 'Foodys and a small food court are next to it.',
            mapsUrl: maps('SJT'),
          },

          tt: {
            name: 'TT (Technology Tower)',
            description:
              'Rooms run from the ground to the seventh floor, with auditoriums and conference halls.',
            usage:
              'Electrical and electronics (SELECT and SENSE), sciences, languages, the business incubator, and nanotech, power and photonics labs.',
            location: 'In the middle of campus, near the food court and the ladies hostels.',
            note: 'The room number starts with its floor.',
            mapsUrl: maps('Technology Tower'),
          },

          prp: {
            name: 'PRP (Pearl Research Park)',
            description: 'Seven floors above the ground floor, and a lower ground floor.',
            usage: 'Classrooms, galleries, labs and research centres.',
            location: 'Between SJT and Gandhi Block.',
            note: "Students' Welfare is in the PRP annexe, room 204.",
            mapsUrl: maps('Pearl Research Park'),
          },

          gdn: {
            name: 'GDN (G. D. Naidu Block)',
            description: 'Two floors of classrooms, workshops and labs.',
            usage:
              'Mechanical and manufacturing labs, such as welding, metrology and the machine shop.',
            location: 'Opposite the GDN canteen.',
            note: 'The commemorative stone pillar stands near it.',
            mapsUrl: maps('G D Naidu Block'),
          },

          smv: {
            name: 'SMV (Sir M. Visvesvaraya Block)',
            description: 'A hexagonal building with rooms from G to the 300s.',
            usage:
              'Chemical engineering, biotechnology and food science labs, classrooms and hotel management kitchens.',
            location: "Near Woody's and Greeno Junction.",
            note: 'Every side looks the same, so go by the room number.',
            mapsUrl: maps('SMV Block'),
          },

          cdmm: {
            name: 'CDMM (Centre for Disaster Mitigation and Management)',
            description: 'Five floors for work on disasters, their prevention and training.',
            usage: 'Classrooms, faculty cabins, research labs and a GIS lab.',
            location: 'Near the Main Building and GDN.',
            note: 'Open the map for the exact place.',
            mapsUrl: maps('CDMM'),
          },

          cbmr: {
            name: 'CBMR (Centre for Bio-Medical Research)',
            description: 'Labs and classrooms from the ground to the fourth floor.',
            usage: 'Cell biology and tissue culture labs, classrooms and conference halls.',
            location: 'Near SMV.',
            note: 'Open the map for the exact place.',
            mapsUrl: maps('CBMR'),
          },

          mb: {
            name: 'MB (Main Building / Dr. M. G. R Block)',
            description: 'The administrative building, with a basement and floors up to the third.',
            usage:
              "The Chancellor's, Registrar's, admissions and finance offices, classrooms, labs, Channa Reddy Auditorium and Rajaji Hall.",
            location: 'By the main gate, at the MGR fountain.',
            note: "Men's hostel M is a different building.",
            mapsUrl: maps('Main Building VIT'),
          },

          gandhi: {
            name: 'Gandhi Block',
            description:
              'Five floors around courtyards, with studios, seminar halls, an amphitheatre and radiant cooling.',
            usage: 'Architecture (V-SPARC) and design (V-SIGN), and an auditorium.',
            location: 'Past PRP, at the far end of campus from the main gate.',
            note: 'The food court is on the lower ground floor.',
            mapsUrl: maps('Gandhi Block'),
          },

          alm: {
            name: 'ALM (A. L. Mudaliar Block)',
            description: 'The health centre, with offices upstairs.',
            usage:
              '24-hour emergency care and pharmacy and outpatient rooms on the ground floor. Wards, physiotherapy, lab and x-ray on the first.',
            location: 'Near the main entrance and the Main Building.',
            note: 'Faculty and placement offices are on the upper floors.',
            mapsUrl: maps('ALM Block'),
          },
        } as const

        const key = block.trim().toLowerCase()
        const blockInfo = Object.entries(info).find(([blockKey]) => blockKey === key)?.[1]
        if (blockInfo) {
          return {
            success: true,
            ...blockInfo,
            message: `${blockInfo.description} ${blockInfo.usage} ${blockInfo.location}`,
            mapsUrl: blockInfo.mapsUrl,
          }
        }
        return {
          success: true,
          found: false,
          message: `No information found for “${block}”. Try one of: ${Object.keys(info)
            .map(k => k.toUpperCase())
            .join(', ')}.`,
        }
      },
    }),
  }

  const { musicPlayer, ...others } = tools
  return {
    ...others,
    ...(options.features?.music !== false && { musicPlayer: limitedLookup(musicPlayer) }),
    knowledgeBase: limitedLookup(tools.knowledgeBase),
    getSyllabus: limitedLookup(tools.getSyllabus),
    getCourseInfo: limitedLookup(tools.getCourseInfo),
    planTimetable: limitedLookup(tools.planTimetable),
    getFacultyInfo: limitedLookup(tools.getFacultyInfo),
    getPlacementInfo: limitedLookup(tools.getPlacementInfo),
  }
}
