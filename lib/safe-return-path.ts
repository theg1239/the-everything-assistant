const PLACEHOLDER_ORIGIN = 'https://return.invalid'

export function safeReturnPath(raw?: string): string {
  if (!raw?.startsWith('/') || !URL.canParse(raw, PLACEHOLDER_ORIGIN)) return '/'
  const url = new URL(raw, PLACEHOLDER_ORIGIN)
  if (url.origin !== PLACEHOLDER_ORIGIN || url.pathname.startsWith('//')) return '/'
  if (url.pathname === '/login' || url.pathname.startsWith('/login/')) return '/'
  return url.pathname + url.search + url.hash
}
