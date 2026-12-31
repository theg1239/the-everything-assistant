export type ClassSlot = {
  weekday: number
  course: string
  title: string
  room: string | null
  slot?: string
  start: number
  end: number | null
}

export type Attendance = {
  attended: number
  total: number
  percent: number
  hoursPerSession?: 1 | 2
  canMiss: number
  mustAttend: number
}

export type Mark = { name: string; scored: number | null; max: number; weight: number | null }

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

export type Lecture = {
  course: string
  day: string | null
  module: string | null
  topic: string
  materials: number
}

export type ClassMessage = { id: string; course: string | null; at: string | null; text: string }

export type CampusChange = {
  id: string
  at: string
  course: string | null
  kind: 'attendance' | 'mark' | 'deadline' | 'exam' | 'room' | 'dues' | 'leave'
  text: string
}

export const CAMPUS_PARTS = [
  'timetable',
  'attendance',
  'marks',
  'da',
  'exams',
  'messages',
  'calendar',
  'leave',
  'cgpa',
  'library-dues',
  'profile',
  'lectures',
] as const
export type CampusPart = (typeof CAMPUS_PARTS)[number]

export type PartStatus = { syncedAt: string | null; stale: boolean; error: string | null }

export type SyncStatus = {
  state: 'idle' | 'syncing' | 'paused'
  visitedAt: string | null
  parts: Record<CampusPart, PartStatus>
}

export type Fact = {
  name: string
  value: number | string
  about: string
}

export type PageMarks = {
  ticks: Record<string, boolean>
  inputs: Record<string, number>
  answers: Record<string, string>
}

export type HubPage = {
  id: string
  key: string
  title: string
  body: string
  writtenBy: 'dream' | 'student'
  marks: PageMarks
  createdAt: string
}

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
  credits?: { registered: number | null; earned: number | null }
  profile?: Record<string, string>
  changes: CampusChange[]
  pages: HubPage[]
  learned: Learned[]
}

export type SyncEvent =
  | { type: 'part'; part: CampusPart; status: PartStatus }
  | { type: 'done'; state: CampusState }
  | { type: 'error'; code: 'link' | 'busy' | 'unavailable' }

export type Leave = { from: string; to: string; status: string }
