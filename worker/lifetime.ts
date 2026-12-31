import { AsyncLocalStorage } from 'node:async_hooks'

export class RequestLifetime {
  readonly cleanup: Array<() => Promise<void>> = []
  private readonly tasks: Promise<unknown>[] = []

  waitUntil = (task: Promise<unknown>) => {
    this.tasks.push(task.catch(error => console.error('Worker background task failed', error)))
  }

  async finish() {
    while (this.tasks.length) await Promise.allSettled(this.tasks.splice(0))
    const closed = await Promise.allSettled(this.cleanup.map(close => close()))
    for (const result of closed)
      if (result.status === 'rejected') console.error('Worker cleanup failed', result.reason)
  }
}

export const lifetime = new AsyncLocalStorage<RequestLifetime>()
