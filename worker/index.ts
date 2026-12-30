import handler from 'vinext/server/app-router-entry'
import type { env } from 'cloudflare:workers'
import { securityHeaders, contentSecurityPolicy, sketchPolicy } from '../lib/security-headers'
import { runBriefingBatch } from '../lib/hub/scheduled-briefing'
import { lifetime, RequestLifetime } from './lifetime'

export { AccessState } from './access-state'

type Context = {
  waitUntil(task: Promise<unknown>): void
  passThroughOnException(): void
}

export default {
  async scheduled(_event: unknown, bindings: typeof env) {
    if (!bindings.EMAIL || !process.env.EMAIL_DAILY_LIMIT) return
    const scope = new RequestLifetime()
    await lifetime.run(scope, async () => {
      try {
        await runBriefingBatch(new Date())
      } finally {
        await scope.finish()
      }
    })
  },
  fetch(request: Request, bindings: typeof env, ctx: Context) {
    const scope = new RequestLifetime()
    return lifetime.run(scope, async () => {
      let sent: Promise<void> | undefined
      try {
        const nonce = crypto.randomUUID().replaceAll('-', '')
        const policy = contentSecurityPolicy(nonce)
        const incoming = new Headers(request.headers)
        incoming.set('Content-Security-Policy', policy)
        incoming.set('X-Nonce', nonce)
        const response = await handler.fetch(
          new Request(request, { headers: incoming }),
          bindings,
          {
            waitUntil: scope.waitUntil,
            passThroughOnException: () => ctx.passThroughOnException(),
          }
        )
        // Assets bypass this handler. Dynamic pages, RSC payloads and APIs are private.
        const headers = new Headers(response.headers)
        for (const [key, value] of Object.entries(securityHeaders)) headers.set(key, value)
        const sketch =
          new URL(request.url).pathname === '/hub/sketch' &&
          response.headers.get('Content-Security-Policy') === sketchPolicy
        headers.set('Content-Security-Policy', sketch ? sketchPolicy : policy)
        if (sketch) headers.set('X-Frame-Options', 'SAMEORIGIN')
        headers.set('Cache-Control', 'private, no-store, max-age=0')
        headers.set('CDN-Cache-Control', 'no-store')
        headers.set('Cloudflare-CDN-Cache-Control', 'no-store')
        const init = { status: response.status, statusText: response.statusText, headers }
        if (!response.body) return new Response(null, init)

        const { readable, writable } = new TransformStream<Uint8Array, Uint8Array>()
        sent = response.body.pipeTo(writable)
        return new Response(readable, init)
      } finally {
        // pipeTo propagates cancellation and errors to the client. Both paths must release the pools.
        const finish = () => scope.finish()
        ctx.waitUntil(sent ? sent.then(finish, finish) : finish())
      }
    })
  },
}
