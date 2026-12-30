import { z } from 'zod'

export interface UIStreamResult {
  text: string
  reasoning: string
  toolResults: unknown[]
  error?: string
  invalidEvents: number
}

export interface ParseUIStreamOptions {
  onWarning?: (message: string) => void
}

const uiStreamEventSchema = z.looseObject({
  type: z.string(),
})

const textDeltaSchema = z.looseObject({
  type: z.literal('text-delta'),
  delta: z.string(),
})

const reasoningDeltaSchema = z.looseObject({
  type: z.literal('reasoning-delta'),
  delta: z.string(),
})

const errorEventSchema = z.looseObject({
  type: z.literal('error'),
  errorText: z.string().optional(),
  error: z.string().optional(),
})

const toolOutputSchema = z.looseObject({
  type: z.union([z.literal('tool-output-available'), z.literal('tool-result')]),
})

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null

export function extractMessageFromToolResults(toolResults: unknown[]): string {
  for (const item of toolResults) {
    if (!isRecord(item)) continue
    const payload = item.output ?? item.result ?? item.data ?? item
    if (!isRecord(payload)) continue

    for (const key of ['message', 'formatted_content', 'summary', 'content', 'text']) {
      const value = payload[key]
      if (typeof value === 'string' && value.trim()) {
        return value.trim()
      }
    }
  }
  return ''
}

export async function readUIStream(
  body: ReadableStream<Uint8Array> | AsyncIterable<Uint8Array | string> | null,
  options: ParseUIStreamOptions = {}
): Promise<UIStreamResult> {
  const warn = options.onWarning ?? ((message: string) => console.warn(message))
  let text = ''
  let reasoning = ''
  const toolResults: unknown[] = []
  let error: string | undefined
  let invalidEvents = 0
  let done = false

  const processEvent = (rawEvent: string): void => {
    if (done) return
    const dataLines: string[] = []
    for (const line of rawEvent.split('\n')) {
      if (!line || line.startsWith(':')) continue
      if (line.startsWith('data:')) {
        const value = line.slice(5)
        dataLines.push(value.startsWith(' ') ? value.slice(1) : value)
      }
    }
    if (dataLines.length === 0) return

    const payload = dataLines.join('\n').trim()
    if (!payload) return
    if (payload === '[DONE]') {
      done = true
      return
    }

    let parsedJson: unknown
    try {
      parsedJson = JSON.parse(payload)
    } catch {
      invalidEvents += 1
      warn('ignoring broken SSE JSON event')
      return
    }

    const base = uiStreamEventSchema.safeParse(parsedJson)
    if (!base.success) {
      invalidEvents += 1
      warn('ignoring SSE event without string type')
      return
    }

    switch (base.data.type) {
      case 'text-delta': {
        const parsed = textDeltaSchema.safeParse(parsedJson)
        if (!parsed.success) {
          invalidEvents += 1
          warn('ignoring malformed text-delta event')
          return
        }
        text += parsed.data.delta
        break
      }
      case 'reasoning-delta': {
        const parsed = reasoningDeltaSchema.safeParse(parsedJson)
        if (!parsed.success) {
          invalidEvents += 1
          warn('ignoring malformed reasoning-delta event')
          return
        }
        reasoning += parsed.data.delta
        break
      }
      case 'tool-output-available':
      case 'tool-result': {
        const parsed = toolOutputSchema.safeParse(parsedJson)
        if (parsed.success) {
          toolResults.push(parsed.data)
        }
        break
      }
      case 'error': {
        const parsed = errorEventSchema.safeParse(parsedJson)
        if (!parsed.success) {
          invalidEvents += 1
          warn('ignoring malformed error event')
          return
        }
        const message = parsed.data.errorText || parsed.data.error || 'Stream error'
        error = error ?? message
        break
      }
      default:
        break
    }
  }

  if (!body) {
    return { text: '', reasoning: '', toolResults: [], error: undefined, invalidEvents: 0 }
  }

  const decoder = new TextDecoder()
  let buffer = ''
  let pendingCr = false

  const pushText = (chunkText: string): void => {
    let normalized = chunkText
    if (pendingCr) {
      if (normalized.startsWith('\n')) normalized = normalized.slice(1)
      pendingCr = false
    }
    if (normalized.endsWith('\r')) {
      pendingCr = true
      normalized = `${normalized.slice(0, -1)}\n`
    }
    buffer += normalized.replace(/\r\n/g, '\n').replace(/\r/g, '\n')
    let boundary = buffer.indexOf('\n\n')
    while (boundary !== -1 && !done) {
      const rawEvent = buffer.slice(0, boundary)
      buffer = buffer.slice(boundary + 2)
      processEvent(rawEvent)
      boundary = buffer.indexOf('\n\n')
    }
  }

  if ('getReader' in body && typeof body.getReader === 'function') {
    const reader = body.getReader()
    try {
      while (!done) {
        const { value, done: streamDone } = await reader.read()
        if (streamDone) break
        if (value) pushText(decoder.decode(value, { stream: true }))
      }
    } finally {
      reader.releaseLock()
    }
  } else {
    for await (const chunk of body as AsyncIterable<Uint8Array | string>) {
      if (done) break
      if (typeof chunk === 'string') {
        pushText(chunk)
      } else {
        pushText(decoder.decode(chunk, { stream: true }))
      }
    }
  }

  if (!done) {
    pushText(decoder.decode())
    if (buffer.trim()) {
      processEvent(buffer)
    }
  }

  const finalText = text.trim() || extractMessageFromToolResults(toolResults)
  return {
    text: finalText,
    reasoning: reasoning.trim(),
    toolResults,
    error,
    invalidEvents,
  }
}

export async function readPlainTextStream(
  body: ReadableStream<Uint8Array> | AsyncIterable<Uint8Array | string> | null
): Promise<string> {
  if (!body) return ''
  const decoder = new TextDecoder()
  let result = ''

  if ('getReader' in body && typeof body.getReader === 'function') {
    const reader = body.getReader()
    try {
      while (true) {
        const { value, done } = await reader.read()
        if (done) break
        if (value) result += decoder.decode(value, { stream: true })
      }
    } finally {
      reader.releaseLock()
    }
  } else {
    for await (const chunk of body as AsyncIterable<Uint8Array | string>) {
      result += typeof chunk === 'string' ? chunk : decoder.decode(chunk, { stream: true })
    }
  }

  return (result + decoder.decode()).trim()
}
