import { fileURLToPath } from 'node:url'
import { cloudflare } from '@cloudflare/vite-plugin'
import vinext from 'vinext'
import { defineConfig, type Plugin } from 'vite'

const localPath = (file: string) => fileURLToPath(new URL(file, import.meta.url))

const browserOnly: Plugin = {
  name: 'browser-only',
  enforce: 'pre',
  applyToEnvironment: ({ name }) => name !== 'client',
  resolveId: id =>
    /^@streamdown\/(code|mermaid)$/.test(id) ? localPath('./lib/browser-only.ts') : null,
}

export default defineConfig({
  resolve: {
    alias: [
      {
        find: '@/lib/access-store',
        replacement: localPath('./worker/access-store.ts'),
      },
      {
        find: '@/prisma/generated/client',
        replacement: localPath('./prisma/generated-worker/client.ts'),
      },
      {
        find: '@/lib/listen/rooms',
        replacement: localPath('./worker/rooms.ts'),
      },
      {
        find: '@/lib/upload-storage',
        replacement: localPath('./worker/upload-storage.ts'),
      },
      {
        find: '@/lib/runtime',
        replacement: localPath('./lib/runtime.ts'),
        customResolver(id) {
          return this.environment.name === 'rsc' ? localPath('./worker/runtime.ts') : id
        },
      },
    ],
  },
  plugins: [
    browserOnly,
    vinext({ react: { compiler: true } }),
    cloudflare({ viteEnvironment: { name: 'rsc', childEnvironments: ['ssr'] } }),
  ],
})
