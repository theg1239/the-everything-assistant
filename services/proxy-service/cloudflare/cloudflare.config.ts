import { bindings, defineConfig, defineContainer, exports } from 'cf/config'
import * as entrypoint from './worker.js' with { type: 'cf-worker' }

const proxy = defineContainer({
  name: 'vtop-proxy',
  schedulingPolicy: 'durable-object',
  images: { proxy: { dockerfile: '../Dockerfile', buildContext: '../../..' } },
  ssh: { enabled: false },
  observability: { enabled: false },
})

export default defineConfig({
  worker: {
    name: 'vtop-proxy',
    entrypoint,
    previewUrls: false,
    compatibilityDate: '2026-12-01',
    observability: { enabled: false },
    exports: { VtopProxy: exports.durableObject({ storage: 'sqlite', container: proxy }) },
    env: {
      PROXY_API_KEY: bindings.secret(),
      PROXY_TOKEN_SECRET: bindings.secret(),
      PROXY_PUBLIC_URL: bindings.text('https://vtop-proxy.ishaan2014.workers.dev'),
      ALLOWED_ORIGINS: bindings.text('https://www.everything-assistant.com'),
    },
  },
  containers: [proxy],
})
