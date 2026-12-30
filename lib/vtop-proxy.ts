import { featureOn } from './settings'
import { omitVtopCredentials } from './sanitize-tools'
import {
  vtopProxyErrorSchema,
  vtopProxyResultSchema,
  type VtopCommand,
  type VtopProxyResult,
} from './vtop-schema'

type VtopCredentialFields = { username: string; password: string }

/** POST /vtop: start a command with exact cli-top flags (option indices, dates, ids). */
export type VtopRunRequest = VtopCredentialFields & {
  command: VtopCommand
  flags?: Record<string, string | number | boolean>
  listing?: boolean
  sessionId?: string
  form?: boolean
  confirm?: boolean
  fresh?: boolean
}

/**
 * Answer to a pending step: option id(s) for select steps (an id, ids, or for `multiple` steps
 * the "1,3-5" id-range grammar / "all"), the raw value for input steps, a boolean to confirm.
 * The proxy rejects anything else with `invalid_input` + `validIds`.
 */
export type VtopChoice = string | number | boolean | Array<string | number>

/** POST /vtop/continue */
export type VtopContinueRequest = VtopCredentialFields & {
  continuation: string
  choice: VtopChoice
}

/** Failure of the HTTP call itself (network / non-JSON). Proxy-reported errors are results. */
export class VtopProxyUnavailableError extends Error {
  override name = 'VtopProxyUnavailableError'
}

/** Only local development may use an HTTP proxy. */
export function vtopProxyBaseUrl(): string {
  const url = new URL(process.env.VTOP_PROXY_URL || 'http://localhost:3001')
  const isLocal = url.hostname === 'localhost' || url.hostname === '127.0.0.1'
  if (
    url.protocol !== 'https:' &&
    !(isLocal && url.protocol === 'http:' && process.env.NODE_ENV !== 'production')
  ) {
    throw new Error('VTOP_PROXY_URL must use https')
  }
  return url.href.replace(/\/+$/, '')
}

/** Throws in production when the key is missing, instead of sending a request the proxy rejects. */
export function vtopProxyHeaders(): Record<string, string> {
  const key =
    process.env.VTOP_PROXY_API_KEY?.trim() ||
    (process.env.NODE_ENV !== 'production' && process.env.PROXY_API_KEY?.trim())
  if (!key && process.env.NODE_ENV === 'production') {
    throw new Error('VTOP_PROXY_API_KEY is not configured: the VTOP proxy requires it')
  }
  return {
    'Content-Type': 'application/json',
    ...(key ? { Authorization: `Bearer ${key}` } : {}),
  }
}

async function postVtop(
  path: '/vtop' | '/vtop/continue' | '/sync?stream=1' | '/vtop?stream=1',
  body:
    | VtopRunRequest
    | VtopContinueRequest
    | (VtopCredentialFields & { commands: readonly string[]; fresh?: boolean }),
  { timeoutMs = 330_000, signal }: { timeoutMs?: number; signal?: AbortSignal }
) {
  if (!(await featureOn('vtop'))) throw new VtopProxyUnavailableError('VTOP is off right now')
  let response: Response
  try {
    response = await fetch(`${vtopProxyBaseUrl()}${path}`, {
      method: 'POST',
      headers: vtopProxyHeaders(),
      redirect: 'manual',
      body: JSON.stringify(body),
      signal: signal
        ? AbortSignal.any([signal, AbortSignal.timeout(timeoutMs)])
        : AbortSignal.timeout(timeoutMs),
    })
  } catch (error) {
    throw new VtopProxyUnavailableError(
      error instanceof Error ? error.message : 'VTOP proxy request failed'
    )
  }
  if (response.status >= 300 && response.status < 400) {
    throw new VtopProxyUnavailableError('VTOP proxy redirects are not allowed')
  }
  return response
}

export function callVtopSync(
  { username, password }: VtopCredentialFields,
  commands: readonly string[],
  { force, signal }: { force?: boolean; signal?: AbortSignal } = {}
) {
  return postVtop('/sync?stream=1', { username, password, commands, fresh: force }, { signal })
}

/**
 * POSTs to the proxy and validates the body. HTTP error statuses still carry a result body
 * (`success: false`, `errorKind`, ...), which is returned rather than thrown.
 */
export async function callVtopProxy(
  path: '/vtop' | '/vtop/continue',
  body: VtopRunRequest | VtopContinueRequest,
  options: { timeoutMs?: number; signal?: AbortSignal } = {}
): Promise<VtopProxyResult> {
  if (
    typeof window === 'undefined' &&
    'command' in body &&
    !body.sessionId &&
    body.listing !== undefined
  ) {
    const { currentSession } = await import('./vtop-session-id')
    const sessionId = currentSession()
    if (sessionId) body = { ...body, sessionId }
  }
  const response = await postVtop(path, body, options)
  const payload: unknown = await response
    .text()
    .then(text => JSON.parse(text, omitVtopCredentials))
    .catch(() => null)
  const parsed = vtopProxyResultSchema.safeParse(payload)
  if (parsed.success) return parsed.data
  const errorBody = vtopProxyErrorSchema.safeParse(payload)
  const detail = errorBody.success ? errorBody.data : {}
  return {
    success: false,
    status: 'error',
    error: detail.error || detail.message || `VTOP proxy responded with HTTP ${response.status}`,
    errorKind: detail.errorKind || (response.ok ? 'protocol_error' : `http_${response.status}`),
    retryable: detail.retryable ?? response.status >= 500,
    requiresCredentials: detail.requiresCredentials ?? response.status === 401,
    ...(detail.field ? { field: detail.field } : {}),
    ...(detail.validIds ? { validIds: detail.validIds } : {}),
  }
}

export async function callTaskProxy(
  body: VtopRunRequest,
  progress: (message: string) => void,
  signal?: AbortSignal
) {
  const response = await postVtop('/vtop?stream=1', body, { signal, timeoutMs: 120000 })
  const reader = response.body?.pipeThrough(new TextDecoderStream()).getReader()
  if (!reader) throw new VtopProxyUnavailableError()
  let buffer = ''
  for (;;) {
    const { done, value } = await reader.read()
    buffer += value ?? ''
    const lines = buffer.split('\n')
    buffer = done ? '' : (lines.pop() ?? '')
    for (const line of lines) {
      if (!line.trim()) continue
      const event = JSON.parse(line, omitVtopCredentials)
      if (event.result || typeof event.success === 'boolean')
        return vtopProxyResultSchema.parse(event.result ?? event)
      if (typeof event.message === 'string') progress(event.message)
    }
    if (done) throw new VtopProxyUnavailableError()
  }
}

export async function warmVtop() {
  const response = await fetch(vtopProxyBaseUrl() + '/stats', {
    headers: vtopProxyHeaders(),
    redirect: 'manual',
    signal: AbortSignal.timeout(30000),
  })
  await response.body?.cancel()
}
