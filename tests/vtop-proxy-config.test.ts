import assert from 'node:assert/strict'
import test, { afterEach } from 'node:test'
import { createServer } from 'node:http'
import { callVtopSync, vtopProxyBaseUrl, vtopProxyHeaders } from '../lib/vtop-proxy'

const original = process.env.VTOP_PROXY_URL
afterEach(() => {
  if (original === undefined) delete process.env.VTOP_PROXY_URL
  else process.env.VTOP_PROXY_URL = original
})

test('vtopProxyBaseUrl requires https for remote proxies and accepts local http', () => {
  process.env.VTOP_PROXY_URL = 'http://proxy.example'
  assert.throws(() => vtopProxyBaseUrl(), /https/)

  process.env.VTOP_PROXY_URL = 'https://proxy.example/'
  assert.equal(vtopProxyBaseUrl(), 'https://proxy.example')

  process.env.VTOP_PROXY_URL = 'http://127.0.0.1:3001'
  assert.equal(vtopProxyBaseUrl(), 'http://127.0.0.1:3001')
})

test('production requires an HTTPS proxy and its dedicated API key', () => {
  const env = process.env
  try {
    process.env = {
      ...env,
      NODE_ENV: 'production',
      VTOP_PROXY_URL: 'http://localhost:3001',
      VTOP_PROXY_API_KEY: ' ',
      PROXY_API_KEY: 'other',
    }
    assert.throws(() => vtopProxyBaseUrl(), /https/)
    assert.throws(() => vtopProxyHeaders(), /VTOP_PROXY_API_KEY/)
  } finally {
    process.env = env
  }
})

test('sync refuses a redirect without forwarding credentials', async t => {
  const paths: string[] = []
  const server = createServer((request, response) => {
    paths.push(request.url ?? '')
    if (request.url === '/sync?stream=1') response.writeHead(307, { Location: '/other' })
    response.end('{}')
  })
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
  t.after(() => {
    server.close()
  })
  const address = server.address()
  assert.ok(address && typeof address === 'object')
  process.env.VTOP_PROXY_URL = `http://127.0.0.1:${address.port}`
  await assert.rejects(
    callVtopSync({ username: 'student', password: 'test' }, ['marks']),
    /redirect/
  )
  assert.deepEqual(paths, ['/sync?stream=1'])
})

test('only an explicit refusal or lock pauses a saved login', async () => {
  const { classifyVtopFailure, rejectedStoredCredentials } = await import('../lib/vtop-errors')
  for (const errorKind of ['vtop_unavailable', 'captcha_failed', 'protocol_error', 'login_failed']) {
    const result = { success: false, errorKind, error: 'Invalid LoginId/Password' }
    assert.equal(classifyVtopFailure(result), 'other')
    assert.equal(rejectedStoredCredentials(result), false)
  }
  for (const errorKind of ['invalid_credentials', 'account_locked']) {
    assert.equal(classifyVtopFailure({ success: false, errorKind }), 'auth_rejected')
  }
})
