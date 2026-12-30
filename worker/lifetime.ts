import { AsyncLocalStorage } from 'node:async_hooks'

export class RequestLifetime {
  readonly cleanup: Array<() => Promise<void>> = []
  private readonly tasks: Promise<unknown>[] = []

  waitUntil = (task: Promise<unknown>) => {
    this.tasks.push(task.catch(error => console.error('Worker background task failed', error)))
  }

  async finish() {
    // vinext registers after() work as the stream closes. Those tasks can enqueue more work.
    while (this.tasks.length) await Promise.allSettled(this.tasks.splice(0))
    await Promise.all(this.cleanup.map(close => close()))
  }
}

export const lifetime = new AsyncLocalStorage<RequestLifetime>()
