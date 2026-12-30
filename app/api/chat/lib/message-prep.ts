import { answerText } from '@/lib/answers/parse'
import type { FilePart, ModelMessage, TextPart } from 'ai'

import type { LegacyAttachment, LegacyMessage } from '@/lib/ai-message-conversion'
import { isRecord, readString, type UnknownRecord } from './tool-helpers'

/** The parts of a tool invocation/result this module reads. */
type ToolInvocationLike = {
  toolName?: string
  args?: unknown
  result?: unknown
}

const records = (value: unknown): UnknownRecord[] =>
  Array.isArray(value) ? value.filter(isRecord) : []

const nonEmptyArray = (value: unknown): unknown[] | null =>
  Array.isArray(value) && value.length > 0 ? value : null

/**
 * A pending VTOP workflow step as JSON for the model's context: chat history reaches the model
 * as text, and the next turn needs the continuation token and the offered option ids to continue
 * (e.g. when the user replies "the second one").
 */
function describeVTOPPendingStep(payload: UnknownRecord, command: string): string | null {
  const status = readString(payload, 'status')
  if (status !== 'needs_selection' && status !== 'needs_input' && status !== 'needs_confirmation') {
    return null
  }
  const step = isRecord(payload.step) ? payload.step : null
  return JSON.stringify({
    command,
    status,
    continuation: readString(payload, 'continuation') ?? null,
    step: step
      ? {
          id: readString(step, 'id'),
          kind: readString(step, 'kind'),
          label: readString(step, 'label'),
          prompt: readString(step, 'prompt'),
          multiple: step.multiple === true,
          format: readString(step, 'format'),
          options: records(step.options).map(option => ({
            id: readString(option, 'id'),
            label: readString(option, 'label'),
            ...(readString(option, 'description')
              ? { description: readString(option, 'description') }
              : {}),
          })),
          ...(isRecord(step.summary) ? { summary: step.summary } : {}),
        }
      : null,
    nextAction: readString(payload, 'nextAction'),
  })
}

function describeVTOPPayload(payload: UnknownRecord, command: string): string {
  const pendingStep = describeVTOPPendingStep(payload, command)
  if (pendingStep) return pendingStep
  const formatted = readString(payload, 'formatted_content')
  if (formatted) return formatted
  const summary = readString(payload, 'summary')
  if (summary) return summary

  const rawData = payload.data || payload.output
  if (!rawData) return ''
  if (typeof rawData === 'string') {
    return rawData.substring(0, 500) + (rawData.length > 500 ? '...' : '')
  }
  if (Array.isArray(rawData)) {
    return `Retrieved ${rawData.length} items for ${command}`
  }
  return `Retrieved ${command} data from VTOP`
}

function buildToolContextFromInvocation(toolCall: ToolInvocationLike): string {
  const result = isRecord(toolCall.result) ? toolCall.result : null
  if (!result) return ''

  if (toolCall.toolName === 'knowledgeBase' && result.success && result.chunks) {
    const knowledgeContext = records(result.chunks)
      .map(chunk => (typeof chunk.content === 'string' ? chunk.content : '').trim())
      .filter(Boolean)
      .join('\n\n')
      .slice(0, 6000)

    if (knowledgeContext) {
      return `\n\n[INTERNAL - KNOWLEDGE BASE]:\n${knowledgeContext}\n\nUse this to answer the user. Do not include this block in your response.`
    }
    return ''
  }

  if (toolCall.toolName === 'queryVTOP' && result.success) {
    const args = isRecord(toolCall.args) ? toolCall.args : null
    const command = readString(result, 'command') || readString(args, 'command') || 'data'
    const dataContext = describeVTOPPayload(result, command)

    return dataContext
      ? `\n\n[INTERNAL - VTOP ${command.toUpperCase()}]:\n${dataContext}\n\nUse this to answer the user. Do not include this block in your response.`
      : ''
  }

  const papers = nonEmptyArray(result.papers)
  if (papers) {
    return `\n\n[INTERNAL - PAPERS]: ${papers.length} paper links returned. Contents have not been read. Do not include this block in your response.`
  }

  const faculty = nonEmptyArray(result.faculty)
  if (faculty) {
    return `\n\n[INTERNAL - FACULTY]: Found ${faculty.length} faculty members. Do not include this block in your response.`
  }

  const companies = nonEmptyArray(result.companies)
  if (companies) {
    return `\n\n[INTERNAL - COMPANIES]: Found ${companies.length} companies. Do not include this block in your response.`
  }

  const data = isRecord(result.data) ? result.data : null
  if (data?.todayMenu) {
    return `\n\n[INTERNAL - MESS MENU]: Retrieved menu for ${String(data.messType)}. Do not include this block in your response.`
  }

  const issueUrl = readString(result, 'issueUrl')
  if (
    (toolCall.toolName === 'submitFeedback' || toolCall.toolName === 'contributeKnowledge') &&
    issueUrl
  ) {
    return `\n\n[INTERNAL - META]: Feedback logged at ${issueUrl}. Do not include this block in your response.`
  }

  return ''
}

export function enhanceMessagesWithToolContext(messages: LegacyMessage[]): LegacyMessage[] {
  return messages.map(message => {
    if (message.role !== 'assistant' || !message.toolInvocations?.length) return message
    const context = message.toolInvocations.map(buildToolContextFromInvocation).join('')
    return { ...message, content: message.content + context }
  })
}

/**
 * Exact types only: for any other type the SDK downloads the client-supplied URL into the
 * Worker's memory instead of letting OpenAI fetch it.
 */
const MODEL_MEDIA_TYPES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
])

const isModelAttachment = (attachment: LegacyAttachment) =>
  MODEL_MEDIA_TYPES.has(attachment.contentType ?? '')

export function prepareFinalMessages(history: LegacyMessage[]) {
  const messages: ModelMessage[] = []
  for (const m of enhanceMessagesWithToolContext(history)) {
    if (m.role === 'assistant' && m.metadata?.retryable) continue
    const text = m.content
    if (m.role === 'assistant') {
      const content = answerText(text)
      if (content.trim()) messages.push({ role: 'assistant', content })
      continue
    }
    if (m.role !== 'user') continue
    const parts: Array<TextPart | FilePart> = []
    if (text.trim()) parts.push({ type: 'text', text })

    for (const att of m.attachments ?? []) {
      const contentType = att.contentType
      if (contentType && isModelAttachment(att)) {
        // The SDK resolves URL strings itself (downloading only when the model needs bytes).
        parts.push({ type: 'file', data: att.url, mediaType: contentType })
      }
    }

    if (parts.length) messages.push({ role: 'user', content: parts })
  }
  return messages
}
