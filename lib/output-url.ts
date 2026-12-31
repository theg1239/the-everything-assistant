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
  'https://examcookerprodsi.blob.core.windows.net/exam-assets/',
  'https://drive.google.com',
  'https://examcooker.acmvit.in',
  'https://cdn.everything-assistant.com',
]

export const papersPath = '/api/papers/'

export const syllabusUrl = (file: string) =>
  documentOrigins[0] + 'syllabi/' + encodeURIComponent(file)

export function webUrl(value: unknown) {
  if (typeof value !== 'string' || !/^https?:\/\//i.test(value)) return
  try {
    const url = new URL(value)
    return url.username || url.password ? undefined : url.href
  } catch {
    return
  }
}

export function pagePath(value: unknown) {
  if (typeof value !== 'string' || !/^\/(?![/\\])/.test(value)) return
  const { origin, pathname, search, hash } = new URL(value, 'https://page.invalid')
  const page = origin === 'https://page.invalid' && !/^\/(api|_next)(\/|$)/i.test(pathname)
  return page ? pathname + search + hash : undefined
}

export function imageUrl(value: unknown) {
  const href = webUrl(value)
  if (!href) return
  const url = new URL(href)
  if (imageOrigins.includes(url.origin)) return href
  if (url.pathname === '/api/files/upload' && url.origin === ownOrigin()) return href
  return undefined
}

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

const ownOrigin = () =>
  typeof window === 'undefined' ? process.env.NEXT_PUBLIC_BASE_URL : window.location.origin

export function documentUrl(value: unknown) {
  const href = webUrl(value)
  if (!href) return
  const url = new URL(href)
  const { origin, pathname, searchParams } = url
  if (origin === ownOrigin() && pathname === '/api/files/upload') {
    const id = searchParams.get('id') ?? ''
    return /^t?[\w-]{21}$/.test(id) ? `${origin}${pathname}?id=${id}&view=1` : undefined
  }
  if (origin === ownOrigin() && pathname.startsWith(papersPath) && /\.pdf$/i.test(pathname))
    return origin + pathname
  if (
    !documentOrigins.some(prefix => href === prefix || href.startsWith(prefix.replace(/\/?$/, '/')))
  )
    return
  if (origin === 'https://drive.google.com') {
    const file = pathname.match(/^\/file\/d\/([\w-]+)/)
    return file ? `https://drive.google.com/file/d/${file[1]}/preview` : undefined
  }
  if (
    origin === 'https://examcooker.acmvit.in' &&
    /^\/past_papers\/\w+\/paper\/[\w-]+$/.test(pathname)
  )
    return href
  return pathname.toLowerCase().endsWith('.pdf') ? href : undefined
}

export const opensInTab = () =>
  !navigator.pdfViewerEnabled || window.matchMedia('(hover: none)').matches
