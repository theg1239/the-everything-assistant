'use strict'

const { z } = require('zod')

const tableSchema = z
  .object({
    heading: z.string().optional(),
    courseCode: z.string().optional(),
    total: z.string().optional(),
    headers: z.array(z.string()).default([]),
    rows: z.array(z.array(z.string())).default([]),
    hasIndex: z.boolean().default(false),
  })
  .loose()

const selectionRequestSchema = z
  .object({
    subject: z.string(),
    query: z.string().optional(),
    message: z.string().optional(),
    table: tableSchema,
  })
  .loose()

const errorSchema = z.object({
  kind: z.string(),
  message: z.string().default(''),
  field: z.string().optional(),
  missing: z.boolean().optional(),
  options: z.array(z.object({ value: z.string(), label: z.string() })).optional(),
})

const structuredSchema = z
  .object({
    links: z.array(z.object({ url: z.url({ protocol: /^https?$/ }), label: z.string() })).optional(),
    tables: z.array(tableSchema).optional(),
    selection_requests: z.array(selectionRequestSchema).optional(),
    messages: z.array(z.string()).optional(),
    results: z.array(z.unknown()).optional(),
  })
  .loose()

const syncEntrySchema = z
  .object({
    command: z.string(),
    success: z.boolean(),
    output: z.string().optional(),
    structured_data: structuredSchema.nullish(),
    error: errorSchema.nullish(),
  })
  .loose()

const envelopeSchema = z
  .object({
    success: z.boolean(),
    command: z.string(),
    version: z.string().optional(),
    requested_at: z.string().optional(),
    completed_at: z.string().optional(),
    duration_ms: z.number().optional(),
    reg_no: z.string().optional(),
    flags: z.record(z.string(), z.string()).optional(),
    output: z.string().optional(),
    structured_data: structuredSchema.nullish(),
    error: errorSchema.nullish(),
  })
  .loose()

function parseEnvelope(stdout) {
  const text = String(stdout || '')
  const lines = text.split(/\r?\n/)
  for (let i = lines.length - 1; i >= 0; i--) {
    const line = lines[i].trim()
    if (!line.startsWith('{')) continue
    let json
    try {
      json = JSON.parse(line)
    } catch {
      continue
    }
    const parsed = envelopeSchema.safeParse(json)
    if (!parsed.success) {
      return { envelope: null, problem: 'envelope failed validation' }
    }
    return { envelope: parsed.data }
  }
  return { envelope: null, problem: 'no JSON envelope in output' }
}

function parseSyncEntries(structured) {
  const results = Array.isArray(structured?.results) ? structured.results : []
  return results.flatMap(entry => {
    const parsed = syncEntrySchema.safeParse(entry)
    return parsed.success ? [parsed.data] : []
  })
}

module.exports = { parseEnvelope, parseSyncEntries, envelopeSchema, selectionRequestSchema, tableSchema }
