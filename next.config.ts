import { securityHeaders, contentSecurityPolicy, sketchPolicy } from './lib/security-headers'
import type { NextConfig } from 'next'

/**
 * Public images aren't content-hashed, so they get a week of fresh caching plus a
 * long stale-while-revalidate window instead of `immutable`. Mirrors public/_headers
 * for Cloudflare's asset server.
 */
const STATIC_ASSET_CACHE_CONTROL = 'public, max-age=604800, stale-while-revalidate=2592000'

const SECURITY_HEADERS = Object.entries({
  ...securityHeaders,
  'Content-Security-Policy': contentSecurityPolicy(),
}).map(([key, value]) => ({ key, value }))

const nextConfig: NextConfig = {
  turbopack: {},
  typescript: { ignoreBuildErrors: false },
  images: { unoptimized: true },
  reactCompiler: true,
  // A chat fetched on hover is used for this long at most, in case another device added to it.
  experimental: { staleTimes: { static: 30 } },
  outputFileTracingExcludes: { '*': ['./ai-chatbot-main/**/*', './services/**/*'] },
  async headers() {
    return [
      { source: '/:path*', headers: SECURITY_HEADERS },
      {
        source: '/hub/sketch',
        headers: [
          { key: 'Content-Security-Policy', value: sketchPolicy },
          { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
          { key: 'Referrer-Policy', value: 'no-referrer' },
        ],
      },
      ...['/onboarding-artwork/:path*', '/icons/:path*', '/assets/:path*', '/previews/:path*'].map(
        source => ({
          source,
          headers: [{ key: 'Cache-Control', value: STATIC_ASSET_CACHE_CONTROL }],
        })
      ),
    ]
  },
  async redirects() {
    // Old asset URLs: broadcast slides stored in the DB, social-card caches and
    // external links may still point at the pre-WebP/resized files.
    return [
      {
        source: '/onboarding-artwork/:name(artwork\\d*)\\.png',
        destination: '/onboarding-artwork/:name.webp',
        permanent: true,
      },
      ...['/og-image.png', '/og-image.jpg'].map(source => ({
        source,
        destination: '/previews/home.png',
        permanent: true,
      })),
      { source: '/assets/tea-icon.png', destination: '/icons/icon-512.png', permanent: true },
    ]
  },
}

export default nextConfig
