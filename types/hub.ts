import type { JsonValue } from '@/types/tools'

export type PersonalHubSnapshot = {
  command: string
  title: string
  summary: string
  formatted_content?: string
  structured_data?: JsonValue
  meta?: Record<string, JsonValue> | null
  fetchedAt: string
}

export type PersonalHubState = {
  isLinked: boolean
  lastSyncedAt?: string | null
  snapshots: PersonalHubSnapshot[]
}

export type HubVTOPRefreshResult =
  | { ok: true; snapshot: PersonalHubSnapshot }
  | {
      ok: false
      requiresCredentials: boolean
      errorKind?: string
      error: string
    }

export type HubVTOPCommand =
  | 'profile'
  | 'marks'
  | 'grades'
  | 'attendance'
  | 'timetable'
  | 'receipts'
  | 'hostel'
  | 'cgpa'
  | 'exams'
  | 'exam-schedule'
  | 'calendar'
  | 'library-dues'
  | 'nightslip'
  | 'leave'
  | 'leave-status'
  | 'msg'
  | 'class-message'
  | 'da'
  | 'facility'
  | 'syllabus'
  | 'course-page'
  | 'sync'
  | 'today'
  | 'tomorrow'
  | 'dayafter'
  | 'holiday'
  | 'events'
  | 'course-allocation'
  | 'course-page-archive'

export const HUB_COMMANDS = [
  'profile',
  'marks',
  'grades',
  'attendance',
  'timetable',
  'receipts',
  'hostel',
  'cgpa',
  'exams',
  'exam-schedule',
  'calendar',
  'library-dues',
  'nightslip',
  'leave',
  'leave-status',
  'msg',
  'class-message',
  'da',
  'facility',
  'syllabus',
  'course-page',
  'sync',
  'today',
  'tomorrow',
  'dayafter',
  'holiday',
  'events',
  'course-allocation',
  'course-page-archive',
] as const satisfies HubVTOPCommand[]
