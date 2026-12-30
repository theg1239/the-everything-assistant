'use client'

import { answerStart, hasAnswerTag } from '@/lib/answers/detect'
import { webUrl, imageUrl } from '@/lib/output-url'
import { motion } from 'framer-motion'
import { cn } from '@/lib/utils'
import dynamic from 'next/dynamic'
import type { Segment } from './interactive-answer'
import { ChatMarkdown } from './chat-markdown'
import { SourceUrlPart } from './message-parts/source-url-part'
import { MusicPlayerToolHandler } from './music-player-tool-handler'
import { MessageActions } from './message-actions'
import { SelectionMenu } from './selection-menu'
import { lazy, Suspense, memo, useMemo, useState, useEffect, useId, useRef, type ComponentProps } from 'react'
import type { LegacyMessage } from '@/lib/ai-message-conversion'
import { ChevronDown, FileIcon, Loader2 } from 'lucide-react'
import { generateId, isToolUIPart } from 'ai'
import type { Attachment } from '@/types/attachment'

const InteractiveAnswer = lazy(() => import('./interactive-answer'))
const ToolCallDisplay = dynamic(() => import('./tool-call-display').then(mod => mod.ToolCallDisplay))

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
  setMaximizedItem?: (item: MaximizedItem | null) => void
  onAsk?: (text: string) => void
  onQuote?: (text: string) => void
}

const ReasoningPanel = memo(function ReasoningPanel({
  text,
  isStreaming,
  defaultOpen = true,
  stepIndex,
}: {
  text: string
  isStreaming: boolean
  defaultOpen?: boolean
  stepIndex?: number
}) {
  const [isOpen, setIsOpen] = useState(defaultOpen)
  const [duration, setDuration] = useState(0)
  const [startTime, setStartTime] = useState<number | null>(null)
  const [manuallyToggled, setManuallyToggled] = useState(false)
  const panelId = useId()
  const markdownId = useId()

  useEffect(() => {
    if (isStreaming) {
      if (startTime === null) setStartTime(Date.now())
    } else if (startTime !== null) {
      setDuration(Math.max(1, Math.round((Date.now() - startTime) / 1000)))
      setStartTime(null)
    }
  }, [isStreaming, startTime])

  useEffect(() => {
    if (!manuallyToggled && !isStreaming && isOpen && duration > 0) {
      const timer = setTimeout(() => setIsOpen(false), 1000)
      return () => clearTimeout(timer)
    }
    return undefined
  }, [isStreaming, isOpen, duration, manuallyToggled])

  if (!text) return null

  const stepLabel = stepIndex !== undefined ? `Step ${stepIndex + 1}` : null
  
  let statusText = ''
  if (isStreaming) {
    statusText = 'Thinking…'
  } else if (duration > 0) {
    statusText = `Thought for ${duration}s`
  } else {
    statusText = 'Thoughts'
  }

  return (
    <div className="my-2">
      <button
        className="flex items-center gap-2 text-xs text-muted-foreground/70 hover:text-foreground transition-colors select-none group w-full text-left"
        onClick={() => {
          setIsOpen(prev => !prev)
          setManuallyToggled(true)
        }}
        aria-expanded={isOpen}
        aria-controls={panelId}
        type="button"
      >
        <div className="relative flex items-center justify-center w-3 h-3 shrink-0">
          {isStreaming ? (
            <Loader2 className="w-3 h-3 animate-spin text-primary/60" />
          ) : (
            <div className="w-1.5 h-1.5 rounded-full bg-primary/20 group-hover:bg-primary/40 transition-colors" />
          )}
        </div>
        <span className="font-medium flex items-center gap-2">
          {stepLabel && <span className="text-primary/70 font-semibold">{stepLabel}</span>}
          <span className={cn(stepLabel ? "text-muted-foreground/60" : "")}>{statusText}</span>
        </span>
        <ChevronDown
          className={cn(
            'h-3 w-3 text-muted-foreground/50 transition-transform duration-200 ml-auto',
            isOpen ? 'rotate-180' : ''
          )}
        />
      </button>
      <div
        id={panelId}
        className={cn(
          'transition-[max-height,opacity] duration-300 ease-out',
          isOpen
            ? 'max-h-[70vh] opacity-100 overflow-y-auto'
            : 'max-h-0 opacity-0 overflow-hidden'
        )}
      >
        <div className="pl-4 border-l-2 border-primary/10 mt-1 ml-[5px] hover:border-primary/20 transition-colors">
          <div className="text-muted-foreground text-sm leading-relaxed py-1">
            <ChatMarkdown id={markdownId} content={text} isAnimating={isStreaming} />
          </div>
        </div>
      </div>
    </div>
  )
})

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
  onQuote,
}: MessageBubbleProps) => {
  const isUser = message.role === 'user'
  const contentRef = useRef<HTMLDivElement>(null)

  const toolInvocations = useMemo(
    () => normalizeToolInvocations(message),
    [message, message.parts, message.toolInvocations]
  )

  const visibleToolCalls = useMemo(() => {
    const filtered =
      toolInvocations?.filter(
        t => t.toolName !== 'knowledgeBase' && t.toolName !== 'saveMemory' && t.toolName !== 'askToSignIn'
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

      // Handle source-url citation parts — collect them to render as chips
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
        if (toolName === 'knowledgeBase' || toolName === 'saveMemory' || toolName === 'musicPlayer' || toolName === 'askToSignIn') {
          continue
        }

        // Skip duplicates
        if (toolCallId && seenToolCallIds.has(toolCallId)) continue
        if (toolCallId) seenToolCallIds.add(toolCallId)

        // Find the matching normalized tool invocation
        const normalizedTool = visibleToolCalls.find(t => 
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
  }, [message.parts, message.content, reasoningText, visibleToolCalls, hasContent, hasVisibleToolCalls])

  const signInRequest = toolInvocations?.find(t => t.toolName === 'askToSignIn')?.result
  const guestPersonalQuestion = isRecord(signInRequest) ? readString(signInRequest.question) : undefined

  if (!isUser && !hasContent) {
    if (!hasVisibleToolCalls && !hasKnowledgeBaseInProgress && !reasoningText) {
      return null
    }
  }

  return (
    <motion.div
      initial={isLoading && isUser ? { y: 5, opacity: 0 } : false}
      animate={{ y: 0, opacity: 1 }}
      transition={{ duration: 0.3, ease: 'easeOut' }}
      className="w-full mx-auto max-w-3xl px-4 group/message"
      data-role={message.role}
    >
      <div
        className={cn(
          'flex gap-4 w-full min-w-0 group-data-[role=user]/message:ml-auto group-data-[role=user]/message:max-w-[85%] sm:group-data-[role=user]/message:max-w-2xl group-data-[role=user]/message:w-fit'
        )}
      >
        <div ref={contentRef} className="flex flex-col gap-4 w-full min-w-0 relative">
          {onQuote && <SelectionMenu containerRef={contentRef} onQuote={onQuote} />}

          {/* Render ordered segments for assistant messages */}
          {!isUser && (() => {
            // Only show step number if there are multiple reasoning segments
            const totalReasoningSegments = orderedSegments.filter(s => s.type === 'reasoning').length
            const render = (segment: Segment, idx: number) => {
              if (segment.type === 'reasoning' && segment.reasoningText) {
                const currentStepIndex = orderedSegments
                  .slice(0, idx)
                  .filter(s => s.type === 'reasoning' && s.reasoningText).length
                return (
                  <ReasoningPanel 
                    key={`reasoning-${idx}`}
                    text={segment.reasoningText} 
                    isStreaming={Boolean(isLoading)} 
                    stepIndex={totalReasoningSegments > 1 ? currentStepIndex : undefined}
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
              
              if (segment.type === 'text' && segment.content) {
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
                  <div
                    key={`sources-${idx}`}
                    className="flex flex-wrap gap-1.5 pt-1"
                    aria-label="sources"
                  >
                    {segment.sources.map(source => (
                      <SourceUrlPart
                        key={source.url}
                        url={source.url}
                        title={source.title}
                      />
                    ))}
                  </div>
                )
              }

              return null
            }
            if (orderedSegments.some(s => s.content && hasAnswerTag(s.content))) {
              const prefix = orderedSegments.map((segment, index) =>
                render(segment.content
                  ? { ...segment, content: segment.content.split(answerStart, 1)[0] }
                  : segment, index)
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

          {/* Handle music player tool commands */}
          <MusicPlayerToolHandler toolInvocations={toolInvocations} />

          {/* User message content */}
          {isUser && (
            <div
              className={cn('flex flex-col gap-4 min-w-0 break-words', {
                'bg-primary text-primary-foreground px-3.5 py-2.5 rounded-xl': true,
              })}
            >
              <p className="text-base leading-relaxed whitespace-pre-wrap break-words [overflow-wrap:anywhere]">
                {message.content}
              </p>
            </div>
          )}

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
                    className="flex items-center gap-3 px-3 py-2.5 rounded-xl border border-border/40 bg-muted/30 hover:bg-muted/50 hover:border-primary/50 transition-all max-w-[280px]"
                  >
                    <div className="flex-shrink-0 w-9 h-9 rounded-lg bg-red-500/90 flex items-center justify-center">
                      <FileIcon className="h-4 w-4 text-white" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-medium text-foreground truncate" title={fileName}>
                        {fileName}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {fileType}
                      </div>
                    </div>
                  </a>
                )
              })}
            </div>
          )}

          {!isUser && !isLoading && guestPersonalQuestion && onGuestSignInForQuestion && (
            <button type="button" className="self-start min-h-11 text-sm underline underline-offset-4"
              onClick={() => onGuestSignInForQuestion(guestPersonalQuestion)}>
              sign in and ask again
            </button>
          )}

          {!isUser && !isLoading && chatId && (hasContent || hasVisibleToolCalls) && (
            <MessageActions
              messageId={message.id}
              chatId={chatId}
              content={message.content}
              onCreateCanvas={onCreateCanvas}
              isGuest={isGuest}
            />
          )}
        </div>
      </div>
    </motion.div>
  )
}

export const MessageBubble = memo(PureMessageBubble)
