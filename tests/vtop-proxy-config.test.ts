import assert from 'node:assert/strict'
import test, { afterEach } from 'node:test'
import { vtopProxyBaseUrl } from '../lib/vtop-proxy'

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
