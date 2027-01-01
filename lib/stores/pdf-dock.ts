'use client'

import { create } from 'zustand'
import { isRecord } from '@/lib/json'
import { documentUrl, opensInTab } from '@/lib/output-url'

export interface PaperFile {
  url: string
  title: string
}

interface PdfDock {
  files: PaperFile[]
  current: PaperFile | null
}

const STORAGE_KEY = 'pdf-dock-items-v1'
const KEPT = 12

export const usePdfDock = create<PdfDock>(() => ({ files: [], current: null }))

function keep(files: PaperFile[]) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(files))
  } catch {}
  return files
}

export function restorePapers() {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]')
    if (!Array.isArray(saved) || usePdfDock.getState().files.length) return
    const files = saved.filter(isRecord).flatMap(item => {
      const url = documentUrl(item.url)
      return url ? [{ url, title: typeof item.title === 'string' ? item.title : '' }] : []
    })
    if (files.length) usePdfDock.setState({ files })
  } catch {}
}

export function openPaper({ url: value, title = '' }: { url: unknown; title?: string }) {
  const url = documentUrl(value)
  if (!url || opensInTab()) return false
  const current = { url, title }
  usePdfDock.setState(({ files }) => ({
    files: keep([current, ...files.filter(other => other.url !== url)].slice(0, KEPT)),
    current,
  }))
  return true
}

export const closePaper = () => usePdfDock.setState({ current: null })

export const forgetPaper = (url: string) =>
  usePdfDock.setState(({ files, current }) => ({
    files: keep(files.filter(file => file.url !== url)),
    current: current?.url === url ? null : current,
  }))
