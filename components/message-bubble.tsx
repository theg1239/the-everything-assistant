'use client'

import { answerStart, hasAnswerTag } from '@/lib/answers/detect'
import { webUrl, imageUrl } from '@/lib/output-url'
import dynamic from 'next/dynamic'
import type { Segment } from './interactive-answer'
import { ChatMarkdown } from './chat-markdown'
import { SourceUrlPart } from './message-parts/source-url-part'
import { AnswerMusic } from './music/answer-music'
import { MessageActions } from './message-actions'
import { lazy, Suspense, memo, useMemo, useState, useId, type ComponentProps } from 'react'
import type { LegacyMessage } from '@/lib/ai-message-conversion'
import { Book, Paper, Pencil, Retry } from '@/components/icons'
import { generateId, isToolUIPart } from 'ai'
import type { Attachment } from '@/types/attachment'

const InteractiveAnswer = lazy(() => import('./interactive-answer'))
const ToolCallDisplay = dynamic(() =>
  import('./tool-call-display').then(mod => mod.ToolCallDisplay)
)

export type NormalizedToolInvocation = {
  toolCallId: string
  toolName: string
  args?: Record<string, unknown>
  result?: unknown
  state?: 'partial-call' | 'call' | 'result' | 'error'
  error?: string
  providerExecuted?: boolean
}

/** Item currently maximized inside an artifact; owned by ToolCallDisplay/ArtifactDisplay. */
export type MaximizedItem = NonNullable<ComponentProps<typeof ToolCallDisplay>['maximizedItem']>

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null

const readString = (value: unknown): string | undefined =>
  typeof value === 'string' ? value : undefined

const readAttachmentName = (metadata: unknown): string | undefined =>
  isRecord(metadata) ? readString(metadata.attachmentName) : undefined

const mapUiStateToLegacyState = (state?: string): NormalizedToolInvocation['state'] => {
  switch (state) {
    case 'input-streaming':
      return 'partial-call'
    case 'input-available':
      return 'call'
    case 'output-error':
      return 'error'
    case 'output-available':
    default:
      return 'result'
  }
}

const deriveToolNameFromType = (type?: string, fallback = 'tool') => {
  if (!type) return fallback
  if (type.startsWith('tool-')) return type.replace('tool-', '')
  return fallback
}

const normalizeToolInvocations = (message: LegacyMessage): NormalizedToolInvocation[] => {
  const normalized: NormalizedToolInvocation[] = []
  const seen = new Set<string>()

  if (Array.isArray(message.parts)) {
    message.parts.forEach((part, index) => {
      if (!part || typeof part !== 'object' || typeof part.type !== 'string') return
      if (!isToolUIPart(part)) return
      // Persisted parts may still carry legacy `toolName` / `args` / `result` fields.
      const raw: Record<string, unknown> = part

      const toolName =
        typeof raw.toolName === 'string'
          ? raw.toolName
          : deriveToolNameFromType(part.type, `tool-${index}`)
      const toolCallId = part.toolCallId || `${toolName}-${message.id || 'message'}-${index}`
      const input = part.input ?? raw.args

      const invocation: NormalizedToolInvocation = {
        toolCallId,
        toolName,
        args: isRecord(input) ? input : undefined,
        result: part.output ?? raw.result,
        state: mapUiStateToLegacyState(part.state),
        error: part.errorText,
        providerExecuted: part.providerExecuted,
      }

      normalized.push(invocation)
      seen.add(toolCallId)
    })
  }

  if (Array.isArray(message.toolInvocations)) {
    message.toolInvocations.forEach((tool, index) => {
      const toolCallId = tool.toolCallId || generateId()
      if (seen.has(toolCallId)) return
      normalized.push({
        toolCallId,
        toolName: tool.toolName || `tool-${index}`,
        args: tool.args,
        result: tool.result,
        state: tool.state,
        error: tool.error,
        providerExecuted:
          'providerExecuted' in tool && typeof tool.providerExecuted === 'boolean'
            ? tool.providerExecuted
            : undefined,
      })
      seen.add(toolCallId)
    })
  }

  return normalized
}

interface MessageBubbleProps {
  message: LegacyMessage
  chatId?: string
  isLoading?: boolean
  isGuest?: boolean
  onGuestSignInForQuestion?: (question: string) => void
  onCreateCanvas?: (content: string) => void
  onLoginClick?: () => void
  onPlacementSearch?: (company: string) => void
  maximizedItem?: MaximizedItem | null
  onAsk?: (text: string) => void
  onRevise?: (message: LegacyMessage, text?: string) => void
}

function ReasoningPanel({ text, isStreaming }: { text: string; isStreaming: boolean }) {
  const id = useId()
  return (
    <details className="text-sm text-muted-foreground">
      <summary className="min-h-11 cursor-pointer py-3">
        {isStreaming ? <span className="shimmer">thinking</span> : 'thoughts'}
      </summary>
      <div className="ml-5">
        <ChatMarkdown id={id} content={text} />
      </div>
    </details>
  )
}

const PureMessageBubble = ({
  message,
  chatId,
  isLoading,
  isGuest = false,
  onGuestSignInForQuestion,
  onCreateCanvas,
  onLoginClick,
  onPlacementSearch,
  maximizedItem,
  onAsk,
  onRevise,
}: MessageBubbleProps) => {
  const isUser = message.role === 'user'
  const [editing, setEditing] = useState(false)
  const status = message.metadata?.status
  const interrupted = message.metadata?.retryable === true
  const placeholder =
    interrupted && ['reply interrupted. try again.', 'stopped.'].includes(message.content.trim())

  const toolInvocations = useMemo(
    () => normalizeToolInvocations(message),
    [message, message.parts, message.toolInvocations]
  )

  const visibleToolCalls = useMemo(() => {
    const filtered =
      toolInvocations?.filter(
        t =>
          t.toolName !== 'knowledgeBase' &&
          t.toolName !== 'saveMemory' &&
          t.toolName !== 'askToSignIn'
      ) || []

    return filtered
  }, [toolInvocations])

  const reasoningParts = useMemo(
    () =>
      (message.parts || []).flatMap(part =>
        part?.type === 'reasoning' && typeof part.text === 'string' ? [part] : []
      ),
    [message.parts]
  )

  const reasoningText = useMemo(() => {
    if (!reasoningParts.length) return ''
    return reasoningParts
      .map(part => part.text.trim())
      .filter(Boolean)
      .join('\n\n')
  }, [reasoningParts])

  const attachments = useMemo(() => {
    const partFiles: Attachment[] = (message.parts ?? []).flatMap((part): Attachment[] => {
      if (typeof part !== 'object' || part === null || part.type !== 'file') return []
      // Stored file parts may use legacy shapes (`name`, nested `file`, attachmentName metadata).
      const filePart: Record<string, unknown> = part
      const nested = isRecord(filePart.file) ? filePart.file : undefined
      const url = readString(filePart.url) ?? readString(nested?.url)
      const mediaType = readString(filePart.mediaType) ?? readString(nested?.mediaType)
      if (!url || !mediaType) return []
      const attachmentName =
        readString(filePart.filename) ||
        readAttachmentName(filePart.providerMetadata) ||
        readAttachmentName(filePart.providerOptions) ||
        readString(filePart.name) ||
        readString(nested?.filename) ||
        readAttachmentName(nested?.providerMetadata) ||
        readAttachmentName(nested?.providerOptions) ||
        readString(nested?.name) ||
        null
      return [
        {
          url,
          name: attachmentName,
          contentType: mediaType,
        },
      ]
    })

    const legacyAttachments: Attachment[] = (message.attachments ?? []).map(att => ({
      url: att.url,
      name: att.name ?? undefined,
      contentType: att.contentType ?? '',
    }))

    const mapped = [...partFiles, ...legacyAttachments].filter(att => att.url && att.contentType)
    const seen = new Set<string>()
    return mapped.filter(att => {
      if (seen.has(att.url)) return false
      seen.add(att.url)
      return true
    })
  }, [message.parts, message.attachments])

  const hasContent = useMemo(() => {
    return message.content && message.content.trim() !== ''
  }, [message.content])

  const hasVisibleToolCalls = useMemo(() => {
    return visibleToolCalls.length > 0
  }, [visibleToolCalls.length])

  const hasKnowledgeBaseInProgress = useMemo(() => {
    return toolInvocations?.some(t => t.toolName === 'knowledgeBase' && t.state !== 'result')
  }, [toolInvocations])

  // Build ordered render segments from message.parts
  // Reasoning is shown inline where it appears in the conversation flow
  const orderedSegments = useMemo(() => {
    const segments: Segment[] = []

    if (!Array.isArray(message.parts) || message.parts.length === 0) {
      // Fallback: no parts, use legacy structure
      if (reasoningText) {
        segments.push({ type: 'reasoning', reasoningText })
      }
      if (hasVisibleToolCalls) {
        segments.push({ type: 'tools', toolCalls: visibleToolCalls })
      }
      if (hasContent) {
        segments.push({ type: 'text', content: message.content })
      }
      return segments
    }

    let currentTextContent = ''
    let currentReasoningContent = ''
    let currentToolCalls: NormalizedToolInvocation[] = []
    let currentSources: { url: string; title?: string }[] = []
    const seenToolCallIds = new Set<string>()
    const seenSourceUrls = new Set<string>()

    const flushText = () => {
      if (currentTextContent.trim()) {
        segments.push({ type: 'text', content: currentTextContent })
        currentTextContent = ''
      }
    }

    const flushReasoning = () => {
      if (currentReasoningContent.trim()) {
        segments.push({ type: 'reasoning', reasoningText: currentReasoningContent.trim() })
        currentReasoningContent = ''
      }
    }

    const flushTools = () => {
      if (currentToolCalls.length > 0) {
        segments.push({ type: 'tools', toolCalls: [...currentToolCalls] })
        currentToolCalls = []
      }
    }

    const flushSources = () => {
      const fresh = currentSources.filter(s => {
        if (seenSourceUrls.has(s.url)) return false
        seenSourceUrls.add(s.url)
        return true
      })
      if (fresh.length > 0) {
        segments.push({ type: 'sources', sources: fresh })
      }
      currentSources = []
    }

    for (const part of message.parts) {
      if (!part || typeof part !== 'object') continue

      const partType = part.type

      // Handle reasoning - inline where it appears
      if (part.type === 'reasoning' && typeof part.text === 'string') {
        const reasoningPartText = part.text.trim()
        if (reasoningPartText) {
          // Flush text/tools before reasoning to maintain order
          flushText()
          flushTools()
          // Accumulate consecutive reasoning
          currentReasoningContent += (currentReasoningContent ? '\n\n' : '') + reasoningPartText
        }
        continue
      }

      // Handle text parts
      if (part.type === 'text' && typeof part.text === 'string') {
        // Flush reasoning and tools before text
        flushReasoning()
        flushTools()
        currentTextContent += (currentTextContent ? '\n\n' : '') + part.text
        continue
      }

      // Handle source-url citation parts collect them to render as chips
      // after the surrounding text via the shared SourceUrlPart component.
      if (part.type === 'source-url') {
        const url = part.url
        if (url) {
          flushReasoning()
          flushTools()
          const title = part.title
          currentSources.push({ url, title })
        }
        continue
      }

      // Handle tool invocations
      if (typeof partType === 'string' && isToolUIPart(part)) {
        // Persisted parts may still carry a legacy `toolName` field on static tool parts.
        const raw: Record<string, unknown> = part
        const legacyToolName = typeof raw.toolName === 'string' ? raw.toolName : undefined
        const toolCallId = part.toolCallId || legacyToolName

        // Skip hidden tools
        const toolName = legacyToolName || deriveToolNameFromType(partType, 'tool')
        if (
          toolName === 'knowledgeBase' ||
          toolName === 'saveMemory' ||
          toolName === 'musicPlayer' ||
          toolName === 'askToSignIn'
        ) {
          continue
        }

        // Skip duplicates
        if (toolCallId && seenToolCallIds.has(toolCallId)) continue
        if (toolCallId) seenToolCallIds.add(toolCallId)

        // Find the matching normalized tool invocation
        const normalizedTool = visibleToolCalls.find(
          t =>
            t.toolCallId === toolCallId ||
            (t.toolName === toolName && !seenToolCallIds.has(t.toolCallId))
        )

        if (normalizedTool) {
          // Flush reasoning and text before adding tool
          flushReasoning()
          flushText()
          currentToolCalls.push(normalizedTool)
        }
        continue
      }
    }

    // Flush remaining content in order
    flushReasoning()
    flushTools()
    flushText()
    flushSources()

    // If we have tool calls that weren't in parts (legacy toolInvocations), add them
    const segmentToolIds = new Set(
      segments
        .filter(s => s.type === 'tools')
        .flatMap(s => s.toolCalls?.map(t => t.toolCallId) || [])
    )
    const remainingTools = visibleToolCalls.filter(t => !segmentToolIds.has(t.toolCallId))
    if (remainingTools.length > 0) {
      // Insert remaining tools at the appropriate position (after any initial reasoning)
      const firstTextIdx = segments.findIndex(s => s.type === 'text')
      const insertIdx = firstTextIdx >= 0 ? firstTextIdx : segments.length
      segments.splice(insertIdx, 0, { type: 'tools', toolCalls: remainingTools })
    }

    return segments
  }, [
    message.parts,
    message.content,
    reasoningText,
    visibleToolCalls,
    hasContent,
    hasVisibleToolCalls,
  ])

  const signInRequest = toolInvocations?.find(t => t.toolName === 'askToSignIn')?.result
  const guestPersonalQuestion = isRecord(signInRequest)
    ? readString(signInRequest.question)
    : undefined

  if (!isUser && !hasContent && !guestPersonalQuestion && !interrupted) {
    const playsMusic = toolInvocations?.some(
      t => t.toolName === 'musicPlayer' && isRecord(t.result) && t.result.action
    )
    if (!hasVisibleToolCalls && !hasKnowledgeBaseInProgress && !reasoningText && !playsMusic) {
      return null
    }
  }

  return (
    <div className="flex min-w-0 flex-col gap-2" data-role={message.role}>
      {/* Render ordered segments for assistant messages */}
      {!isUser && !message.metadata?.sharedHistory && (
        <AnswerMusic toolInvocations={toolInvocations} live={!!isLoading} />
      )}

      {!isUser &&
        (() => {
          const render = (segment: Segment, idx: number) => {
            if (segment.type === 'reasoning' && segment.reasoningText) {
              return (
                <ReasoningPanel
                  key={`reasoning-${idx}`}
                  text={segment.reasoningText}
                  isStreaming={!!isLoading}
                />
              )
            }

            if (segment.type === 'tools' && segment.toolCalls && segment.toolCalls.length > 0) {
              return (
                <ToolCallDisplay
                  key={`tools-${idx}-${segment.toolCalls[0]?.toolCallId || idx}`}
                  toolCalls={segment.toolCalls}
                  onLoginClick={onLoginClick}
                  onPlacementSearch={onPlacementSearch}
                  maximizedItem={maximizedItem}
                />
              )
            }

            if (segment.type === 'text' && segment.content && !placeholder) {
              return (
                <div key={`text-${idx}`} className="flex flex-col gap-4 min-w-0 break-words">
                  <ChatMarkdown
                    id={`${message.id}-${idx}`}
                    content={segment.content}
                    isAnimating={isLoading && message.role === 'assistant'}
                  />
                </div>
              )
            }

            if (segment.type === 'sources' && segment.sources && segment.sources.length > 0) {
              return (
                <details key={`sources-${idx}`} className="text-sm text-muted-foreground">
                  <summary className="flex min-h-11 cursor-pointer items-center gap-2">
                    <Book size={16} />
                    {segment.sources.length} {segment.sources.length === 1 ? 'source' : 'sources'}
                  </summary>
                  <div className="grid gap-2 [grid-template-columns:repeat(auto-fit,minmax(min(100%,12rem),1fr))]">
                    {segment.sources.map(source => (
                      <SourceUrlPart key={source.url} url={source.url} title={source.title} />
                    ))}
                  </div>
                </details>
              )
            }

            return null
          }
          if (orderedSegments.some(s => s.content && hasAnswerTag(s.content))) {
            const prefix = orderedSegments.map((segment, index) =>
              render(
                segment.content
                  ? { ...segment, content: segment.content.split(answerStart, 1)[0] }
                  : segment,
                index
              )
            )
            return (
              <Suspense fallback={prefix}>
                <InteractiveAnswer
                  id={message.id}
                  segments={orderedSegments}
                  render={render}
                  ask={message.metadata?.sharedHistory ? undefined : onAsk}
                />
              </Suspense>
            )
          }
          return orderedSegments.map(render)
        })()}

      {isUser &&
        (editing && onRevise ? (
          <form
            className="rounded-[18px] bg-secondary p-3"
            onSubmit={event => {
              event.preventDefault()
              const text = String(new FormData(event.currentTarget).get('question') ?? '').trim()
              if (text) {
                setEditing(false)
                onRevise(message, text)
              }
            }}
            onKeyDown={event => {
              if (event.key === 'Escape') setEditing(false)
            }}
          >
            <textarea
              className="w-full resize-y rounded-[10px] bg-well p-3 shadow-press"
              name="question"
              aria-label="edit question"
              required
              autoFocus
              defaultValue={message.content}
            />
            <div className="flex flex-wrap items-center justify-end gap-3 text-sm">
              <span className="mr-auto text-muted-foreground">replaces later replies</span>
              <button type="button" className="min-h-11" onClick={() => setEditing(false)}>
                cancel
              </button>
              <button className="min-h-11 rounded-[10px] bg-primary px-4 text-primary-foreground">
                send
              </button>
            </div>
          </form>
        ) : (
          <div className="flex min-h-[2.75rem] min-w-0 items-center justify-end gap-1">
            {onRevise && (
              <button
                className="chat-icon chat-edit"
                aria-label="edit question"
                onClick={() => setEditing(true)}
              >
                <Pencil size={16} />
              </button>
            )}
            <p className="max-w-[86%] whitespace-pre-wrap rounded-[18px] rounded-br-[6px] bg-secondary px-[.9375rem] py-2.5 text-[.9375rem] leading-normal [overflow-wrap:anywhere]">
              {message.content}
            </p>
          </div>
        ))}

      {attachments.length > 0 && (
        <div className="flex flex-wrap gap-2 mt-2">
          {attachments.map(att => {
            if (!webUrl(att.url)) return null
            const isImage = att.contentType?.startsWith('image/') && imageUrl(att.url)
            const isPdf = att.contentType === 'application/pdf'
            const fileName = att.name || att.url.split('/').pop() || 'file'
            const fileType = isPdf ? 'PDF' : isImage ? 'Image' : 'File'

            if (isImage) {
              return (
                <a
                  key={att.url}
                  href={att.url}
                  target="_blank"
                  rel="noreferrer"
                  className="group relative w-32 overflow-hidden rounded-xl border border-border/40 bg-muted/30 hover:border-primary/50 transition-all"
                >
                  <div className="h-24 w-full bg-background/40 flex items-center justify-center overflow-hidden">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={att.url}
                      alt={fileName}
                      className="h-full w-full object-cover"
                      loading="lazy"
                    />
                  </div>
                </a>
              )
            }

            // PDF and other files - horizontal card style
            return (
              <a
                key={att.url}
                href={att.url}
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-3 px-3 py-2.5 rounded-xl border border-border/40 bg-muted/30 hover:bg-muted/50 hover:border-primary/50 transition-all max-w-[17.5rem]"
              >
                <div className="flex-shrink-0 w-9 h-9 rounded-lg bg-secondary flex items-center justify-center">
                  <Paper className="h-4 w-4 text-foreground" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-medium text-foreground truncate" title={fileName}>
                    {fileName}
                  </div>
                  <div className="text-xs text-muted-foreground">{fileType}</div>
                </div>
              </a>
            )
          })}
        </div>
      )}

      {!isUser && !isLoading && guestPersonalQuestion && onGuestSignInForQuestion && (
        <button
          type="button"
          className="self-start min-h-11 text-sm underline underline-offset-4"
          onClick={() => onGuestSignInForQuestion(guestPersonalQuestion)}
        >
          sign in to continue
        </button>
      )}

      {interrupted && !isLoading && (
        <div role="status" className="flex min-h-11 flex-wrap items-center justify-between text-sm">
          <span className={status === 'failed' ? 'text-destructive' : 'text-muted-foreground'}>
            {status === 'stopped' ? 'stopped' : 'reply interrupted'}
          </span>
          {onRevise && (
            <button
              className="flex min-h-11 items-center gap-2 text-primary"
              onClick={() => onRevise(message)}
            >
              <Retry size={16} />
              retry
            </button>
          )}
        </div>
      )}
      {!isUser && !interrupted && !isLoading && chatId && (hasContent || hasVisibleToolCalls) && (
        <MessageActions
          messageId={message.id}
          vote={typeof message.metadata?.vote === 'boolean' ? message.metadata.vote : undefined}
          chatId={chatId}
          content={message.content}
          onRegenerate={onRevise && (() => onRevise(message))}
          onCreateCanvas={onCreateCanvas}
          isGuest={isGuest}
        />
      )}
    </div>
  )
}

export const MessageBubble = memo(PureMessageBubble)
