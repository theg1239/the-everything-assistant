export async function fetchDirect(input: RequestInfo | URL, init?: RequestInit) {
  const response = await fetch(input, { ...init, redirect: 'manual' })
  if (response.type !== 'opaqueredirect' && (response.status < 300 || response.status > 399))
    return response
  await response.body?.cancel()
  throw Error('unexpected redirect')
}
