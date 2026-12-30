import { AsyncLocalStorage } from 'node:async_hooks'
import { nanoid } from 'nanoid'

// Scope nested campus lookups to this operation. Never store credentials in ambient state.
const current = new AsyncLocalStorage<string>()
export const currentSession = () => current.getStore()
export const inSession = <T>(work: () => Promise<T>) => current.run(nanoid(16), work)
