'use client'

import { useState } from 'react'
import { useInfiniteQuery } from '@tanstack/react-query'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/icons'
import { readJson } from '@/lib/http'
import { mgmtUserMessagesResponseSchema } from '@/types/api/mgmt'
import type { MgmtUser } from '../types'
import { useHydrationSafeField } from '@/lib/hydration-safe'

interface UserMessagesProps {
  user: MgmtUser
  onClose?: () => void
}

export default function UserMessages({ user, onClose }: UserMessagesProps) {
  const { id: queryInputId, value: q, setValue: setQ } = useHydrationSafeField()
  const [search, setSearch] = useState('')
  const {
    data,
    isFetching: loading,
    error,
    hasNextPage: hasMore,
    fetchNextPage,
    refetch,
  } = useInfiniteQuery({
    queryKey: ['mgmt', 'messages', user.id, search],
    initialPageParam: 0,
    gcTime: 0,
    queryFn: async ({ signal, pageParam }) => {
      const response = await fetch(
        `/api/user-messages?userId=${encodeURIComponent(user.id)}&q=${encodeURIComponent(search)}&offset=${pageParam}&limit=30`,
        { signal }
      )
      if (!response.ok) throw new Error('Failed to fetch messages')
      const page = await readJson(response, mgmtUserMessagesResponseSchema)
      return page.messages
    },
    getNextPageParam: (last, _, offset) => (last.length === 30 ? offset + last.length : undefined),
  })
  const messages = data?.pages.flat() ?? []
  const submitSearch = () => (search === q ? void refetch() : setSearch(q))

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <div>
          <div className="font-medium">{user.name || user.email || 'User'}</div>
          <div className="text-xs text-muted-foreground">{user.email}</div>
        </div>
        <div>
          <Button variant="ghost" size="sm" onClick={onClose}>
            close
          </Button>
        </div>
      </div>

      <div className="flex gap-2">
        <Input
          id={queryInputId}
          value={q}
          onChange={e => setQ(e.target.value)}
          placeholder="search message text"
        />
        <Button onClick={submitSearch}>search</Button>
      </div>

      <div className="space-y-2 max-h-[56vh] overflow-auto pr-1">
        {loading && messages.length === 0 && (
          <div className="text-muted-foreground text-sm flex items-center gap-2">
            <Spinner className="w-4 h-4 animate-spin" /> loading…
          </div>
        )}
        {error && <p role="alert">{error.message}</p>}
        {!error && !loading && messages.length === 0 && (
          <div className="text-muted-foreground text-sm">no messages</div>
        )}
        {messages.map(m => (
          <div key={m.id} className="rounded-md border border-border/30 p-3 bg-black/10">
            <div className="flex items-center justify-between mb-1">
              <div className="text-xs text-muted-foreground">{m.role || 'message'}</div>
              <div className="text-[.75rem] text-muted-foreground">
                {new Date(m.createdAt).toLocaleString?.() || ''}
              </div>
            </div>
            <div className="whitespace-pre-wrap text-sm leading-relaxed">{m.content}</div>
          </div>
        ))}
      </div>

      <div className="flex justify-center">
        {hasMore ? (
          <Button onClick={() => void fetchNextPage()} disabled={loading}>
            {loading ? 'loading…' : 'load more'}
          </Button>
        ) : (
          messages.length > 0 && <div className="text-xs text-muted-foreground">end of results</div>
        )}
      </div>
    </div>
  )
}
