'use client'

import { answerStart, hasAnswerTag } from '@/lib/answers/detect'
import { webUrl } from '@/lib/output-url'
import dynamic from 'next/dynamic'
import { Button } from '@/components/ui/button'
import type { Segment } from './interactive-answer'
import { ChatMarkdown } from './chat-markdown'
import { PartBoundary } from './part-boundary'
import { SourceUrlPart } from './message-parts/source-url-part'
import { AnswerMusic } from './music/answer-music'
import { MessageActions } from './message-actions'
import { QuestionEditor } from './question-editor'
import { lazy, Suspense, memo, useMemo, useState, useId, type ComponentProps } from 'react'
import {
  messageFiles,
  messageText,
  messageTools,
  type AppUIMessage,
  type ToolCall,
} from '@/lib/chat-message'
import { isRecord } from '@/lib/json'
import { mergePapers } from '@/lib/papers/merge'
import { quietTools } from '@/lib/quiet-tools'
import { FileTile } from '@/components/file-tile'
import { Book, Pencil, Retry } from '@/components/icons'
import { isToolUIPart } from 'ai'

const InteractiveAnswer = lazy(() => import('./interactive-answer'))
const ToolCallDisplay = dynamic(() =>
  import('./tool-call-display').then(mod => mod.ToolCallDisplay)
)

export type MaximizedItem = NonNullable<ComponentProps<typeof ToolCallDisplay>['maximizedItem']>

function segmentsOf(parts: AppUIMessage['parts'], tools: ToolCall[]) {
  const segments: Segment[] = []
  const sources = new Map<string, { url: string; title?: string }>()
  const left = new Map(tools.map(tool => [tool.toolCallId, tool]))
  let last: Segment | undefined
  const into = (type: Segment['type']) => {
    if (last?.type !== type) segments.push((last = { type }))
    return last
  }
  for (const part of parts) {
    if (part.type === 'reasoning' && part.text.trim()) {
      const segment = into('reasoning')
      segment.reasoningText = [segment.reasoningText, part.text.trim()].filter(Boolean).join('\n\n')
    } else if (part.type === 'text' && part.text.trim()) {
      const segment = into('text')
      segment.content = [segment.content, part.text].filter(Boolean).join('\n\n')
    } else if (part.type === 'source-url') {
      sources.set(part.url, sources.get(part.url) ?? { url: part.url, title: part.title })
    } else if (isToolUIPart(part)) {
      const tool = left.get(part.toolCallId)
      if (!tool || tool.toolName === 'musicPlayer') continue
      left.delete(part.toolCallId)
      const segment = into('tools')
      segment.toolCalls = [...(segment.toolCalls ?? []), tool]
    }
  }
  if (sources.size) segments.push({ type: 'sources', sources: [...sources.values()] })
  return segments
}

interface MessageBubbleProps {
  message: AppUIMessage
  chatId?: string
  isLoading?: boolean
  isGuest?: boolean
  onGuestSignInForQuestion?: (question: string) => void
  onCreateCanvas?: (content: string) => void
  onLoginClick?: () => void
  onPlacementSearch?: (company: string) => void
  maximizedItem?: MaximizedItem | null
  onAsk?: (text: string) => void
  onRevise?: (message: AppUIMessage, text?: string) => void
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
  const content = messageText(message)
  const [editing, setEditing] = useState(false)
  const status = message.metadata?.status
  const interrupted = message.metadata?.retryable === true
  const placeholder =
    interrupted && ['reply interrupted. try again.', 'stopped.'].includes(content.trim())

  const { parts } = message
  const tools = useMemo(() => messageTools({ parts }), [parts])
  const shown = useMemo(
    () => mergePapers(tools.filter(tool => !quietTools.includes(tool.toolName))),
    [tools]
  )
  const segments = useMemo(() => segmentsOf(parts, shown), [parts, shown])
  const files = useMemo(
    () => [...new Map(messageFiles({ parts }).map(file => [file.url, file])).values()],
    [parts]
  )
  const hasContent = content.trim() !== ''
  const signInRequest = tools.find(t => t.toolName === 'askToSignIn')?.result
  const guestPersonalQuestion =
    isRecord(signInRequest) && typeof signInRequest.question === 'string'
      ? signInRequest.question
      : undefined

  if (!isUser && !hasContent && !guestPersonalQuestion && !interrupted) {
    const playsMusic = tools.some(
      t => t.toolName === 'musicPlayer' && isRecord(t.result) && t.result.action
    )
    const looking = tools.some(
      t =>
        (t.toolName === 'knowledgeBase' || t.toolName === 'studentExperience') &&
        t.state !== 'result'
    )
    const thought = segments.some(segment => segment.type === 'reasoning')
    if (!shown.length && !looking && !thought && !playsMusic) return null
  }

  return (
    <div className="flex min-w-0 flex-col gap-2" data-role={message.role}>
      {!isUser && !message.metadata?.sharedHistory && (
        <AnswerMusic tools={tools} live={!!isLoading} />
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
                <PartBoundary
                  key={`tools-${idx}-${segment.toolCalls[0]?.toolCallId || idx}`}
                  fallback={
                    <p className="text-sm text-muted-foreground">reload to see this card</p>
                  }
                >
                  <ToolCallDisplay
                    toolCalls={segment.toolCalls}
                    onLoginClick={onLoginClick}
                    onPlacementSearch={onPlacementSearch}
                    maximizedItem={maximizedItem}
                  />
                </PartBoundary>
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
          if (segments.some(s => s.content && hasAnswerTag(s.content))) {
            const prefix = segments.map((segment, index) =>
              render(
                segment.content
                  ? { ...segment, content: segment.content.split(answerStart, 1)[0] }
                  : segment,
                index
              )
            )
            return (
              <PartBoundary fallback={prefix}>
                <Suspense fallback={prefix}>
                  <InteractiveAnswer
                    id={message.id}
                    segments={segments}
                    render={render}
                    ask={message.metadata?.sharedHistory ? undefined : onAsk}
                  />
                </Suspense>
              </PartBoundary>
            )
          }
          return segments.map(render)
        })()}

      {isUser &&
        hasContent &&
        (editing && onRevise ? (
          <QuestionEditor
            text={content}
            onSend={text => onRevise(message, text)}
            onClose={() => setEditing(false)}
          />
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
              {content}
            </p>
          </div>
        ))}

      {files.length > 0 && (
        <div className="file-row" data-sent role="list" aria-label="files">
          {files.map(({ url, name, contentType }) =>
            webUrl(url) ? (
              <FileTile
                key={url}
                file={{ url, name: name || url.split('/').pop() || 'file', contentType }}
              />
            ) : null
          )}
        </div>
      )}

      {!isUser && !isLoading && guestPersonalQuestion && onGuestSignInForQuestion && (
        <Button
          className="min-h-11 self-start rounded-xl"
          onClick={() => onGuestSignInForQuestion(guestPersonalQuestion)}
        >
          sign in to continue
        </Button>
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
      {!isUser && !interrupted && !isLoading && chatId && (hasContent || shown.length > 0) && (
        <MessageActions
          messageId={message.id}
          vote={typeof message.metadata?.vote === 'boolean' ? message.metadata.vote : undefined}
          chatId={chatId}
          content={content}
          onRegenerate={onRevise && (() => onRevise(message))}
          onCreateCanvas={onCreateCanvas}
          isGuest={isGuest}
        />
      )}
    </div>
  )
}

export const MessageBubble = memo(PureMessageBubble)
