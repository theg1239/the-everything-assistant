import * as z from 'zod'
import capabilityManifest from '@/hub-capabilities.json'
import type { JsonValue } from '@/types/tools'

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

/** Every command the proxy exposes (cli-top v2.12.1 parity + legacy aliases). */
export const VTOP_COMMANDS = [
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
  'exam-schedule',
  'library-dues',
  'nightslip',
  'leave',
  'leave-status',
  'msg',
  'class-message',
  'da',
  'facility',
  'events',
  'syllabus',
  'course-page',
  'course-page-archive',
  'course-allocation',
] as const
export type VtopCommand = (typeof VTOP_COMMANDS)[number]

export const VTOP_STATUSES = [
  'completed',
  'needs_selection',
  'needs_input',
  'needs_confirmation',
  'cancelled',
  'error',
] as const
export type VtopStatus = (typeof VTOP_STATUSES)[number]

export const vtopOptionSchema = z.object({
  id: z.string(),
  index: z.number().optional(),
  label: z.string(),
  description: z.string().optional(),
  values: z.record(z.string(), z.string()).optional(),
})
export type VtopOption = z.infer<typeof vtopOptionSchema>

/**
 * A pending workflow step. `options` is the full list VTOP offered; continue with option ids.
 * `cliQuery` echoes a search cli-top itself ran that did not identify a single option.
 */
export const vtopStepSchema = z.object({
  id: z.string(),
  kind: z.enum(['select', 'input', 'confirm']),
  label: z.string(),
  prompt: z.string().optional(),
  multiple: z.boolean().optional(),
  inputType: z.string().optional(),
  format: z.string().optional(),
  description: z.string().optional(),
  cliQuery: z.string().optional(),
  options: z.array(vtopOptionSchema).optional(),
  summary: z.record(z.string(), jsonValueSchema).optional(),
})
export type VtopStep = z.infer<typeof vtopStepSchema>

export const vtopFileSchema = z.object({
  id: z.string(),
  name: z.string(),
  path: z.string().optional(),
  size: z.number(),
  contentType: z.string().optional(),
  url: z.string(),
  expiresAt: z.string().optional(),
})
export type VtopFile = z.infer<typeof vtopFileSchema>

export const vtopBundleSchema = z.object({
  id: z.string(),
  name: z.string(),
  count: z.number(),
  size: z.number(),
  url: z.string(),
  expiresAt: z.string().optional(),
})
export type VtopBundle = z.infer<typeof vtopBundleSchema>

export const vtopLinkSchema = z.object({ label: z.string(), url: z.string() })
export type VtopLink = z.infer<typeof vtopLinkSchema>

export const vtopProgressSchema = z.object({
  step: z.string(),
  label: z.string(),
  choice: z.string(),
  auto: z.boolean().optional(),
})
export type VtopProgress = z.infer<typeof vtopProgressSchema>

/** One proxy result (POST /vtop, /vtop/continue, MCP tool structuredContent). */
export const vtopProxyResultSchema = z
  .object({
    success: z.boolean(),
    status: z.enum(VTOP_STATUSES).optional(),
    command: z.string().nullish(),
    data: z.string().optional(),
    output: z.string().optional(),
    message: z.string().optional(),
    structured_data: jsonValueSchema.nullish(),
    messages: z.array(z.string()).optional(),
    links: z.array(vtopLinkSchema).optional(),
    files: z.array(vtopFileSchema).optional(),
    bundle: vtopBundleSchema.optional(),
    step: vtopStepSchema.optional(),
    continuation: z.string().optional(),
    progress: z.array(vtopProgressSchema).optional(),
    tables: z
      .array(z.object({ headers: z.array(z.string()), rows: z.array(z.array(z.string())) }))
      .optional(),
    meta: jsonValueSchema.optional(),
    error: z.string().optional(),
    errorKind: z.string().optional(),
    retryable: z.boolean().optional(),
    requiresCredentials: z.boolean().optional(),
    field: z.string().optional(),
    /** On an `invalid_input` choice: the option ids that would have been accepted. */
    validIds: z.array(z.string()).optional(),
  })
  .loose()
export type VtopProxyResult = z.infer<typeof vtopProxyResultSchema>

/** Error bodies from the proxy (auth failures, validation errors, legacy shapes). */
export const vtopProxyErrorSchema = z
  .object({
    error: z.string().optional(),
    errorKind: z.string().optional(),
    message: z.string().optional(),
    retryable: z.boolean().optional(),
    requiresCredentials: z.boolean().optional(),
    field: z.string().optional(),
    validIds: z.array(z.string()).optional(),
  })
  .loose()

const manifestEntrySchema = z
  .object({ command: z.string(), params: z.array(z.string()).optional() })
  .loose()

/** Allowed flag names per command, from the shared hub-capabilities.json manifest. */
const PARAMS_BY_COMMAND: ReadonlyMap<string, readonly string[]> = new Map(
  z
    .array(manifestEntrySchema)
    .parse(capabilityManifest)
    .map(entry => [entry.command, entry.params ?? []])
)

export function vtopParamsFor(command: string): readonly string[] {
  return PARAMS_BY_COMMAND.get(command) ?? []
}

export const isPendingVtopStatus = (status: VtopStatus | undefined) =>
  status === 'needs_selection' || status === 'needs_input' || status === 'needs_confirmation'

export const formatBytes = (size: number) =>
  size >= 1024 * 1024
    ? `${(size / 1024 / 1024).toFixed(1)} MB`
    : size >= 1024
      ? `${Math.round(size / 1024)} KB`
      : `${size} B`
