import { createMemoryAccessStore, type AccessStore } from './access-state'

// next dev evaluates route handlers and server components in separate module graphs.
export function getAccessStore(): AccessStore | null {
  if (process.env.NODE_ENV !== 'development') return null
  const scope: typeof globalThis & { __localAccessStore?: AccessStore } = globalThis
  return (scope.__localAccessStore ??= createMemoryAccessStore())
}
