import { sketchPolicy } from '@/lib/security-headers'
import { frame } from './frame'

export function GET() {
  return new Response(frame, {
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Content-Security-Policy': sketchPolicy,
      'X-Frame-Options': 'SAMEORIGIN',
      'Referrer-Policy': 'no-referrer',
      'Cache-Control': 'private, no-store',
      'X-Robots-Tag': 'noindex',
    },
  })
}
