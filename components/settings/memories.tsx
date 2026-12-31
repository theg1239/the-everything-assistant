import { Bones, Busy } from '@/components/ui/pending'
import { useState, type FormEvent } from 'react'
import { useInfiniteQuery } from '@tanstack/react-query'
import { Plus, Trash } from '@/components/icons'
import { toast } from 'sonner'
import { createMemory, editMemory, deleteMemory } from '@/app/actions/memory'
import { useMemorySettings } from '@/hooks/use-memories'
import { readJson } from '@/lib/http'
import { memoriesResponseSchema, type MemoryResponse } from '@/types/api/memory'
import { Confirm, field, primary, Sheet, Toggle } from './controls'
import { SelectField } from '@/components/ui/select'

export function useSavedMemories(id?: string) {
  return useInfiniteQuery({
    queryKey: ['memories', id],
    enabled: !!id,
    initialPageParam: 1,
    queryFn: async ({ signal, pageParam }) => {
      const response = await fetch('/api/memories?pageSize=100&page=' + pageParam, { signal })
      if (!response.ok) throw new Error('could not load memories')
      return readJson(response, memoriesResponseSchema)
    },
    getNextPageParam: (last, pages) => (last.length === 100 ? pages.length + 1 : undefined),
    select: data => data.pages.flat(),
  })
}

export default function Memories({
  list,
  memory,
}: {
  list: ReturnType<typeof useSavedMemories>
  memory: ReturnType<typeof useMemorySettings>
}) {
  const [query, setQuery] = useState('')
  const [editing, setEditing] = useState<MemoryResponse | 'new' | null>(null)
  const [busy, setBusy] = useState(false)
  const current = editing === 'new' ? null : editing
  const matches = list.data?.filter(item =>
    [item.content, ...item.tags].some(text =>
      text.toLowerCase().includes(query.trim().toLowerCase())
    )
  )
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    const patch = {
      content: String(form.get('content')).trim(),
      importance: Number(form.get('importance')),
      tags: String(form.get('tags'))
        .split(',')
        .map(s => s.trim())
        .filter(Boolean),
    }
    if (!patch.content) return void toast.error('enter a memory')
    if (patch.tags.length > 50 || patch.tags.some(tag => tag.length > 100))
      return void toast.error('up to 50 tags, 100 characters each')
    setBusy(true)
    try {
      const result = current
        ? await editMemory({ id: current.id, patch })
        : await createMemory(patch)
      if (!result.ok) throw new Error()
      setEditing(null)
      await list.refetch()
      toast.success('memory saved')
    } catch {
      toast.error('could not save memory')
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      {memory.error ? (
        <p role="alert">could not load memory settings</p>
      ) : (
        <Toggle
          label="remember chats"
          checked={memory.enabled}
          disabled={memory.disabled}
          onChange={memory.toggle}
        />
      )}
      <div className="my-4 flex gap-3">
        <input
          aria-label="search memories"
          type="search"
          placeholder="search memories or tags"
          className={field + ' flex-1'}
          value={query}
          onChange={e => setQuery(e.target.value)}
        />
        <button
          className="flex min-h-[2.75rem] min-w-[2.75rem] items-center justify-center gap-2 rounded-xl border px-3"
          aria-label="new memory"
          onClick={() => setEditing('new')}
        >
          <Plus size={18} />
          <span className="hidden md:inline">new</span>
        </button>
      </div>
      {list.isPending ? (
        <Bones of="memories" widths={[76, 34, 88, 41, 67, 30]} className="py-4" />
      ) : list.isError ? (
        <button onClick={() => list.refetch()}>could not load memories. retry</button>
      ) : !matches?.length ? (
        <p>{query ? 'no matches' : 'no memories yet'}</p>
      ) : null}
      <div className="divide-y divide-border">
        {matches?.map(item => (
          <div className="flex items-center gap-2" key={item.id}>
            <button className="flex-1 py-4 text-left" onClick={() => setEditing(item)}>
              {item.content}
              <span className="mt-1 block text-sm text-muted-foreground">
                {[...item.tags, 'importance ' + item.importance].join(' · ')}
              </span>
            </button>
            <Confirm
              label="delete memory"
              icon={<Trash size={18} />}
              action={async () => {
                const result = await deleteMemory(item.id)
                if (!result.ok) throw new Error()
                await list.refetch()
                toast.success('memory deleted')
              }}
            >
              permanently delete “{item.content}”?
            </Confirm>
          </div>
        ))}
      </div>
      {list.hasNextPage && (
        <button
          className="min-h-[2.75rem] text-primary"
          disabled={list.isFetching}
          onClick={() => list.fetchNextPage()}
        >
          load more memories
        </button>
      )}
      {editing && (
        <Sheet title={current ? 'edit memory' : 'new memory'} close={() => setEditing(null)}>
          <form className="space-y-4 [&_label]:grid [&_label]:gap-1.5" onSubmit={save}>
            <label>
              memory
              <textarea
                className={field}
                defaultValue={current?.content}
                required
                name="content"
                rows={4}
                maxLength={1000}
              />
            </label>
            <label>
              tags, separated by commas
              <input className={field} name="tags" defaultValue={current?.tags.join(', ')} />
            </label>
            <label>
              importance
              <SelectField
                className={field}
                label="importance"
                name="importance"
                start={current?.importance ?? 3}
                options={['very low', 'low', 'medium', 'high', 'very high'].map((label, i) => ({
                  value: i + 1,
                  label,
                }))}
              />
            </label>
            <button className={primary} disabled={busy}>
              <Busy on={busy}>save</Busy>
            </button>
          </form>
        </Sheet>
      )}
    </>
  )
}
