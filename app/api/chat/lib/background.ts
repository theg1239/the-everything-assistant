import { after } from 'next/server'

export type BackgroundTasks = {
  track: (label: string, promise: Promise<unknown>) => void
}

export function createBackgroundTasks(): BackgroundTasks {
  const pending = new Set<Promise<void>>()

  try {
    after(async () => {
      while (pending.size > 0) {
        await Promise.allSettled([...pending])
      }
    })
  } catch {}

  return {
    track(label, promise) {
      const tracked: Promise<void> = promise
        .then(
          () => undefined,
          (error: unknown) => {
            console.error(`[chat] background task "${label}" failed:`, error)
          }
        )
        .finally(() => {
          pending.delete(tracked)
        })
      pending.add(tracked)
    },
  }
}
