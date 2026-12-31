import { securityHeaders, contentSecurityPolicy, sketchPolicy } from './lib/security-headers'
import type { NextConfig } from 'next'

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
  experimental: { staleTimes: { static: 30 } },
  outputFileTracingExcludes: { '*': ['./services/**/*'] },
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
      ...['terms', 'privacy'].map(name => ({
        source: '/' + name,
        destination: '/guidelines/' + name,
        permanent: true,
      })),
      { source: '/assets/tea-icon.png', destination: '/icons/icon-512.png', permanent: true },
    ]
  },
}

export default nextConfig
