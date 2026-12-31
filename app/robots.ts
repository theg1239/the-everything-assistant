import type { MetadataRoute } from 'next'

import { site } from '@/lib/link-preview'

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: ['/api/', '/listen/socket/'],
    },
    sitemap: site + '/sitemap.xml',
  }
}
