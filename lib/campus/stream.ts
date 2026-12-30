import { lifetime } from '@/worker/lifetime'
import { readCampus } from './store'
import { syncCampus, type SyncOptions } from './sync'
import type { SyncEvent } from './types'

export function campusStream(userId: string, options: Pick<SyncOptions, 'force' | 'parts'>) {
  let closed = false
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const encoder = new TextEncoder()
      function send(event: SyncEvent) {
        if (!closed) controller.enqueue(encoder.encode(JSON.stringify(event) + '\n'))
      }
      const task = syncCampus(userId, {
        ...options,
        onPart: (part, status) => send({ type: 'part', part, status }),
      })
        .then(async code => {
          if (closed) return
          if (code === 'ok') send({ type: 'done', state: await readCampus(userId) })
          else send({ type: 'error', code: code === 'captcha_failed' ? 'unavailable' : code })
        })
        .catch(() => send({ type: 'error', code: 'unavailable' }))
        .finally(() => {
          if (!closed) controller.close()
        })
      lifetime.getStore()?.waitUntil(task)
    },
    cancel() {
      closed = true
    },
  })
  return new Response(stream, {
    headers: {
      'Content-Type': 'application/x-ndjson; charset=utf-8',
      'Cache-Control': 'private, no-store',
      'X-Accel-Buffering': 'no',
    },
  })
}
