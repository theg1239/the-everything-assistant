import handler from 'vinext/server/app-router-entry'
import type { env } from 'cloudflare:workers'
import { exports as workerExports } from 'cloudflare:workers'
import {
  securityHeaders,
  contentSecurityPolicy,
  filePolicy,
  sketchPolicy,
} from '../lib/security-headers'
import { uploadPath } from '../lib/upload-access'
import { purgeDeleted } from '../lib/db'
import { startDue } from '../lib/dream/schedule'
import { CODE } from '../lib/listen/room'
import { lifetime, RequestLifetime } from './lifetime'

export { Overnight } from './dream'
export { AccessState } from './access-state'
export { ListeningRoom } from './listening-room'

type Context = {
  waitUntil(task: Promise<unknown>): void
  passThroughOnException(): void
}

export default {
  async scheduled() {
    const scope = new RequestLifetime()
    await lifetime.run(scope, async () => {
      try {
        const now = new Date()
        await Promise.all([
          startDue(now, workerExports.Overnight),
          purgeDeleted(now).catch(error => console.error('deleted chats were kept', error)),
        ])
      } finally {
        await scope.finish()
      }
    })
  },
  fetch(request: Request, bindings: typeof env, ctx: Context) {
    // Passkeys and sign-in cookies belong to https on www.
    const url = new URL(request.url)
    if (
      url.hostname === 'everything-assistant.com' ||
      (url.hostname === 'www.everything-assistant.com' && url.protocol === 'http:')
    ) {
      url.protocol = 'https:'
      url.hostname = 'www.everything-assistant.com'
      return Response.redirect(url.href, 308)
    }
    const code = url.pathname.match(/^\/listen\/socket\/(.+)$/)?.[1]
    if (code) {
      // Browsers let any site open a socket here, so the page it came from must be ours.
      const ours = request.headers.get('Origin') === url.origin
      const live = request.headers.get('Upgrade') === 'websocket'
      if (!ours || !live || !CODE.test(code)) return new Response('not a room', { status: 400 })
      return workerExports.ListeningRoom.getByName(code).fetch(request)
    }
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
          url.pathname === '/hub/sketch' &&
          response.headers.get('Content-Security-Policy') === sketchPolicy
        const file =
          url.pathname === uploadPath &&
          url.searchParams.get('view') === '1' &&
          response.headers.get('Content-Type') === 'application/pdf'
        const framed = sketch ? sketchPolicy : file ? filePolicy : null
        headers.set('Content-Security-Policy', framed ?? policy)
        if (framed) headers.set('X-Frame-Options', 'SAMEORIGIN')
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
