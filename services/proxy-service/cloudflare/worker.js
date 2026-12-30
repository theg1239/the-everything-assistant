import { DurableObject } from 'cloudflare:workers'

const idleMs = 75 * 60 * 1000
const api = /^\/(vtop|vtop\/continue|vtop-sync|sync|stats)\/?$/i
const download = /^\/(files\/(bundle\/)?[^/]+\/[^/]+|download\/[^/]+)\/?$/i

async function authorized(headers, secret) {
  const bearer = headers.get('authorization')?.match(/^Bearer\s+(.+)$/i)
  const key = (bearer?.[1] || headers.get('x-proxy-key') || '').trim()
  if (!key) return false
  const digest = value => crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))
  return crypto.subtle.timingSafeEqual(await digest(key), await digest(secret))
}

export default {
  async fetch(request, env, ctx) {
    const { pathname } = new URL(request.url)
    const isHealth = /^\/health\/?$/i.test(pathname)
    if (!isHealth && !api.test(pathname) && !download.test(pathname)) return new Response(null, { status: 404 })
    if (!env.PROXY_API_KEY?.trim() || !env.PROXY_TOKEN_SECRET?.trim()) {
      return Response.json(
        { success: false, errorKind: 'auth_not_configured', error: 'Proxy authentication is not configured.' },
        { status: 503 }
      )
    }
    // Container time is billed outside the account's spend caps, so only authenticated calls may start it.
    if (isHealth) return Response.json({ status: 'ok' })
    if (request.method === 'OPTIONS') return new Response(null, { status: 204 })
    if (api.test(pathname) && !(await authorized(request.headers, env.PROXY_API_KEY))) {
      return Response.json(
        { success: false, errorKind: 'unauthorized', error: 'Missing or invalid proxy credentials.' },
        { status: 401, headers: { 'WWW-Authenticate': 'Bearer realm="vtop-proxy"' } }
      )
    }
    const upstream = new Request(request)
    upstream.headers.delete('forwarded')
    upstream.headers.delete('x-forwarded-host')
    upstream.headers.set('x-forwarded-for', request.headers.get('cf-connecting-ip') || '127.0.0.1')
    upstream.headers.set('x-forwarded-proto', 'https')
    // One fixed name caps this Worker at one container and keeps signed downloads on their owner.
    return ctx.exports.VtopProxy.getByName('vtop').fetch(upstream)
  },
}

export class VtopProxy extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env)
    if (ctx.container.running) ctx.blockConcurrencyWhile(() => ctx.container.setInactivityTimeout(idleMs))
  }

  async ready() {
    const container = this.ctx.container
    const { kv } = this.ctx.storage
    // A release leaves the running container on its old image. Replace it on the first request after.
    const image = JSON.stringify(container.images.proxy)
    if (container.running && kv.get('image') !== image) await container.destroy()
    if (!container.running) {
      container.start({
        image: container.images.proxy,
        instance: 'basic',
        enableInternet: true,
        env: {
          PROXY_API_KEY: this.env.PROXY_API_KEY,
          PROXY_TOKEN_SECRET: this.env.PROXY_TOKEN_SECRET,
          PROXY_PUBLIC_URL: this.env.PROXY_PUBLIC_URL,
          ALLOWED_ORIGINS: this.env.ALLOWED_ORIGINS,
          TRUST_PROXY: '1',
          CLI_MAX_CONCURRENCY: '4',
          RESULT_CACHE_MAX_ENTRIES: '500',
        },
      })
      kv.put('image', image)
      await container.setInactivityTimeout(idleMs)
    }
    const port = container.getTcpPort(3001)
    const deadline = Date.now() + 25000
    while (container.running && Date.now() < deadline) {
      try {
        const response = await port.fetch('http://localhost/health', { signal: AbortSignal.timeout(1500) })
        await response.body?.cancel()
        if (response.ok) return
      } catch {
        // The process can be running before Express binds its port.
      }
      await new Promise(resolve => setTimeout(resolve, 200))
    }
    throw new Error('Proxy startup timed out')
  }

  async fetch(request) {
    try {
      if (!this.ctx.container.running) {
        this.readiness = undefined
        // Downloads live on the container's disk, so a stopped container has none left to serve.
        if (download.test(new URL(request.url).pathname)) {
          return Response.json({ success: false, error: 'This download has expired', errorKind: 'not_found' }, { status: 410 })
        }
      }
      this.readiness ??= this.ready()
      await this.readiness
      // Replay only the readiness probe. A VTOP request can submit a form.
      // Container ports only accept http URLs; X-Forwarded-Proto carries the public scheme.
      const url = request.url.replace(/^https:/, 'http:')
      return await this.ctx.container.getTcpPort(3001).fetch(new Request(url, request))
    } catch (error) {
      console.error('Proxy request failed:', error instanceof Error ? error.message : 'unknown error')
      this.readiness = undefined
      return Response.json({ success: false, error: 'Proxy unavailable', errorKind: 'busy', retryable: true }, { status: 503 })
    }
  }
}
