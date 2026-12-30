'use server'

import type { Result } from '@/lib/action'
import type { HubPage, PageMarks } from '@/lib/campus/types'

export type RewriteEvent =
  | { type: 'draft'; body: string }
  | { type: 'done'; page: HubPage }
  | { type: 'error' }

// Pass null for a new page. Each draft replaces the previous one.
export async function rewritePage(
  key: string | null,
  wish: string
): Promise<Result<ReadableStream<RewriteEvent>>> {
  return { ok: false, code: 'unavailable' }
}

export async function savePageMarks(pageId: string, marks: PageMarks): Promise<Result<null>> {
  return { ok: false, code: 'unavailable' }
}

export async function undoPage(pageId: string): Promise<Result<HubPage | null>> {
  return { ok: false, code: 'unavailable' }
}

export async function removePage(key: string): Promise<Result<null>> {
  return { ok: false, code: 'unavailable' }
}

export async function undoLearned(memoryId: string): Promise<Result<null>> {
  return { ok: false, code: 'unavailable' }
}

export async function sendFeedback(vote: 'up' | 'down'): Promise<Result<null>> {
  return { ok: false, code: 'unavailable' }
}

export async function setHubWish(wish: string): Promise<Result<null>> {
  return { ok: false, code: 'unavailable' }
}
