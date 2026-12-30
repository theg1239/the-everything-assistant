import { useEffect, useRef, useState } from 'react'
import { savePageMarks, rewritePage, removePage, undoPage } from '@/app/actions/hub-pages'
import { renameKeptPage, restoreKeptPage } from '@/app/hub/actions'
import { applyMarks, changedMarks, combineChanges, type MarkChanges } from '@/lib/dream/marks'
import type { HubPage, PageMarks } from '@/lib/campus/types'

type Undo = { type: 'rewrite' | 'remove' | 'rename'; page: HubPage }
const empty: PageMarks = { inputs: {}, ticks: {}, answers: {} }

export function usePages(initial: HubPage[]) {
  const [pages, setPages] = useState(initial)
  const [key, select] = useState(initial[0]?.key ?? 'today')
  const page = pages.find(p => p.key === key)
  const [draft, setDraft] = useState<string>()
  const [writing, setWriting] = useState(false)
  const [undo, setUndo] = useState<Undo>()
  const [error, setError] = useState('')
  const [unsaved, setUnsaved] = useState(false)
  const dirty = useRef(new Map<string, MarkChanges>())
  const saving = useRef(Promise.resolve())
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const editing = useRef(false)
  const last = useRef<() => Promise<void>>(undefined)

  function flush() {
    clearTimeout(timer.current)
    saving.current = saving.current.then(async () => {
      for (const id of [...dirty.current.keys()]) {
        const changes = dirty.current.get(id)!
        dirty.current.delete(id)
        const result = await savePageMarks(id, changes).catch(() => null)
        if (!result?.ok) {
          const newer = dirty.current.get(id)
          dirty.current.set(id, newer ? combineChanges(changes, newer) : changes)
        }
      }
      setUnsaved(dirty.current.size > 0)
    })
    return saving.current
  }
  useEffect(() => {
    function save() {
      if (dirty.current.size) void flush()
    }
    window.addEventListener('pagehide', save)
    document.addEventListener('visibilitychange', save)
    return () => {
      save()
      window.removeEventListener('pagehide', save)
      document.removeEventListener('visibilitychange', save)
    }
  }, [])
  function change(marks: PageMarks) {
    if (!page) return
    dirty.current.set(
      page.id,
      combineChanges(dirty.current.get(page.id), changedMarks(page.marks, marks))
    )
    setPages(ps => ps.map(p => (p.id === page.id ? { ...p, marks } : p)))
    clearTimeout(timer.current)
    timer.current = setTimeout(flush, 350)
  }

  function put(next: HubPage) {
    setPages(ps =>
      ps.some(p => p.key === next.key)
        ? ps.map(p => (p.key === next.key ? next : p))
        : [...ps, next]
    )
    select(next.key)
  }
  function drop(key: string) {
    const rest = pages.filter(p => p.key !== key)
    setPages(rest)
    select(rest[0]?.key ?? 'today')
  }

  async function edit(run: () => Promise<void>) {
    if (editing.current) return false
    editing.current = true
    last.current = run
    setError('')
    setWriting(true)
    try {
      await flush()
      if (dirty.current.size) return false
      await run()
      return true
    } catch {
      setError('that didn’t work.')
      return false
    } finally {
      setDraft(undefined)
      setWriting(false)
      editing.current = false
    }
  }

  function write(wish: string, create: boolean) {
    return edit(async () => {
      const result = await rewritePage(create || !page ? null : page.key, wish)
      if (!result.ok) throw new Error()
      const reader = result.data.getReader()
      try {
        while (true) {
          const { value, done } = await reader.read()
          if (done || value.type === 'error') throw new Error()
          if (value.type === 'draft') {
            if (value.body.trim()) setDraft(value.body)
          } else {
            put(value.page)
            setUndo({ type: 'rewrite', page: value.page })
            return
          }
        }
      } finally {
        reader.releaseLock()
      }
    })
  }
  function rename(title: string) {
    return edit(async () => {
      if (!page || !(await renameKeptPage(page.id, title)).ok) throw new Error()
      put({ ...page, title })
      setUndo({ type: 'rename', page })
    })
  }
  function remove() {
    return edit(async () => {
      if (!page || !(await removePage(page.key)).ok) throw new Error()
      drop(page.key)
      setUndo({ type: 'remove', page })
    })
  }
  function revert() {
    return edit(async () => {
      if (!undo) return
      const old = undo.page
      if (undo.type === 'remove') {
        if (!(await restoreKeptPage(old.id)).ok) throw new Error()
        put(old)
      } else if (undo.type === 'rename') {
        if (!(await renameKeptPage(old.id, old.title)).ok) throw new Error()
        put({ ...old, marks: pages.find(p => p.id === old.id)?.marks ?? old.marks })
      } else {
        const result = await undoPage(old.id)
        if (!result.ok) throw new Error()
        if (result.data) {
          // The student may have answered questions since the rewrite.
          const marks = pages.find(p => p.id === old.id)?.marks
          if (marks && marks !== old.marks) {
            const changes = changedMarks(old.marks, marks)
            put({ ...result.data, marks: applyMarks(result.data.marks, changes) })
            dirty.current.set(result.data.id, changes)
            await flush()
          } else put(result.data)
        } else drop(old.key)
      }
      setUndo(undefined)
    })
  }
  return {
    pages,
    page,
    select,
    body: draft ?? page?.body,
    marks: page?.marks ?? empty,
    writing,
    draft,
    write,
    change,
    remove,
    rename,
    undo,
    revert,
    error,
    retry: () => last.current && void edit(last.current),
    unsaved,
    flush,
  }
}
