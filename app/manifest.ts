import type { MetadataRoute } from 'next'

export default function manifest(): MetadataRoute.Manifest {
  return {
    short_name: 'everything asst.',
    name: 'the everything assistant',
    start_url: '.',
    display: 'standalone',
    theme_color: '#070a13',
    background_color: '#070a13',
    icons: [
      {
        src: '/icons/icon-192.png',
        type: 'image/png',
        sizes: '192x192',
      },
      {
        src: '/icons/icon-512.png',
        type: 'image/png',
        sizes: '512x512',
      },
    ],
  }
}
