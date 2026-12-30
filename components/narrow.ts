export type UnknownRecord = Record<string, unknown>

export function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function asRecord(value: unknown): UnknownRecord | null {
  return isRecord(value) ? value : null
}

export function readString(value: unknown): string | undefined {
  return typeof value === 'string' ? value : undefined
}

export function readText(value: unknown): string | number | undefined {
  return typeof value === 'string' || typeof value === 'number' ? value : undefined
}

export function readArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : []
}

export function readRecords(value: unknown): UnknownRecord[] {
  return readArray(value).map(item => asRecord(item) ?? {})
}

export function errorMessage(error: unknown): string | undefined {
  if (error instanceof Error) return error.message || undefined
  return readString(asRecord(error)?.message) || undefined
}
