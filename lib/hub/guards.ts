import { isRecord } from '../json'

export type UnknownRecord = Record<string, unknown>

export { isRecord }

export function asRecord(value: unknown): UnknownRecord | undefined {
  return isRecord(value) ? value : undefined
}

export function asArray(value: unknown): unknown[] | undefined {
  return Array.isArray(value) ? value : undefined
}

export function firstTruthy(...values: unknown[]): unknown {
  return values.find(Boolean)
}

export function asString(value: unknown): string | undefined {
  return typeof value === 'string' && value ? value : undefined
}

export function asText(value: unknown): string | undefined {
  if (typeof value === 'string') return value || undefined
  if (typeof value === 'number' && Number.isFinite(value)) return String(value)
  return undefined
}

export function asNumber(value: unknown): number | undefined {
  return typeof value === 'number' && !Number.isNaN(value) ? value : undefined
}

export function getRawText(raw: unknown): string {
  if (!isRecord(raw)) return ''
  if (typeof raw.output === 'string') return raw.output
  if (typeof raw.data === 'string') return raw.data
  return ''
}
