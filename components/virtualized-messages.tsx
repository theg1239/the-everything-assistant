import { Busy, Thinking } from '@/components/ui/pending'
import { memo, useLayoutEffect, useRef, useState } from 'react'
import { ChevronUp } from '@/components/icons'
import { MessageBubble, type MaximizedItem } from '@/components/message-bubble'
import { messageTools, type AppUIMessage } from '@/lib/chat-message'
import { isRecord } from '@/lib/json'
import { quietTools } from '@/lib/quiet-tools'
import { findScrollParent } from '@/lib/scroll-parent'
import { FollowUpSuggestions } from '@/components/follow-up-suggestions'
import { Button } from '@/components/ui/button'

const RENDER_WINDOW = 50

type ScrollAnchor = { container: HTMLElement; fromBottom: number }

const restoreScrollAnchor = ({ container, fromBottom }: ScrollAnchor) => {
  container.scrollTop = container.scrollHeight - fromBottom
}

const unseen = [...quietTools, 'webSearch', 'web_search', 'webExtract', 'readDocuments']
const shownBy = (message: AppUIMessage) =>
  messageTools(message)
    .filter(tool => tool.result && !unseen.includes(tool.toolName))
    .map(({ toolName, args, result }) =>
      [toolName, JSON.stringify(args), JSON.stringify(result).slice(0, 5000)].join(' ')
    )
    .join('\n')
    .slice(0, 10_000)

const shownEarlier = (messages: AppUIMessage[]) => {
  const cards = messages
    .slice(-12)
    .flatMap(messageTools)
    .filter(tool => tool.result && !unseen.includes(tool.toolName))
    .map(({ toolName, args }) => [toolName, JSON.stringify(args)].join(' '))
  return cards.length
    ? '\nalready shown earlier in the chat:\n' + cards.join('\n').slice(0, 2000)
    : ''
}

const awaitsChoice = (message: AppUIMessage) =>
  messageTools(message).some(({ result }) => isRecord(result) && result.status === 'select')

interface VirtualizedMessagesProps {
  messages: AppUIMessage[]
  chatId?: string
  isLoading: boolean
  isGuest?: boolean
  onGuestSignInForQuestion?: (question: string) => void
  onCreateCanvas: (content: string) => void
  onLoginClick: () => void
  onPlacementSearch: (company: string) => void
  maximizedItem?: MaximizedItem | null
  showFollowUpSuggestions?: boolean
  lastAssistantMessage?: string
  lastUserMessage?: string
  conversationHistory?: { role: 'user' | 'assistant'; content: string }[]
  onSuggestionClick?: (suggestion: string) => void
  onRevise?: (message: AppUIMessage, text?: string) => void
  firstEditableId?: string
  working?: string
  hasEarlier?: boolean
  loadingEarlier?: boolean
  onLoadEarlier?: () => Promise<void>
}

export const VirtualizedMessages = memo(
  ({
    messages,
    chatId,
    isLoading,
    isGuest = false,
    onGuestSignInForQuestion,
    onCreateCanvas,
    onLoginClick,
    onPlacementSearch,
    maximizedItem,
    showFollowUpSuggestions = false,
    lastAssistantMessage = '',
    lastUserMessage = '',
    conversationHistory,
    onSuggestionClick,
    onRevise,
    firstEditableId,
    working,
    hasEarlier = false,
    loadingEarlier = false,
    onLoadEarlier,
  }: VirtualizedMessagesProps) => {
    const [windowSize, setWindowSize] = useState(RENDER_WINDOW)
    const earlierControlRef = useRef<HTMLDivElement>(null)
    const scrollAnchorRef = useRef<ScrollAnchor | null>(null)
    const visibleMessages = messages.slice(-windowSize)
    const hiddenCount = messages.length - visibleMessages.length
    const canShowEarlier = hiddenCount > 0 || (hasEarlier && Boolean(onLoadEarlier))

    useLayoutEffect(() => {
      const anchor = scrollAnchorRef.current
      if (!anchor) return
      scrollAnchorRef.current = null
      restoreScrollAnchor(anchor)
    }, [windowSize])

    const showEarlier = async () => {
      if (hiddenCount < RENDER_WINDOW && hasEarlier && onLoadEarlier) {
        await onLoadEarlier()
      }
      const container = findScrollParent(earlierControlRef.current)
      if (container) {
        scrollAnchorRef.current = {
          container,
          fromBottom: container.scrollHeight - container.scrollTop,
        }
      }
      setWindowSize(size => size + RENDER_WINDOW)
    }

    const lastAssistantIndex = visibleMessages.reduce(
      (lastIdx, msg, idx) => (msg.role === 'assistant' ? idx : lastIdx),
      -1
    )

    const seenIds = new Set<string>()
    const keys = visibleMessages.map((message, idx) => {
      const key = seenIds.has(message.id) ? `${message.id}-${idx}` : message.id
      seenIds.add(message.id)
      return key
    })

    const editableFrom = messages.findIndex(message => message.id === firstEditableId)
    const rows = visibleMessages.map((message, idx) => (
      <div key={keys[idx]} className={message.role === 'user' ? 'chat-question' : 'chat-answer'}>
        <MessageBubble
          message={message}
          chatId={chatId}
          isLoading={isLoading && idx === visibleMessages.length - 1}
          isGuest={isGuest || !!message.metadata?.sharedHistory}
          onGuestSignInForQuestion={onGuestSignInForQuestion}
          onCreateCanvas={onCreateCanvas}
          onLoginClick={onLoginClick}
          onPlacementSearch={onPlacementSearch}
          maximizedItem={maximizedItem}
          onAsk={isLoading || chatId?.startsWith('share-') ? undefined : onSuggestionClick}
          onRevise={
            !message.metadata?.sharedHistory &&
            editableFrom >= 0 &&
            hiddenCount + idx >= editableFrom &&
            (message.role === 'user' ||
              (idx === visibleMessages.length - 1 &&
                messages[hiddenCount + idx - 1]?.role === 'user'))
              ? onRevise
              : undefined
          }
        />
      </div>
    ))

    const turns: { key: string; rows: typeof rows }[] = []
    visibleMessages.forEach((message, idx) => {
      if (message.role === 'user' || !turns.length) turns.push({ key: keys[idx]!, rows: [] })
      turns.at(-1)!.rows.push(rows[idx]!)
    })

    return (
      <>
        {canShowEarlier && (
          <div ref={earlierControlRef} className="flex justify-center">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => void showEarlier()}
              disabled={loadingEarlier}
              className="min-h-11 rounded-full px-3 text-xs text-muted-foreground hover:text-foreground"
            >
              <Busy on={loadingEarlier}>
                <ChevronUp size={14} />
                show earlier messages
              </Busy>
            </Button>
          </div>
        )}
        {turns.map((turn, index) => (
          <div
            key={turn.key}
            className="chat-turn"
            data-latest={index === turns.length - 1 || undefined}
            data-live={(isLoading && index === turns.length - 1) || undefined}
          >
            {turn.rows}
            {index === turns.length - 1 && (
              <>
                {working && (
                  <p className="py-3 text-sm">
                    <Thinking>{working}</Thinking>
                  </p>
                )}
                {!isGuest &&
                  lastAssistantIndex === visibleMessages.length - 1 &&
                  showFollowUpSuggestions &&
                  !isLoading &&
                  !/^<Ask>/m.test(lastAssistantMessage ?? '') &&
                  !awaitsChoice(visibleMessages[lastAssistantIndex]!) &&
                  onSuggestionClick && (
                    <FollowUpSuggestions
                      lastAssistantMessage={lastAssistantMessage}
                      shown={
                        shownBy(visibleMessages[lastAssistantIndex]!).slice(0, 7900) +
                        shownEarlier(visibleMessages.slice(0, lastAssistantIndex))
                      }
                      lastUserMessage={lastUserMessage}
                      conversationHistory={conversationHistory}
                      onSuggestionClick={onSuggestionClick}
                    />
                  )}
              </>
            )}
          </div>
        ))}
      </>
    )
  }
)

VirtualizedMessages.displayName = 'VirtualizedMessages'
