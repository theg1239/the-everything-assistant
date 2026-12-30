import { documentOrigins, imageOrigins } from './output-url'

export const sketchPolicy = [
  "default-src 'none'",
  "script-src 'unsafe-inline'",
  "script-src-attr 'none'",
  "style-src 'unsafe-inline'",
  // Only a disposable, in-memory worker executes sketch code.
  'worker-src blob:',
  "base-uri 'none'",
  "form-action 'none'",
  "frame-ancestors 'self'",
  'sandbox allow-scripts',
].join('; ')

const turnstile = 'https://challenges.cloudflare.com'
const youtube = 'https://www.youtube.com'
const analytics = new Set([
  'https://us.i.posthog.com',
  'https://us-assets.i.posthog.com',
  'https://eu.i.posthog.com',
  'https://eu-assets.i.posthog.com',
])
const host = process.env.NEXT_PUBLIC_POSTHOG_HOST
if (host && /^https:\/\//i.test(host)) analytics.add(new URL(host).origin)
const posthog = [...analytics].join(' ')

export function contentSecurityPolicy(nonce?: string) {
  // Next development uses inline scripts and HMR. The Worker supplies a new nonce per request.
  const bootstrap = nonce
    ? `'nonce-${nonce}'`
    : process.env.NODE_ENV === 'development'
      ? "'unsafe-inline' 'unsafe-eval'"
      : "'unsafe-inline'"
  return [
    "default-src 'self'",
    `script-src 'self' ${bootstrap} ${turnstile} ${youtube} https://s.ytimg.com ${posthog}`,
    "script-src-attr 'none'",
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' data: blob: ${imageOrigins.join(' ')}`,
    "font-src 'self' data:",
    `connect-src 'self' ${turnstile} ${youtube} ${posthog} https://gravitas.vit.ac.in`,
    "media-src 'self' blob:",
    `frame-src 'self' ${turnstile} ${youtube} https://www.youtube-nocookie.com ${documentOrigins.join(' ')}`,
    "worker-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self' https://accounts.google.com https://accounts.spotify.com",
    "frame-ancestors 'none'",
  ].join('; ')
}

export const securityHeaders = {
  'Strict-Transport-Security': 'max-age=63072000',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'X-Frame-Options': 'DENY',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
}
