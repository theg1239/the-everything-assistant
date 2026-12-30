import type { JsonValue } from '@/types/tools'
import { isJsonObject, isRecord, toJsonValue } from './json'

const UNCLONEABLE_CONSTRUCTORS = ['Response', 'Request', 'ReadableStream', 'Blob', 'FormData']

const credentialFields = new Set([
  'username',
  'password',
  'encryptedPassword',
  'sessionKey',
  'rawArgs',
  'rawInput',
])

export function omitVtopCredentials(key: string, value: unknown) {
  return credentialFields.has(key) ? undefined : value
}

const safeJsonClone = (value: unknown, vtop = false): JsonValue => {
  const seen = new WeakSet<object>()
  try {
    const json = JSON.stringify(value, (key, val: unknown) => {
      if (vtop && credentialFields.has(key)) return undefined
      if (typeof val === 'function') return undefined
      if (typeof val === 'bigint') return Number(val)
      if (val && typeof val === 'object') {
        if (seen.has(val)) return undefined
        const ctor: unknown = val.constructor?.name
        if (typeof ctor === 'string' && UNCLONEABLE_CONSTRUCTORS.includes(ctor)) return undefined
        seen.add(val)
      }
      return val
    })
    return toJsonValue(JSON.parse(json)) ?? {}
  } catch {
    return {}
  }
}

export function sanitizeVtopFields(value: unknown) {
  const args = safeJsonClone(value, true)
  return isJsonObject(args) ? args : {}
}

/** Legacy/OpenAI-style invocations name the tool via `toolName` or `function.name`. */
export const isVtopTool = (name: unknown) =>
  typeof name === 'string' &&
  ['queryVTOP', 'getVTOPFiles', 'requestVTOP', 'continueVTOP'].includes(name)

export function isQueryVtopInvocation(tool: unknown): boolean {
  if (!isRecord(tool)) return false
  return (
    (typeof tool.type === 'string' &&
      tool.type.startsWith('tool-') &&
      isVtopTool(tool.type.slice(5))) ||
    isVtopTool(tool.toolName) ||
    (isRecord(tool.function) && isVtopTool(tool.function.name))
  )
}

/** Clones tool invocations to plain JSON and strips VTOP credentials from `queryVTOP` calls. */
export function sanitizeToolInvocations(toolInvocations: readonly unknown[]): JsonValue[] {
  if (!Array.isArray(toolInvocations)) {
    return []
  }

  return toolInvocations.map(tool => {
    const vtop = isQueryVtopInvocation(tool)
    const sanitizedTool = safeJsonClone(tool, vtop)
    if (!vtop || !isJsonObject(sanitizedTool)) return sanitizedTool

    for (const field of ['args', 'input']) {
      if (field in sanitizedTool && !isJsonObject(sanitizedTool[field])) delete sanitizedTool[field]
    }
    const fn = sanitizedTool.function
    if (isJsonObject(fn) && typeof fn.arguments === 'string') {
      try {
        fn.arguments = JSON.stringify(sanitizeVtopFields(JSON.parse(fn.arguments)))
      } catch {
        delete fn.arguments
      }
    }
    return sanitizedTool
  })
}
