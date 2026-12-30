'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import { ThumbsUp, ThumbsDown, Copy, GraduationCap } from 'lucide-react'
import { cn } from '@/lib/utils'

interface MessageActionsProps {
  messageId: string
  chatId: string
  content: string
  role?: 'system' | 'user' | 'assistant' | string
  onCreateCanvas?: (content: string) => void
  isGuest?: boolean
}

export function MessageActions({
  messageId,
  chatId,
  content,
  role = 'assistant',
  onCreateCanvas,
  isGuest = false,
}: MessageActionsProps) {
  const [vote, setVote] = useState<boolean | null>(null)
  const [copied, setCopied] = useState(false)

  const handleVote = async (isUpvoted: boolean) => {
    try {
      await fetch('/api/vote', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          chatId,
          messageId,
          isUpvoted,
          messageContent: content,
          messageRole: role,
        }),
      })
      setVote(isUpvoted)
    } catch (error) {
      console.error('Error voting:', error)
    }
  }

  const copyToClipboard = async () => {
    try {
      await navigator.clipboard.writeText(content)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch (error) {
      console.error('Error copying:', error)
    }
  }

  const createCanvasDocument = () => {
    if (onCreateCanvas) {
      onCreateCanvas(content)
    }
  }

  return (
    <TooltipProvider delayDuration={150}>
      <div className="flex items-center space-x-2 mt-3 pt-3 border-t border-border/40">
        {!isGuest && (
          <>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => handleVote(true)}
                  aria-label="Upvote"
                  className={cn(
                    'h-8 w-8 p-0 text-muted-foreground hover:text-green-400',
                    vote === true && 'text-green-400'
                  )}
                >
                  <ThumbsUp className="h-3 w-3" />
                </Button>
              </TooltipTrigger>
              <TooltipContent side="top">upvote</TooltipContent>
            </Tooltip>

            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => handleVote(false)}
                  aria-label="Downvote"
                  className={cn(
                    'h-8 w-8 p-0 text-muted-foreground hover:text-red-400',
                    vote === false && 'text-red-400'
                  )}
                >
                  <ThumbsDown className="h-3 w-3" />
                </Button>
              </TooltipTrigger>
              <TooltipContent side="top">downvote</TooltipContent>
            </Tooltip>
          </>
        )}

        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="sm"
              onClick={copyToClipboard}
              aria-label="Copy message"
              className="h-11 w-11 sm:h-8 sm:w-8 p-0 text-muted-foreground hover:text-foreground touch-manipulation"
            >
              <Copy className="h-3.5 w-3.5 sm:h-3 sm:w-3" />
            </Button>
          </TooltipTrigger>
          <TooltipContent side="top">copy text</TooltipContent>
        </Tooltip>

        {!isGuest && (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="sm"
                onClick={createCanvasDocument}
                aria-label="Open the hub"
                className="h-8 w-8 p-0 text-muted-foreground hover:text-purple-400"
              >
                <GraduationCap className="h-3 w-3" />
              </Button>
            </TooltipTrigger>
            <TooltipContent side="top">open the hub</TooltipContent>
          </Tooltip>
        )}

        {copied && <span className="text-xs text-green-500">copied</span>}
      </div>
    </TooltipProvider>
  )
}
