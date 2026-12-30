export const imageOrigins = [
  'https://vit.ac.in',
  'https://gravitas.vit.ac.in',
  'https://cdn.everything-assistant.com',
  'https://i.ytimg.com',
  'https://i.scdn.co',
  'https://lh3.googleusercontent.com',
]

export const documentOrigins = [
  'https://storage.googleapis.com/examcooker/',
  'https://drive.google.com',
  'https://examcooker.acmvit.in',
  'https://www.papers.codechefvit.com',
  'https://papers.codechefvit.com',
  'https://cdn.everything-assistant.com',
]

export function webUrl(value: unknown) {
  if (typeof value !== 'string' || !/^https?:\/\//i.test(value)) return
  try {
    const url = new URL(value)
    return url.username || url.password ? undefined : url.href
  } catch {
    return
  }
}

export function imageUrl(value: unknown) {
  const href = webUrl(value)
  if (!href) return
  const url = new URL(href)
  if (imageOrigins.includes(url.origin)) return href
  if (
    url.pathname === '/api/files/upload' &&
    url.origin ===
      (typeof window === 'undefined' ? process.env.NEXT_PUBLIC_BASE_URL : window.location.origin)
  )
    return href
  return undefined
}

/** A readable name for a page that came without a title. */
export function sourceName(href: string) {
  const { hostname, pathname } = new URL(href)
  const site = hostname.replace(/^www\./, '')
  const page = pathname.split('/').filter(Boolean).pop() ?? ''
  const name = decodeURIComponent(page.replace(/%(?![\da-f]{2})/gi, ''))
    .replace(/\.\w{2,5}$/, '')
    .replace(/[-_+\s]+/g, ' ')
    .trim()
  return /[a-z]{3}/i.test(name) && name.length <= 60 ? `${name.toLowerCase()}, ${site}` : site
}

export function pdfUrlForFrame(value: unknown) {
  const href = webUrl(value)
  if (!href) return
  const url = new URL(href)
  if (
    typeof window !== 'undefined' &&
    url.origin === window.location.origin &&
    url.pathname === '/api/files/upload' &&
    /^\?id=t?[\w-]{21}$/.test(url.search)
  )
    return href
  if (
    !documentOrigins.some(
      source => source === url.origin || (source.endsWith('/') && href.startsWith(source))
    )
  )
    return
  if (url.hostname === 'drive.google.com') {
    const file = /^\/file\/d\/([\w-]+)\/(?:view|preview)$/.exec(url.pathname)
    if (!file) return
    return `https://drive.google.com/file/d/${file[1]}/preview`
  }
  if (!url.pathname.toLowerCase().endsWith('.pdf')) return
  return href
}

export function openWebUrl(value: unknown) {
  const href = webUrl(value)
  if (href) window.open(href, '_blank', 'noopener,noreferrer')
}
