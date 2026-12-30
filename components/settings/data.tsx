import { Bones } from '@/components/ui/pending'
import { useInfiniteQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Retry, Trash } from '@/components/icons'
import { toast } from 'sonner'
import {
  archiveAllChats,
  deleteActiveChats,
  deleteArchivedChats,
  deleteChat,
  restoreChat,
} from '@/app/actions/chats'
import { readJson } from '@/lib/http'
import { chatSummariesResponseSchema } from '@/types/api/chats'
import { Confirm, Entry, iconButton } from './controls'

export function useArchives(id?: string) {
  return useInfiniteQuery({
    queryKey: ['archivedChats', id],
    enabled: !!id,
    initialPageParam: 0,
    queryFn: async ({ signal, pageParam }) => {
      const response = await fetch('/api/chats?archived=true&limit=100&offset=' + pageParam, {
        signal,
      })
      if (!response.ok) throw new Error('could not load archived chats')
      return readJson(response, chatSummariesResponseSchema)
    },
    getNextPageParam: (last, pages) => (last.length === 100 ? pages.length * 100 : undefined),
    select: data => data.pages.flat(),
  })
}

export default function DataSettings({
  list,
  archives,
  showArchives,
  close,
}: {
  list: ReturnType<typeof useArchives>
  archives: boolean
  showArchives: () => void
  close: () => void
}) {
  const [restoring, setRestoring] = useState(false)
  async function bulk(action: typeof archiveAllChats, event?: string) {
    const result = await action()
    if (!result.ok) throw new Error()
    if (event) {
      window.dispatchEvent(new CustomEvent(event, { detail: { count: result.data } }))
      close()
    } else await list.refetch()
    toast.success(result.data + ' chats ' + (event === 'chatsArchived' ? 'archived' : 'deleted'))
  }
  async function restore(id: string) {
    setRestoring(true)
    try {
      const result = await restoreChat(id)
      if (!result.ok) throw new Error()
      window.dispatchEvent(new CustomEvent('chatsArchived'))
      await list.refetch()
      toast.success('chat restored')
    } catch {
      toast.error('could not restore chat')
    } finally {
      setRestoring(false)
    }
  }
  if (!archives)
    return (
      <div className="divide-y divide-border">
        <Entry id="open-archives" onClick={showArchives}>
          archived chats{' '}
          {list.data && (
            <span className="text-sm text-muted-foreground">
              {list.data.length}
              {list.hasNextPage ? '+' : ''}
            </span>
          )}
        </Entry>
        <Confirm
          label="archive all chats"
          danger={false}
          action={() => bulk(archiveAllChats, 'chatsArchived')}
        >
          you can restore these chats from archived chats.
        </Confirm>
        <Confirm
          label="delete all active chats"
          action={() => bulk(deleteActiveChats, 'chatsDeleted')}
        >
          this permanently deletes every unarchived chat.
        </Confirm>
      </div>
    )
  if (list.isPending)
    return <Bones of="archived chats" widths={[58, 24, 71, 24, 49, 24]} className="py-4" />
  if (list.isError)
    return <button onClick={() => list.refetch()}>could not load archived chats. retry</button>
  if (!list.data.length) return <p>no archived chats</p>
  return (
    <div className="divide-y divide-border">
      {list.data.map(chat => (
        <div key={chat.id} className="flex flex-wrap items-center py-3">
          <div className="flex-[1_1_8rem]">
            {chat.title}
            <small className="block text-muted-foreground">
              {new Date(chat.updatedAt).toLocaleDateString()}
            </small>
          </div>
          <button
            className={iconButton}
            aria-label={'restore ' + chat.title}
            disabled={restoring}
            onClick={() => restore(chat.id)}
          >
            <Retry size={18} />
          </button>
          <Confirm
            label="delete chat"
            icon={<Trash size={18} />}
            action={async () => {
              if (!(await deleteChat(chat.id)).ok) throw new Error()
              await list.refetch()
            }}
          >
            permanently delete “{chat.title}”?
          </Confirm>
        </div>
      ))}
      {list.hasNextPage && (
        <button
          className="min-h-[2.75rem] text-primary"
          disabled={list.isFetching}
          onClick={() => list.fetchNextPage()}
        >
          load more chats
        </button>
      )}
      <Confirm label="delete archived chats" action={() => bulk(deleteArchivedChats)}>
        all archived chats will be permanently deleted.
      </Confirm>
    </div>
  )
}
