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

/** Something a sync found different from the sync before it. */
export type CampusChange = {
  id: string
  at: string
  course: string | null
  kind: 'attendance' | 'mark' | 'deadline' | 'exam' | 'room' | 'dues' | 'leave'
  /** One plain sentence with the old and new value, written by code. */
  text: string
}

/** What sync can refresh. Each part has its own age and its own failure. */
export const CAMPUS_PARTS = [
  'timetable',
  'attendance',
  'da',
  'exams',
  'marks',
  'profile',
  'cgpa',
  'library-dues',
  'leave',
] as const
export type CampusPart = (typeof CAMPUS_PARTS)[number]

export type PartStatus = { syncedAt: string | null; stale: boolean; error: string | null }

export type SyncStatus = {
  state: 'idle' | 'syncing' | 'paused'
  /** Paused means the login was rejected. Nothing retries it until the student links again. */
  parts: Record<CampusPart, PartStatus>
}

/** One line of the brief. `facts` are ids from the evidence the dream was given. */
export type BriefItem = {
  id: string
  title: string
  detail: string | null
  facts: string[]
  action: BriefAction | null
}

export type BriefAction =
  | { kind: 'ask'; label: string; prompt: string }
  | { kind: 'open'; label: string; course: string }
  | { kind: 'papers'; label: string; course: string }

export type Brief = {
  day: string
  headline: string
  items: BriefItem[]
  /** Memories the dream added or retired, so the student can undo them. */
  learned: { memoryId: string; text: string; retired: boolean }[]
  /** `rules` when the model was unavailable or failed its checks. */
  writtenBy: 'dream' | 'rules'
  createdAt: string
  feedback: 'up' | 'down' | null
}

export type StudyTask = {
  id: string
  title: string
  course: string | null
  day: string | null
  minutes: number | null
  source: 'dream' | 'student'
  done: boolean
}

export type CampusState = {
  linked: boolean
  sync: SyncStatus
  classes: ClassSlot[]
  courses: Course[]
  deadlines: Deadline[]
  exams: Exam[]
  changes: CampusChange[]
  tasks: StudyTask[]
  brief: Brief | null
}

/** Lines streamed by `POST /api/campus/sync`, newline-delimited JSON. */
export type SyncEvent =
  | { type: 'part'; part: CampusPart; status: PartStatus }
  | { type: 'done'; state: CampusState }
  | { type: 'error'; code: 'link' | 'busy' | 'unavailable' }
