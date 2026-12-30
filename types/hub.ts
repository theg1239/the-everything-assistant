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

/**
 * Result of `refreshVTOPSnapshotAction`. Credential failures come back as data (not a thrown
 * error) because Next.js strips server-action error messages in production.
 */
export type HubVTOPRefreshResult =
  | { ok: true; snapshot: PersonalHubSnapshot }
  | {
      ok: false
      /** The stored VTOP login is missing or was rejected; the UI should prompt a re-link. */
      requiresCredentials: boolean
      errorKind?: string
      error: string
    }

/** Result of `syncHubSnapshotsBatch`: one proxy /sync call for many commands. */
export type HubSyncBatchResult = {
  state: PersonalHubState
  updated: HubVTOPCommand[]
  failed: { command: HubVTOPCommand; error: string }[]
  /** The stored VTOP login is missing or was rejected; the UI should prompt a re-link. */
  requiresCredentials: boolean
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

export type VTOPCredentialPayload = {
  username: string
  encryptedPassword: string
}
