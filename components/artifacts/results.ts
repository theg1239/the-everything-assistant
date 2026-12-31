import { isVtopTool } from '@/lib/sanitize-tools'
import { z } from 'zod'
import { syllabusUrl, webUrl } from '@/lib/output-url'
import { classifyVtopFailure } from '@/lib/vtop-errors'
import { asRecord, readRecords, type UnknownRecord } from '../narrow'
import { academic } from './academic'
import { papers } from './papers'
import { fields, general, join, recordTable, text, type Records, type RecordRow } from './records'

const records = (rows: RecordRow[], tables?: Records['tables']) =>
  ({ type: 'records', data: { rows, tables } }) as const
const directory = (rows: RecordRow[]): { type: 'records'; data: Records } => ({
  type: 'records',
  data: { rows, long: true },
})
const fallback = (raw: unknown, name?: string) =>
  ({ type: 'general', data: general(raw, name) }) as const
const course = (r: UnknownRecord) => join(r.code, r.title, r.slot, r.venue)
const mealNames = ['breakfast', 'lunch', 'snacks', 'dinner']
const menuDay = (day: unknown) =>
  typeof day === 'string' && Number.isFinite(Date.parse(day))
    ? new Intl.DateTimeFormat('en-GB', {
        timeZone: 'UTC',
        weekday: 'long',
        day: 'numeric',
        month: 'long',
      })
        .format(Date.parse(day))
        .replace(',', '')
        .toLowerCase()
    : ''
const meals = (r: unknown) => fields(r, mealNames).map(row => ({ ...row, stacked: true }))
const menu = (r: UnknownRecord) => {
  if (Array.isArray(r.matches)) {
    const rows = readRecords(r.matches).map(match => ({
      title: join(menuDay(match.date), match.meal),
      detail: Array.isArray(match.items) ? match.items.map(text).join(', ') : '',
    }))
    return records(rows.length ? rows : [{ title: text(r.message) }])
  }
  const data = asRecord(r.data) ?? r
  const place = join(data.hostelType, data.messType).toLowerCase().replaceAll("'", '’')
  if (Array.isArray(data.days))
    return records(
      readRecords(data.days).flatMap(day => [
        { title: menuDay(day.date), detail: place },
        ...meals(day),
      ])
    )
  const rows: RecordRow[] = meals(data.todayMenu)
  const title = menuDay(data.actualDate || data.requestedDate) || place
  if (title)
    rows.unshift({
      title,
      detail: join(
        title === place ? '' : place,
        data.isExactMatch === false ? 'closest available date' : ''
      ),
    })
  return records(rows)
}
const events = (r: UnknownRecord) => {
  const items = r.event
    ? [r.event]
    : (r.events ?? r.alternatives ?? r.matches ?? (r.registrationUrl ? [r] : []))
  return records(
    readRecords(items).map(item => ({
      title: text(item.name) || 'event',
      detail: join(item.category, item.club, item.venue),
      value: text(item.startDate),
      notes: [
        text(item.shortDescription || item.description),
        ...readRecords(item.slots ?? r.eventSlots).map(slot =>
          join(
            slot.startDate,
            slot.venue,
            typeof slot.seatsLeft === 'number' ? slot.seatsLeft + ' seats left' : ''
          )
        ),
      ].filter(Boolean),
      href: webUrl(item.registrationUrl || r.registrationUrl),
    }))
  )
}
const placement = (r: UnknownRecord): { type: 'placements'; data: Records } => {
  const data = asRecord(r.data) ?? r
  if (text(asRecord(data.statistics)?.['Total Offers']) === '0') {
    return {
      type: 'placements',
      data: {
        rows: [{ title: (text(r.year) && text(r.message)) || 'no offers found' }],
        tables: [],
      },
    } as const
  }
  const rows = fields(data.statistics, [
    'Total Offers',
    'Distinct Students',
    'Unknown Campus',
    'Companies',
    'Offers With A Known CTC',
    'Highest CTC',
    'Average CTC',
    'Median CTC',
    'Lowest CTC',
  ])
  if (text(r.coverage)) rows.unshift({ title: text(r.coverage) })
  const companies = readRecords(data.companies)
  const tables = recordTable(
    readRecords(data.recentOffers).map(({ company, ctc, date }) => ({ company, ctc, date }))
  )
  if (companies.length) {
    const columns =
      companies[0]?.offers === undefined
        ? ['name', 'placed', 'avgCTC']
        : ['name', 'offers', 'students', 'avgCTC']
    tables.unshift({
      headers: columns,
      rows: companies.map(c => columns.map(column => text(c[column]))),
    })
  }
  return { type: 'placements', data: { rows, tables } } as const
}
const syllabus = (r: UnknownRecord) => {
  const items = readRecords(r.matches ?? r.syllabi ?? [asRecord(r.data) ?? r])
  return {
    type: 'syllabus',
    data: items.map(item => {
      const filename = text(item.filename || item.file)
      return {
        title: text(item.title) || filename || 'syllabus',
        detail: text(item.code),
        href: webUrl(item.url || (filename && syllabusUrl(filename))),
      }
    }),
  } as const
}
const images = z.object({
  mimeType: z.enum(['image/png', 'image/jpeg', 'image/webp', 'image/gif']),
  base64: z.string().regex(/^[a-zA-Z0-9+/]+=*$/),
})
const findPapers = (raw: UnknownRecord) => {
  const parsed = papers.safeParse(raw)
  return parsed.success && parsed.data.items.length
    ? ({ type: 'papers', data: parsed.data } as const)
    : fallback(raw)
}

function vtop(r: UnknownRecord, command: string) {
  const result = academic(r, command)
  const files = readRecords(r.files)
  const links = readRecords(r.links)
  return {
    ...result,
    downloads: files.length || links.length ? { files, bundle: r.bundle, links } : undefined,
  }
}

const plannedWeek = z.object({
  semester: z.string(),
  fits: z.number(),
  more: z.boolean(),
  problem: z.string().optional(),
  notListed: z.array(z.string()),
  planner: z.string().startsWith('/planner#'),
  timetable: z
    .array(
      z.object({
        code: z.string(),
        title: z.string(),
        faculty: z.string(),
        slot: z.string(),
        room: z.string(),
        lab: z.object({ slot: z.string(), room: z.string() }).optional(),
      })
    )
    .default([]),
})
export type PlannedWeek = z.infer<typeof plannedWeek>

const tools = {
  findPastPapers: ['past papers', findPapers],
  queryVTOP: ['VTOP', vtop],
  getMessMenu: ['mess menu', menu],
  getMensMealPlan: ['mess menu', menu],
  getWomensMealPlan: ['mess menu', menu],
  getSyllabus: ['syllabus', syllabus],
  getCourseInfo: [
    'courses',
    r => {
      const lists = Map.groupBy(readRecords(r.results), c => text(c.joined))
      return directory(
        [...lists].flatMap(([joined, sections]) => [
          ...(joined
            ? [{ title: join(r.school, r.semester), detail: 'for students who joined ' + joined }]
            : []),
          ...sections.map(c => ({
            title: text(c.title) || text(c.code),
            detail: join(c.code, c.type, c.faculty, c.venue),
            value: text(c.slot),
          })),
        ])
      )
    },
  ],
  getFacultyInfo: [
    'faculty',
    r =>
      directory(
        readRecords(r.faculty).map(person => ({
          title: text(person.name) || 'faculty',
          detail: join(
            person.department || person.school,
            person.cabin || person.cabinNo || person.office
          ),
          href: webUrl(person.profileUrl || person.profile_url),
          email:
            typeof person.email === 'string' && /^[\w.+-]+@[\w.-]+$/.test(person.email)
              ? person.email
              : undefined,
          notes: readRecords(person.courses).map(course),
        }))
      ),
  ],
  getCampusInfo: [
    'campus map',
    r =>
      records([
        {
          title: text(r.name) || 'location',
          detail: join(r.location, r.description),
          href: webUrl(r.mapsUrl),
        },
      ]),
  ],
  gravitasEvents: ['events', events],
  gravitasEventRegistration: ['event registration', events],
  getPlacementInfo: ['placements', placement],
  ffcs_planner: ['course planner', () => ({ type: 'planner', data: null }) as const],
  planTimetable: [
    'timetable',
    r => {
      const plan = plannedWeek.safeParse(r)
      return plan.success ? ({ type: 'planner', data: plan.data } as const) : fallback(r)
    },
  ],
  generateImage: [
    'images',
    r =>
      ({
        type: 'images',
        data: z
          .array(images)
          .catch([])
          .parse(r.images ?? [r.image]),
      }) as const,
  ],
  analyzeQuestionPatterns: [
    'question patterns',
    r => records(fields(r, ['message', 'topKeywords']), recordTable(r.topPatterns)),
  ],
  askPaperQuestion: ['papers', r => fallback(r, 'askPaperQuestion')],
  indexPastPapers: ['papers', fallback],
  readPastPapers: ['the papers', fallback],
  webSearch: ['the web', fallback],
  web_search: ['the web', fallback],
  webExtract: ['web page', fallback],
  submitFeedback: ['feedback', fallback],
  contributeKnowledge: ['contribution', fallback],
} satisfies Record<string, [string, (r: UnknownRecord, command: string) => unknown]>

const registry = new Map(Object.entries(tools))
const names = new Map(
  Object.entries({
    attendance: 'attendance',
    marks: 'marks',
    grades: 'grades',
    timetable: 'timetable',
    today: 'today’s classes',
    tomorrow: 'tomorrow’s classes',
    dayafter: 'upcoming classes',
    'course-page': 'course files',
    'course-page-archive': 'course archive',
    da: 'assignments',
    syllabus: 'syllabus',
    events: 'events',
    profile: 'profile',
    'library-dues': 'library dues',
    exams: 'exams',
    'exam-schedule': 'exams',
  })
)
export function lookupLabel(name: string, command: string) {
  if (isVtopTool(name)) return names.get(command) || 'vtop'
  return registry.get(name)?.[0] || 'saved result'
}

const envelope = z
  .looseObject({
    command: z.string().optional().catch(undefined),
    status: z.string().optional().catch(undefined),
    message: z.string().optional().catch(undefined),
    success: z.boolean().optional().catch(undefined),
    requiresCredentials: z.boolean().optional().catch(undefined),
    errorKind: z.string().optional().catch(undefined),
  })
  .catch({})
export function getArtifactConfig(raw: unknown, name = '', _id?: string, command = '') {
  const r: UnknownRecord = envelope.parse(raw)
  if (
    isVtopTool(name) &&
    r.taskId &&
    (r.status !== 'completed' || r.files || Array.isArray(r.choices))
  ) {
    return { type: 'workflow', data: { ...r, toolName: name, toolCallId: _id } } as const
  }
  if (name === 'queryVTOP') {
    const failure = classifyVtopFailure(r)
    if (failure === 'needs_credentials' || failure === 'auth_rejected')
      return { type: 'login', data: failure } as const
  }
  if (
    name === 'queryVTOP' &&
    (r.type === 'vtop-workflow' ||
      ['needs_input', 'needs_selection', 'needs_confirmation', 'cancelled'].includes(
        text(r.status)
      ))
  )
    return { type: 'workflow', data: { ...r, command: text(r.command) || command } } as const
  if (r.success === false || r.status === 'error' || (r.error && !r.success)) {
    const message = name === 'queryVTOP' ? 'VTOP didn’t return your records' : r.message
    const data = general({ message }, name)
    return {
      type: 'error',
      data: data.rows.length ? data : { rows: [{ title: 'no result returned' }] },
    } as const
  }
  const parse = registry.get(name)?.[1]
  if (parse) return parse(r, text(r.command) || command)
  if (Array.isArray(r.companies)) return placement(r)
  if (Array.isArray(r.rankedPapers) || Array.isArray(r.papers)) return findPapers(r)
  return fallback(raw, name)
}
export type Result = ReturnType<typeof getArtifactConfig>
