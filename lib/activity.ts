import type { ToolCall } from './chat-message'
import { isRecord } from './json'
import { isVtopTool } from './sanitize-tools'

const records: Record<string, string> = {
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
  msg: 'messages',
  cgpa: 'cgpa',
  facility: 'facilities',
  profile: 'profile',
  'library-dues': 'library dues',
  exams: 'exams',
  'exam-schedule': 'exams',
  calendar: 'calendar',
  holiday: 'holidays',
  receipts: 'fee receipts',
  hostel: 'hostel',
  leave: 'leave requests',
  nightslip: 'night slips',
  'course-allocation': 'course allocation',
}

const lookups: Record<string, [live: string, title?: string]> = {
  findPastPapers: ['finding past papers', 'past papers'],
  getSyllabus: ['finding the syllabus', 'syllabus'],
  readDocuments: ['reading the files'],
  getMessMenu: ['checking the mess menu', 'mess menu'],
  getMensMealPlan: ['checking the mess menu', 'mess menu'],
  getWomensMealPlan: ['checking the mess menu', 'mess menu'],
  getCourseInfo: ['checking courses', 'courses'],
  getFacultyInfo: ['finding faculty', 'faculty'],
  getCampusInfo: ['checking the map', 'campus map'],
  gravitasEvents: ['checking events', 'events'],
  gravitasEventRegistration: ['checking events', 'event registration'],
  getPlacementInfo: ['checking placements', 'placements'],
  planTimetable: ['planning your timetable'],
  webSearch: ['searching the web'],
  web_search: ['searching the web'],
  webExtract: ['reading a web page'],
}

export function cardTitle(toolName: string, command: string) {
  return isVtopTool(toolName) ? records[command] : lookups[toolName]?.[1]
}

export function activity(tools: ToolCall[]): string | undefined {
  for (const { toolName, args, result, state } of tools) {
    if (isRecord(result) && result.status === 'working' && !result.taskId) {
      if (typeof result.message === 'string') return result.message
    } else if (state !== 'call' && state !== 'partial-call') continue
    if (isVtopTool(toolName)) return `checking ${records[String(args?.command)] ?? 'VTOP'}`
    if (lookups[toolName]) return lookups[toolName][0]
  }
  return undefined
}
