'use client'

import { hasAnswerTag } from '@/lib/answers/detect'
import { useState } from 'react'
import { toast } from 'sonner'
import { vote } from '@/app/actions/vote'
import { Cap, Check, Copy, Retry, ThumbsDown, ThumbsUp } from '@/components/icons'

interface MessageActionsProps {
  vote?: boolean
  messageId: string
  chatId: string
  content: string
  onCreateCanvas?: (content: string) => void
  isGuest?: boolean
  onRegenerate?: () => void
}

export function MessageActions({
  vote: savedVote,
  messageId,
  chatId,
  content,
  onCreateCanvas,
  onRegenerate,
  isGuest = false,
}: MessageActionsProps) {
  const [isUpvoted, setIsUpvoted] = useState(savedVote)
  const [copied, setCopied] = useState(false)

  const handleVote = async (next: boolean) => {
    const previous = isUpvoted
    setIsUpvoted(next)
    const result = await vote({ chatId, messageId, isUpvoted: next }).catch(() => null)
    if (!result?.ok) {
      setIsUpvoted(previous)
      toast.error('could not save your vote')
    }
  }

  const plain = async () =>
    hasAnswerTag(content) ? (await import('@/lib/answers/parse')).answerText(content) : content
  const copyToClipboard = async () => {
    try {
      await navigator.clipboard.writeText(await plain())
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch (error) {
      console.error('Error copying:', error)
    }
  }

  return (
    <div className="chat-actions -ml-2 flex flex-wrap text-muted-foreground">
      <button aria-label="copy message" onClick={copyToClipboard}>
        {copied ? <Check /> : <Copy />}
      </button>
      {!isGuest && (
        <>
          <button
            aria-label="upvote"
            aria-pressed={isUpvoted === true}
            onClick={() => handleVote(true)}
          >
            <ThumbsUp />
          </button>
          <button
            aria-label="downvote"
            aria-pressed={isUpvoted === false}
            onClick={() => handleVote(false)}
          >
            <ThumbsDown />
          </button>
          {onRegenerate && (
            <button aria-label="regenerate" onClick={onRegenerate}>
              <Retry />
            </button>
          )}
          {onCreateCanvas && (
            <button aria-label="open the hub" onClick={() => onCreateCanvas(content)}>
              <Cap />
            </button>
          )}
        </>
      )}
      <span role="status" className="sr-only">
        {copied && 'copied'}
      </span>
    </div>
  )
}
