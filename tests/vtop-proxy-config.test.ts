import assert from 'node:assert/strict'
import test, { afterEach } from 'node:test'
import { vtopProxyBaseUrl, vtopProxyHeaders } from '../lib/vtop-proxy'

const original = process.env.VTOP_PROXY_URL
afterEach(() => {
  if (original === undefined) delete process.env.VTOP_PROXY_URL
  else process.env.VTOP_PROXY_URL = original
})

test('refuses to send VTOP passwords to a remote proxy over plain http', () => {
  process.env.VTOP_PROXY_URL = 'http://proxy.example'
  assert.throws(() => vtopProxyBaseUrl(), /https/)
})

test('accepts https and a local proxy', () => {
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
