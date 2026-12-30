import { descriptions } from './tool-descriptions'
import { tool } from 'ai'
import { searchTool, extractTool } from '@parallel-web/ai-sdk-tools'
import * as z from 'zod'
import { searchPapers } from './papers/search'
import { EXAM_TYPES } from './scrapers/exam-type'
import { parsePlacementData, scrapePlacementInfo } from './scrapers/placement-scraper'
import { getMessMenu, formatMenuItems, getAvailableDateRange } from './scrapers/mess-menu-scraper'
import {
  MAX_COURSE_SEARCH_LIMIT,
  getCourseByCode,
  normalizeCourseCode,
  searchCourseCatalog,
} from './course-map'
import { getCourseData, School } from './ffcs-tool'
import { createKnowledgeTools } from './knowledge-tools'
import { createMemoryTool } from './memory/memory-tools'
import { submitFeedback } from './feedback'
import { feedbackRequestSchema } from '@/types/api/feedback'
import { queryCampus } from './campus/query'
import { campusPart } from './campus/normalize'
import { withCampusLogin, pauseLogin } from './campus/login'
import { classifyVtopFailure } from './vtop-errors'
import {
  VtopProxyUnavailableError,
  callVtopProxy,
} from './vtop-proxy'
import {
  autoAdvanceSelections,
  buildVtopFlags,
  latestUserText,
  queryVTOPInputSchema,
  toQueryVTOPResult,
} from './vtop-tool'
import { createMusicPlayerTool, type MusicPlayerToolState } from './music-player-tool'
import { memoizeAsync, fetchAsset } from './static-data'
import type {
  FacultyCourseRecord,
  FacultyResultEntry,
  FacultySchoolRecord,
  JsonValue,
  SyllabusEntry,
} from '@/types/tools'

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const readString = (value: unknown): string | undefined =>
  typeof value === 'string' ? value : undefined

/** `message` of a thrown value (Error or error-like object), if it has one. */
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

const syllabusEntrySchema: z.ZodType<SyllabusEntry> = z.union([
  z.string(),
  z.object({
    code: z.string().optional(),
    title: z.string().optional(),
    file: z.string().optional(),
    filename: z.string().optional(),
  }),
])

const syllabusListSchema = z.array(syllabusEntrySchema)

type FacultyData = z.infer<typeof facultyDataSchema>

/** Per-call tool tracing; off unless CHAT_DEBUG=true (these run on the chat hot path). */
const debugLog = (...args: unknown[]) => {
  if (process.env.CHAT_DEBUG === 'true') console.debug(...args)
}

/** `public/faculty.json` (~520 KB), fetched and validated once per instance. */
const loadFacultyData = memoizeAsync(async (): Promise<FacultyData> => {
  const res = await fetchAsset('/faculty.json')
  if (!res.ok) throw new Error('Could not load faculty.json')
  return facultyDataSchema.parse(await res.json())
})

class SyllabiLoadError extends Error {
  constructor(readonly status: number) {
    super(`Could not load syllabi.json (${status})`)
  }
}

/** `public/syllabi.json`, fetched and filtered to well-formed entries once per instance. */
const loadSyllabusEntries = memoizeAsync(async (): Promise<SyllabusEntry[]> => {
  const res = await fetchAsset('/syllabi.json')
  if (!res.ok) throw new SyllabiLoadError(res.status)
  const data: unknown = await res.json()
  // Keep only entries that are a filename or a `{ code, title, file }` record.
  return Array.isArray(data)
    ? data.flatMap(entry => {
        const parsedEntry = syllabusEntrySchema.safeParse(entry)
        return parsedEntry.success ? [parsedEntry.data] : []
      })
    : []
})

type VITToolsOptions = {
  webEnabled?: boolean
  channel?: 'web' | 'guest' | 'hub' | string
  sessionUser?: { name?: string | null; email?: string | null; isGuest?: boolean }
  musicPlayerState?: MusicPlayerToolState | null
}

const VTOP_CREDENTIALS_REQUIRED = (command: string) => ({
  success: false,
  status: 'error',
  error: 'VTOP credentials required',
  requiresCredentials: true,
  command,
  message: 'Please link your VTOP account to access VTOP data.',
})

const SCHOOL_VALUES: School[] = [
  'smec',
  'score',
  'scope',
  'sbst',
  'sce',
  'scheme',
  'select',
  'sense',
]

const toSchool = (value: string): School | null => {
  const normalized = value.toLowerCase()
  return SCHOOL_VALUES.find(school => school === normalized) ?? null
}

function organizeMenuByMealType(menuItems: Array<{ type: number; menu: string }>) {
  const mealTypes: { [key: string]: string[] } = {
    breakfast: [],
    lunch: [],
    snacks: [],
    dinner: [],
  }

  const typeToMeal: { [key: number]: string } = {
    1: 'breakfast',
    2: 'lunch',
    3: 'snacks',
    4: 'dinner',
  }

  menuItems.forEach(item => {
    const mealType = typeToMeal[item.type]
    const mealItems = mealType ? mealTypes[mealType] : undefined
    if (mealItems) {
      const cleanedItems = item.menu
        .split(',')
        .map(menuItem => menuItem.trim())
        .filter(menuItem => menuItem.length > 0 && !menuItem.match(/^[B,J\s]*$/))
        .map(menuItem => menuItem.charAt(0).toUpperCase() + menuItem.slice(1).toLowerCase())

      mealItems.push(...cleanedItems)
    }
  })

  Object.keys(mealTypes).forEach(key => {
    if (mealTypes[key]?.length === 0) {
      delete mealTypes[key]
    }
  })

  return mealTypes
}

/** Case-insensitive substring test; an empty needle matches nothing. */
const containsText = (haystack: string | undefined, needle: string): boolean =>
  needle.length > 0 && (haystack ?? '').toLowerCase().includes(needle)

/**
 * Joins a faculty.json name to the FFCS dataset's FACULTY column (two data sources that format
 * the same name differently: "Dr. Anuj Kumar" vs "ANUJ KUMAR"). Data normalisation, not query
 * interpretation.
 */
const facultyJoinKey = (name: string | undefined) =>
  (name ?? '')
    .replace(/^Dr\.?\s*|\s+/g, '')
    .toLowerCase()
    .trim()

type FfcsCourse = Awaited<ReturnType<typeof getCourseData>>['allCourses'][number]

/** FFCS rows taught by `facultyName`, optionally restricted to a code/title substring. */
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
      const sameFaculty = courseKey.length > 0 && (courseKey.includes(key) || key.includes(courseKey))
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

const SYLLABUS_BASE_URL = 'https://storage.googleapis.com/examcooker/syllabi/'
const SYLLABUS_MATCH_LIMIT = 10

type SyllabusCandidate = {
  filename: string
  code: string | null
  title: string | null
  url: string
}

/**
 * One syllabus index entry as `{ filename, code, title, url }`. Bare entries are filenames in
 * the index's `<CODE>_<Title_Words>.pdf` format, which is parsed for code and title.
 */
function syllabusCandidate(entry: SyllabusEntry): SyllabusCandidate[] {
  const fields: Exclude<SyllabusEntry, string> = typeof entry === 'string' ? { file: entry } : entry
  const filename = fields.file || fields.filename || (fields.code ? `${fields.code}.pdf` : '')
  if (!filename) return []
  const base = (filename.split('/').pop() || filename).replace(/\.[^.]+$/, '')
  const [codePart = '', titlePart = ''] = base.split(/_(.+)/)
  const parsedTitle = titlePart
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\b\w/g, char => char.toUpperCase())
  return [
    {
      filename,
      code: fields.code || codePart || null,
      title: fields.title || parsedTitle || null,
      url: `${SYLLABUS_BASE_URL}${filename}`,
    },
  ]
}

export function createVITTools(userId: string, options: VITToolsOptions = {}) {
  const toolOptions = options
  const sessionUser = options.sessionUser

  const webTools =
    options.webEnabled ?? Boolean(process.env.PARALLEL_API_KEY?.trim())
      ? {
          webSearch: tool({
            execute: searchTool.execute!,
            description: descriptions.webSearch.description,
            inputSchema: z.object({
              search_queries: z.array(z.string()).min(1).max(3).describe(descriptions.webSearch.search_queries),
              objective: z.string().nullish().describe(descriptions.webSearch.objective),
              mode: z.enum(['turbo','fast','basic','advanced']).nullable().default('advanced').describe(descriptions.webSearch.mode),
            }),
          }),
          webExtract: tool({
            execute: extractTool.execute!,
            description: descriptions.webExtract.description,
            inputSchema: z.object({
              urls: z.array(z.string()).min(1).describe(descriptions.webExtract.urls),
              objective: z.string().nullish().describe(descriptions.webExtract.objective),
            }),
          }),
        }
      : {}

  const findPastPapersInputSchema = z.object({
    course: z
      .string()
      .trim()
      .min(2)
      .max(100)
      .describe(descriptions.findPastPapers.course),
    examType: z
      .enum(EXAM_TYPES)
      .optional()
      .describe(descriptions.findPastPapers.examType),
    year: z
      .string()
      .regex(/^\d{4}$/, 'year must be four digits, e.g. 2023')
      .optional()
      .describe(descriptions.findPastPapers.year),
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

  return {
    ...webTools,
    ...createKnowledgeTools(),
    ...createMemoryTool(userId),
    ...createMusicPlayerTool(options.musicPlayerState),
    submitFeedback: tool({
      description: descriptions.submitFeedback.description,
      inputSchema: z.object({
        title: feedbackRequestSchema.options[0].shape.title.describe(descriptions.submitFeedback.title),
        body: feedbackRequestSchema.options[0].shape.body.describe(descriptions.submitFeedback.body),
      }),
      execute: async ({ title, body }, { abortSignal }) =>
        sendIssue({ type: 'feedback', title, body }, 'feedback submitted to GitHub issues', abortSignal),
    }),
    contributeKnowledge: tool({
      description: descriptions.contributeKnowledge.description,
      inputSchema: z.object({
        title: feedbackRequestSchema.options[1].shape.contribution.shape.title.describe(descriptions.contributeKnowledge.title),
        body: feedbackRequestSchema.options[1].shape.contribution.shape.body.describe(descriptions.contributeKnowledge.body),
      }),
      execute: async ({ title, body }, { abortSignal }) =>
        sendIssue(
          {
            type: 'contribution',
            contribution: { title: title || 'knowledge update', body },
          },
          'knowledge contribution logged for review', abortSignal
        ),
    }),
    findPastPapers: tool({
      description: descriptions.findPastPapers.description,
      inputSchema: findPastPapersInputSchema,
      execute: async ({ course, examType, year }, { abortSignal }) => {
        try {
          const { codes, papers, unavailable } = await searchPapers(course, examType, year, abortSignal)
          const byCourse = Map.groupBy(papers, paper => paper.courseCode)
          const shown = codes.filter(code => byCourse.has(code))
          const perCourse = shown.length > 1 ? 5 : 20
          const courses = shown
            .map(code => ({ code, name: getCourseByCode(code)?.name, total: byCourse.get(code)!.length }))
            .sort((a, b) => b.total - a.total)
            .slice(0, 5)
          const filters = [examType?.toUpperCase(), year].filter(Boolean).join(' ')
          return {
            success: courses.length > 0,
            courses,
            papers: courses.flatMap(({ code }) =>
              byCourse
                .get(code)!
                .sort((a, b) => b.year.localeCompare(a.year))
                .slice(0, perCourse)
            ),
            totalFound: papers.length,
            unavailable,
            message: courses.length
              ? `Found ${papers.length} papers.`
              : codes.length
                ? `No ${filters ? `${filters} ` : ''}papers found for ${codes.slice(0, 5).join(', ')}.`
                : `No course matches "${course}". Try other words from its title.`,
          }
        } catch (error) {
          console.error('[findPastPapers] failed', error)
          return { success: false, papers: [], message: 'Past papers are unavailable right now.' }
        }
      },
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
        school: z
          .enum(['smec', 'score', 'scope', 'sbst', 'sce', 'scheme', 'select', 'sense'])
          .describe(descriptions.getCourseInfo.school),
        courseQuery: z
          .string()
          .trim()
          .min(1)
          .describe(descriptions.getCourseInfo.courseQuery),
        slot: z
          .string()
          .optional()
          .describe(descriptions.getCourseInfo.slot),
      }),
      execute: async ({ school, courseQuery, slot }) => {
        try {
          const { allCourses } = await getCourseData(school)
          const needle = courseQuery.toLowerCase()

          let filteredCourses = allCourses.filter(
            course => containsText(course.CODE, needle) || containsText(course.TITLE, needle)
          )

          if (slot) {
            filteredCourses = filteredCourses.filter(course => course.SLOT === slot)
          }

          if (filteredCourses.length === 0) {
            return {
              success: true,
              message:
                `No courses found matching "${courseQuery}"` +
                (slot ? ` in slot ${slot}` : '') +
                ` for ${school.toUpperCase()} school.`,
              results: [],
            }
          }

          const results = filteredCourses.map(course => ({
            code: course.CODE,
            title: course.TITLE,
            faculty: course.FACULTY,
            slot: course.SLOT,
            type: course.TYPE,
          }))

          return {
            success: true,
            message: `Found ${results.length} matching course(s).`,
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
        includeCourses: z
          .boolean()
          .optional()
          .describe(descriptions.getFacultyInfo.includeCourses),
        school: z
          .enum(['smec', 'score', 'scope', 'sbst', 'sce', 'scheme', 'select', 'sense'])
          .optional()
          .describe(descriptions.getFacultyInfo.school),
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
          const facultyFilter = facultyName ? facultyName.toLowerCase() : null
          const courseFilter = courseQuery ? courseQuery.toLowerCase() : null
          // Unfiltered course lookups visit every school; warm each school's (memoized) course
          // data in parallel instead of fetching them one by one inside the loop below.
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
            // A department filter that names the school keeps all of its departments.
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
                if (facultyFilter && !containsText(facultyNameValue, facultyFilter)) continue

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
      description: descriptions.getPlacementInfo.description,
      inputSchema: z.object({
        year: z.string().optional().describe(descriptions.getPlacementInfo.year),
        companyFilter: z
          .string()
          .optional()
          .describe(descriptions.getPlacementInfo.companyFilter),
        combineWitch: z
          .boolean()
          .optional()
          .default(false)
          .describe(descriptions.getPlacementInfo.combineWitch),
        campus: z
          .enum(['Vellore', 'Chennai', 'Amaravati', 'Bhopal'])
          .optional()
          .describe(descriptions.getPlacementInfo.campus),
      }),
      execute: async ({ year, companyFilter, combineWitch, campus }, { abortSignal }) => {
        const raw = await scrapePlacementInfo(year, companyFilter, combineWitch, campus)
        if (!raw.success || !userId) return { ...raw, campus }
        abortSignal?.throwIfAborted()
        const parsed = await parsePlacementData(raw, userId, companyFilter, abortSignal)
        if (!parsed.success) return { ...raw, campus }
        return {
          ...raw,
          campus,
          formatted_content: parsed.formatted_content,
          summary: parsed.summary,
          message: parsed.summary || parsed.formatted_content,
        }
      },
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
      execute: async ({ query }) => {
        try {
          let entries: SyllabusEntry[]
          try {
            entries = await loadSyllabusEntries()
          } catch (loadError) {
            if (!(loadError instanceof SyllabiLoadError)) throw loadError
            console.error('[getSyllabus] could not load syllabi.json', loadError.status)
            return {
              success: false,
              error: loadError.message,
            }
          }

          const candidates = entries.flatMap(syllabusCandidate)
          const needle = query.toLowerCase()
          const exact = candidates.filter(candidate => candidate.code?.toLowerCase() === needle)
          const matches = exact.length
            ? exact
            : candidates.filter(
                candidate =>
                  containsText(candidate.code ?? undefined, needle) ||
                  containsText(candidate.title ?? undefined, needle) ||
                  containsText(candidate.filename, needle)
              )

          const [only] = matches
          if (matches.length === 1 && only) {
            return { success: true, ...only, message: `Found syllabus for ${only.code || only.title || query}` }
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
            success: false,
            query,
            message: `No syllabus code, title or filename contains "${query}". Use the exact course code (searchCourseCatalog can find it) or a different part of the title.`,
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
      description: descriptions.getMessMenu.description,
      inputSchema: z.object({
        hostelType: z
          .enum(['mens', 'ladies'])
          .describe(descriptions.getMessMenu.hostelType),
        messType: z
          .enum(['special', 'veg', 'nonveg'])
          .describe(descriptions.getMessMenu.messType),
        date: z
          .string()
          .regex(/^\d{4}-\d{2}-\d{2}$/, 'date must be YYYY-MM-DD')
          .optional()
          .describe(descriptions.getMessMenu.date),
        mealType: z
          .enum(['breakfast', 'lunch', 'snacks', 'dinner'])
          .optional()
          .describe(descriptions.getMessMenu.mealType),
      }),
      execute: async ({ hostelType, messType, date, mealType }, { abortSignal }) => {
        const result = await getMessMenu(hostelType, messType, date, mealType, abortSignal)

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
        } else if (!result.success && result.error) {
          const dateRange = await getAvailableDateRange(hostelType, messType)
          if (dateRange) {
            return {
              ...result,
              message: `${result.message} Available menu dates: ${dateRange.start} to ${dateRange.end}`,
              availableDateRange: dateRange,
            }
          }
        }

        return result
      },
    }),

    queryVTOP: tool({
      description: descriptions.queryVTOP.description,
      inputSchema: queryVTOPInputSchema,
      execute: async (input, { messages, abortSignal }) => {
        const { command } = input
        const continuation = input.continuation
        const choice = input.choice
        if (continuation !== undefined && choice === undefined) {
          return {
            success: false,
            status: 'error',
            command,
            errorKind: 'invalid_input',
            field: 'choice',
            error: 'choice is required with continuation',
            message: 'Pass `choice` (an id from step.options, a value, or true/false) together with `continuation`.',
          }
        }
        const isWrite = Boolean(input.apply || continuation)
        const { flags, ignored } = buildVtopFlags(input)

        abortSignal?.throwIfAborted()
        const part = campusPart(command)
        if (part && !isWrite && !Object.keys(flags).length) {
          const result = await queryCampus(userId, part, input.fresh, abortSignal)
          return toQueryVTOPResult(command, result, ignored)
        }
        const outcome = await withCampusLogin(userId, async login => {
          const { credentials } = login
          const attempts = isWrite ? 1 : 2
          let last: ReturnType<typeof toQueryVTOPResult> | null = null
          for (let attempt = 1; attempt <= attempts; attempt++) {
            try {
              abortSignal?.throwIfAborted()
              const firstResult =
                continuation !== undefined && choice !== undefined
                  ? await callVtopProxy('/vtop/continue', { ...credentials, continuation, choice }, { signal: abortSignal })
                  : await callVtopProxy('/vtop', {
                      ...credentials,
                      command,
                      flags,
                      ...(input.fresh ? { fresh: true } : {}),
                    }, { signal: abortSignal })
              // Resolve selection steps the user's own message already determines with one fast
              // Decisions call each, instead of a chat-model round trip per step.
              const { result, decided } = await autoAdvanceSelections({
                result: firstResult,
                request: latestUserText(messages),
                command,
                continueWith: (next, nextChoice) =>
                  callVtopProxy('/vtop/continue', { ...credentials, continuation: next, choice: nextChoice }, { signal: abortSignal }),
                abortSignal,
              })
              if (classifyVtopFailure(result) === 'auth_rejected') await pauseLogin(login)
              last = {
                ...toQueryVTOPResult(command, result, ignored),
                ...(decided.length ? { autoSelected: decided } : {}),
              }
              // The proxy already retries VTOP hiccups; only retry here when it was too busy.
              if (result.success || result.errorKind !== 'busy') return last
            } catch (error) {
              if (!(error instanceof VtopProxyUnavailableError) || attempt === attempts) {
                return {
                  success: false,
                  command,
                  error: getErrorMessage(error) || 'Network error',
                  message: 'Unable to connect to the VTOP proxy service. Please try again shortly.',
                  retryable: true,
                }
              }
            }
            await new Promise(resolve => setTimeout(resolve, 1500))
          }
          return last ?? VTOP_CREDENTIALS_REQUIRED(command)
        })
        if (outcome === 'link') return VTOP_CREDENTIALS_REQUIRED(command)
        if (outcome === 'busy') {
          return { success: false, command, errorKind: 'busy', error: 'sync already in progress' }
        }
        return outcome
      },
    }),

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
              "13-storey landmark built for VIT's silver jubilee, filled with high-end computing labs and project spaces.",
            usage:
              'Senior-year Computer Science (SCSE/SITE) lectures, research labs, Exam Cell and the busy SJT food court.',
            location:
              'Along Jimmy Carter Road, just east of Technology Tower, near to the SJT Foodys and a little food court, also has Dominos',
            note: 'Top floors give an unbeatable panoramic view of the campus.',
            mapsUrl: maps('SJT'),
          },

          tt: {
            name: 'TT (Technology Tower)',
            description:
              'Seven-floor tower with smart lecture theatres and roof terrace viewing deck.',
            usage:
              'Base for the School of Electrical Engineering (SELECT) and the new Computer Science + Electrical Eng. major; power-systems, nanotech and photonics labs.',
            location:
              'West of SJT on Jimmy Carter Road, overlooking VIT Lake (upper floors offer the best skyline shots).',
            note: 'Popular sunset spot; ground floor café opens till late.',
            mapsUrl: maps('Technology Tower'),
          },

          prp: {
            name: 'PRP (Pearl Research Park)',
            description: 'G+7 research & teaching complex geared towards industry collaboration.',
            usage:
              'First-year CSE classrooms, start-up incubator suites and multidisciplinary R-&-D centres.',
            location: 'South-east of SJT, between Jimmy Carter Road and Gandhi Block.',
            note: 'Most CSE freshers have their initial semesters here before moving to SJT.',
            mapsUrl: maps('Pearl Research Park'),
          },

          gdn: {
            name: 'GDN (G. D. Naidu Block)',
            description: 'Oldest block on campus, packed with heavy engineering workshops.',
            usage:
              'Mechanical & Manufacturing Engg. labs (machine, welding, foundry, metrology) plus core first-year workshops.',
            location:
              'Right beside the All Mart shopping complex; Main Canteen faces its front; a short walk south of Main Building.',
            note: 'Expect the buzz of lathes and the smell of cutting oil all day.',
            mapsUrl: maps('G D Naidu Block'),
          },

          smv: {
            name: 'SMV (Sir M. Visvesvaraya Block)',
            description: 'Iconic hexagon (“Hexagon”) building with airy corridors and wet-labs.',
            usage:
              'Chemical, Biotechnology & Food-Tech classrooms and labs, along with a few postgraduate offices.',
            location: "Opposite the Woody's entrance and a minute's walk from Foodys junction.",
            note: 'every side looks the same.',
            mapsUrl: maps('SMV Block'),
          },

          cdmm: {
            name: 'CDMM (Centre for Disaster Mitigation & Management)',
            description:
              'Specialised research block for geo-hazard modelling and structural resilience. Disaster and Waste Management course occurs here',
            usage: 'Structural, geotechnical, remote-sensing & GIS labs plus consultancy offices.',
            location: 'Adjacent to Main Building and sharing the northern driveway with GDN.',
            note: 'Houses the campus shake-table used for earthquake simulations.',
            mapsUrl: maps('CDMM'),
          },

          cbmr: {
            name: 'CBMR (Centre for Biomaterials & Biomedical Research)',
            description:
              'Life-sciences block featuring GMP-grade tissue-culture and 3-D bioprinting suites. Some faculties have their offices here.',
            usage: 'Biomedical & molecular research labs and SBST conference spaces.',
            location: 'In the bio-cluster lane at the rear of SMV.',
            note: 'Favoured by biotech start-ups for joint prototype work.',
            mapsUrl: maps('CBMR'),
          },

          mb: {
            name: 'MB (Main Building / Dr. M. G. R Block)',
            description:
              '3-storey administrative hub with administrative offices, a basement, the Channa Reddy auditorium. ',
            usage:
              'Chancellor, Registrar, Admissions, Finance and first year mechanical engineering classes.',
            location: 'Immediately through the main gate, facing the fountain round-about.',
            note: 'bring your ID for paperwork.',
            mapsUrl: maps('Main Building VIT'),
          },

          gandhi: {
            name: 'Gandhi Block',
            description:
              'Energy-efficient studio complex with deep balconies, open classrooms and radiant cooling.',
            usage:
              'Home of V-SPARC (Architecture) and VSIGN (Design); architecture studios, model workshops and a 450-seat auditorium.',
            location:
              "It's the farthest block, right next to PRP, at the south-west corner of campus.",
            note: 'It is a very pretty block honestly, but it is the farthest in the campus from the main gate.',
            mapsUrl: maps('Gandhi Block'),
          },

          alm: {
            name: 'ALM (A. L. Mudaliar Block)',
            description:
              'Science & health-services block that doubles as the campus Health Centre.',
            usage:
              'Physics, Chemistry, Microbiology labs and the 24*7 outpatient clinic & pharmacy.',
            location: 'South-west of MB, near the visitor parking and athletics ground.',
            note: 'Emergency ambulance bay operates round-the-clock.',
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
          success: false,
          message: `No information found for “${block}”. Try one of: ${Object.keys(info)
            .map(k => k.toUpperCase())
            .join(', ')}.`,
        }
      },
    }),
  }
}
