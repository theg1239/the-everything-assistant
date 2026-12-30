export type HostingPlatform = 'cloudflare' | 'other'

export function detectHostingPlatform(): HostingPlatform {
  if (typeof navigator !== 'undefined' && navigator.userAgent === 'Cloudflare-Workers') {
    return 'cloudflare'
  }
  return 'other'
}

const IP_PATTERN = /^[0-9a-f:.]{2,45}$/i

const cleanIp = (value: string | null | undefined): string | null => {
  const ip = value?.trim()
  return ip && IP_PATTERN.test(ip) ? ip.toLowerCase() : null
}

/**
 * Cloudflare overwrites CF-Connecting-IP. On Node trust the nearest proxy hop.
 */
export function getClientIp(headers: Headers, platform: HostingPlatform): string | null {
  switch (platform) {
    case 'cloudflare':
      return cleanIp(headers.get('cf-connecting-ip'))
    case 'other':
      return (
        cleanIp(headers.get('x-forwarded-for')?.split(',').at(-1)) ??
        cleanIp(headers.get('x-real-ip'))
      )
  }
}
