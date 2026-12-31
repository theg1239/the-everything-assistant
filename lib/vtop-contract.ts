import { z } from 'zod'
import { vtopFileSchema, vtopOptionSchema } from './vtop-schema'

const words = z.string().trim().min(1).max(200)
const semester = words
  .optional()
  .describe('semester by its full name, such as fall semester 2025-26, or list. omit for current')
export const recordInput = z.object({
  command: z.enum([
    'profile',
    'marks',
    'grades',
    'attendance',
    'timetable',
    'today',
    'tomorrow',
    'dayafter',
    'holiday',
    'calendar',
    'receipts',
    'hostel',
    'cgpa',
    'exams',
    'library-dues',
    'nightslip',
    'leave',
    'msg',
    'da',
    'facility',
    'events',
    'course-allocation',
  ]),
  semester,
  fresh: z.boolean().optional(),
  course: words.optional(),
  category: words.optional(),
})
export const fileInput = z.object({
  kind: z.enum(['materials', 'assignment', 'syllabus', 'archive']),
  course: words.optional(),
  faculty: words.optional(),
  semester,
  module: z.number().int().positive().optional(),
  topic: words.optional(),
  all: z.boolean().optional(),
})
export const requestInput = z.object({
  kind: z.enum(['leave', 'nightslip', 'facility']),
  place: words.optional().describe('Where they are going, or the venue of a night slip.'),
  reason: words.optional(),
  type: words.optional().describe('The kind of leave, or the facility they want to book.'),
  fromDate: z.iso.date().optional(),
  toDate: z.iso.date().optional(),
  fromTime: z.iso.time({ precision: -1 }).optional(),
  toTime: z.iso.time({ precision: -1 }).optional(),
})
const taskId = z.string().regex(/^[\w-]{16}$/)
export const requestChanges = requestInput.omit({ kind: true })
export const continueInput = z.object({
  taskId,
  answer: z.array(words).min(1).max(60).optional(),
  changes: requestChanges.optional(),
})
export const intent = z.union([recordInput, fileInput, requestInput])
export type Intent = z.infer<typeof intent>

export const studentAction = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('select'),
    ids: z.array(words).min(1).max(500),
    field: words.optional(),
  }),
  z.object({ action: z.literal('change'), field: words }),
  z.object({
    action: z.enum(['review', 'update']),
    fields: z.record(words, z.string().trim().max(500)),
  }),
  z.object({ action: z.enum(['submit', 'cancel', 'resume', 'edit']) }),
])
export const taskAction = z.object({
  taskId,
  revision: z.number().int().nonnegative(),
  event: studentAction,
})
export type StudentAction = z.infer<typeof studentAction>
const choice = z.object({
  field: z.string(),
  label: z.string(),
  picked: z.array(z.string()).optional(),
  options: z.array(vtopOptionSchema).optional(),
  multiple: z.boolean().optional(),
})
export type Choice = z.infer<typeof choice>
export const taskCard = z.object({
  taskId,
  revision: z.number(),
  command: z.string(),
  status: z.enum([
    'working',
    'select',
    'form',
    'review',
    'checking',
    'submitted',
    'refused',
    'unknown',
    'completed',
    'cancelled',
    'error',
    'link',
  ]),
  message: z.string(),
  field: z.string().optional(),
  multiple: z.boolean().optional(),
  options: z.array(vtopOptionSchema).optional(),
  choices: z.array(choice).optional(),
  fields: z
    .array(
      z.object({
        name: z.string(),
        label: z.string(),
        type: z.enum(['text', 'date', 'time', 'select']),
        value: z.string(),
        options: z.array(vtopOptionSchema).optional(),
      })
    )
    .optional(),
  files: z.array(vtopFileSchema).optional(),
  data: z.string().optional(),
  structured_data: z.json().optional(),
  attendance: z
    .array(
      z.object({
        title: z.string(),
        code: z.string(),
        rate: z.number(),
        counts: z.object({
          attended: z.number(),
          total: z.number(),
          hours: z.number().optional(),
          over: z.boolean().optional(),
        }),
      })
    )
    .optional(),
  errorKind: z.string().optional(),
})
export type TaskCard = z.infer<typeof taskCard>
