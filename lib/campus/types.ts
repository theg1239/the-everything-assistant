/**
 * The one description of a student's campus data. Sync writes it, the hub shows it, and the
 * overnight dream reasons over it. Dates are IST calendar days (`2026-12-30`), times are minutes
 * after IST midnight, and instants are ISO strings.
 */

export type ClassSlot = {
  /** 0 is Sunday. */
  weekday: number
  course: string
  title: string
  room: string | null
  start: number
  end: number | null
}

export type Attendance = {
  attended: number
  total: number
  percent: number
  hoursPerSession?: 1 | 2
  /** Classes that can still be missed before dropping under the limit. */
  canMiss: number
  /** Classes in a row needed to get back to the limit; 0 when at or above it. */
  mustAttend: number
}

export type Mark = { name: string; scored: number | null; max: number; weight: number | null }

/** Everything known about one course, joined by course code. */
export type Course = {
  code: string
  title: string
  faculty: string | null
  attendance: Attendance | null
  marks: Mark[]
}

export type Deadline = {
  id: string
  course: string
  title: string
  day: string
  time: number | null
  done: boolean
}

export type Exam = {
  id: string
  course: string
  title: string
  kind: string
  day: string
  time: number | null
  venue: string | null
  seat: string | null
}

/** A lecture as the faculty listed it on the course page. */
export type Lecture = {
  course: string
  /** Plausible upload date only. A copied or bulk upload gives no timing information. */
  day: string | null
  module: string | null
  topic: string
  materials: number
}

/** An announcement a faculty member posted to a class. */
export type ClassMessage = { id: string; course: string | null; at: string | null; text: string }

/** Something a sync found different from the sync before it. */
export type CampusChange = {
  id: string
  at: string
  course: string | null
  kind: 'attendance' | 'mark' | 'deadline' | 'exam' | 'room' | 'dues' | 'leave'
  /** One plain sentence with the old and new value, written by code. */
  text: string
}

/** What sync can refresh, most useful first. Each part has its own age and its own failure. */
export const CAMPUS_PARTS = [
  'timetable',
  'attendance',
  'da',
  'calendar',
  'messages',
  'exams',
  'marks',
  'cgpa',
  'leave',
  'library-dues',
  'profile',
  'lectures',
] as const
export type CampusPart = (typeof CAMPUS_PARTS)[number]

export type PartStatus = { syncedAt: string | null; stale: boolean; error: string | null }

export type SyncStatus = {
  state: 'idle' | 'syncing' | 'paused'
  /** Paused means the login was rejected. Nothing retries it until the student links again. */
  /** Last time the app opened VTOP for this student, whatever came of it. */
  visitedAt: string | null
  parts: Record<CampusPart, PartStatus>
}

/**
 * A named live value, such as `os_percent`. Pages and emails refer to facts as `{os_percent}` and
 * formulas use the same names, so text a model wrote last night stays right after today's sync.
 */
export type Fact = {
  /** Lowercase letters, digits and underscores. Stable for as long as the thing it names exists. */
  name: string
  value: number | string
  /** What it is, for the writer. */
  about: string
}

/** What the student left on a page: ticked items by their text, control values by name. */
export type PageMarks = {
  ticks: Record<string, boolean>
  inputs: Record<string, number>
  /** Original question and chosen option, before live values are filled. */
  answers: Record<string, string>
}

/**
 * A hub page is a document a model wrote: Markdown, answer parts, `{facts}` and sketches. There is
 * no layout around it that decides what it may talk about.
 */
export type HubPage = {
  id: string
  /** `today`, or a stable id for a page the student keeps. */
  key: string
  title: string
  body: string
  writtenBy: 'dream' | 'student'
  marks: PageMarks
  createdAt: string
}

/** Memories the last dream added or retired, so the student can undo them. */
export type Learned = { memoryId: string; text: string; retired: boolean }

export type CampusState = {
  linked: boolean
  sync: SyncStatus
  classes: ClassSlot[]
  courses: Course[]
  deadlines: Deadline[]
  exams: Exam[]
  lectures: Lecture[]
  messages: ClassMessage[]
  daysOff: { day: string; name: string }[]
  dues?: number
  leave?: Leave[]
  cgpa?: number
  profile?: Record<string, string>
  changes: CampusChange[]
  /** The current version of each page, today first. */
  pages: HubPage[]
  learned: Learned[]
}

/** Lines streamed by `POST /api/campus/sync`, newline-delimited JSON. */
export type SyncEvent =
  | { type: 'part'; part: CampusPart; status: PartStatus }
  | { type: 'done'; state: CampusState }
  | { type: 'error'; code: 'link' | 'busy' | 'unavailable' }

export type Leave = { from: string; to: string; status: string }
