import { securityHeaders, contentSecurityPolicy, sketchPolicy } from './lib/security-headers'
import type { NextConfig } from 'next'

const STATIC_ASSET_CACHE_CONTROL = 'public, max-age=604800, stale-while-revalidate=2592000'

const SECURITY_HEADERS = Object.entries({
  ...securityHeaders,
  'Content-Security-Policy': contentSecurityPolicy(),
}).map(([key, value]) => ({ key, value }))

const subjectPages = {
  mathematics: 'bmat101l',
  physics: 'bphy101l',
  chemistry: 'bchy101l',
  calculus: 'bmat101l',
  'linear-algebra': 'bmat201l',
  'probability-statistics': 'bmat202l',
  'discrete-mathematics': 'bmat205l',
  'computer-science': 'bcse102l',
  'data-structures': 'bcse202l',
  'database-systems': 'bcse302l',
  'operating-systems': 'bcse303l',
  'computer-networks': 'bcse308l',
  'computer-architecture': 'bcse205l',
  'theory-of-computation': 'bcse304l',
  'compiler-design': 'bcse307l',
  'software-engineering': 'bcse301l',
  'machine-learning': 'bcse209l',
  'artificial-intelligence': 'bcse306l',
  'deep-learning': 'bcse332l',
  'data-mining': 'bcse208l',
  'digital-electronics': 'bece102l',
  microprocessors: 'bece204l',
  'vlsi-design': 'bece303l',
  'signals-systems': 'bece202l',
  'embedded-systems': 'bcse305l',
  'web-technologies': 'bite304l',
  'information-security': 'bcse317l',
  cryptography: 'bcse309l',
  'cloud-computing': 'bite412l',
  'internet-of-things': 'bcse401l',
  'big-data': 'bcse402l',
}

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
      ...Object.entries(subjectPages).map(([subject, code]) => ({
        source: '/features/past-papers/subject/' + subject,
        destination: '/features/past-papers/course/' + code,
        permanent: true,
      })),
      { source: '/assets/tea-icon.png', destination: '/icons/icon-512.png', permanent: true },
    ]
  },
}

export default nextConfig
