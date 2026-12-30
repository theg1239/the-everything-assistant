'use client'

import { createContext, use, useCallback, useEffect, useMemo, useState } from 'react'
import { documentUrl, opensInTab } from '@/lib/output-url'
import { isRecord } from '@/lib/json'

export interface PaperFile {
  url: string
  title: string
}

interface PdfDock {
  files: PaperFile[]
  current: PaperFile | null
  open: (file: { url: unknown; title?: string }) => boolean
  close: () => void
  forget: (url: string) => void
}

const STORAGE_KEY = 'pdf-dock-items-v1'
const KEPT = 12
const PdfDockContext = createContext<PdfDock>({
  files: [],
  current: null,
  open: () => false,
  close: () => {},
  forget: () => {},
})

export const usePdfDock = () => use(PdfDockContext)

function readSaved(): PaperFile[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]')
    if (!Array.isArray(saved)) return []
    return saved.filter(isRecord).flatMap(item => {
      const url = documentUrl(item.url)
      return url ? [{ url, title: typeof item.title === 'string' ? item.title : '' }] : []
    })
  } catch {
    return []
  }
}

export function PdfDockProvider({ children }: { children: React.ReactNode }) {
  const [files, setFiles] = useState<PaperFile[]>([])
  const [current, setCurrent] = useState<PaperFile | null>(null)
  const [restored, setRestored] = useState(false)

  useEffect(() => {
    const saved = readSaved()
    setFiles(files => (files.length ? files : saved))
    setRestored(true)
  }, [])

  useEffect(() => {
    if (!restored) return
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(files))
    } catch {}
  }, [files, restored])

  const open = useCallback<PdfDock['open']>(({ url: value, title = '' }) => {
    const url = documentUrl(value)
    if (!url || opensInTab()) return false
    const file = { url, title }
    setFiles(files => [file, ...files.filter(other => other.url !== url)].slice(0, KEPT))
    setCurrent(file)
    return true
  }, [])
  const close = useCallback(() => setCurrent(null), [])
  const forget = useCallback((url: string) => {
    setFiles(files => files.filter(file => file.url !== url))
    setCurrent(current => (current?.url === url ? null : current))
  }, [])

  const dock = useMemo(
    () => ({ files, current, open, close, forget }),
    [files, current, open, close, forget]
  )
  return <PdfDockContext value={dock}>{children}</PdfDockContext>
}
