'use client'

import React from 'react'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog'
import { cn } from '@/lib/utils'
import { useInfiniteQuery } from '@tanstack/react-query'
import { readJson } from '@/lib/http'
import { chatViewerDataSchema } from '@/types/api/mgmt'
import { Button } from '@/components/ui/button'

export default function MessagesViewerDialog({
  chatId,
  onClose,
}: {
  chatId: string
  onClose: () => void
}) {
  const { data, isFetching, error, hasNextPage, fetchNextPage } = useInfiniteQuery({
    queryKey: ['transcript', chatId],
    initialPageParam: 0,
    gcTime: 0,
    queryFn: async ({ signal, pageParam }) => {
      const response = await fetch(
        `/api/chat-messages/${encodeURIComponent(chatId)}?offset=${pageParam}`,
        { signal }
      )
      if (!response.ok) throw new Error('Failed to fetch messages')
      return readJson(response, chatViewerDataSchema)
    },
    getNextPageParam: (last, _, offset) =>
      last.hasMore ? offset + last.messages.length : undefined,
  })
  const viewerData = data?.pages[0]
  return (
    <Dialog
      open
      onOpenChange={open => {
        if (!open) onClose()
      }}
    >
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle className="lowercase">chat messages</DialogTitle>
          <DialogDescription className="lowercase">
            {viewerData?.chatId ? `chat id: ${viewerData.chatId}` : ''}
            {viewerData?.user && (
              <span className="block mt-1">
                user: {viewerData.user.name || viewerData.user.email || 'Unknown'}
              </span>
            )}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3 max-h-[60vh] overflow-auto pr-1">
          {error && <div className="text-destructive text-sm">{error.message}</div>}
          {viewerData?.messages.length === 0 && (
            <div className="text-muted-foreground text-sm">no messages</div>
          )}
          {data?.pages
            .flatMap(page => page.messages)
            .map(m => (
              <div key={m.id} className="rounded-md border border-border/30 p-3 bg-black/20">
                <div className="flex items-center justify-between mb-1">
                  <span
                    className={cn(
                      'text-xs font-medium px-2 py-0.5 rounded-full',
                      m.role === 'user'
                        ? 'bg-blue-500/20 text-blue-200'
                        : 'bg-green-500/20 text-green-200'
                    )}
                  >
                    {m.role}
                  </span>
                  <span className="text-[.75rem] text-muted-foreground">
                    {new Date(m.createdAt).toLocaleString?.() || ''}
                  </span>
                </div>
                <div className="whitespace-pre-wrap text-sm leading-relaxed">{m.content}</div>
              </div>
            ))}
          {isFetching && <p>loading messages…</p>}
          {hasNextPage && (
            <Button disabled={isFetching} onClick={() => void fetchNextPage()}>
              load more
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
