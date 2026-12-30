import assert from 'node:assert/strict'

const base = 'http://127.0.0.1:8789'
const key = process.env.PROXY_API_KEY
assert.ok(key)
const bearer = { Authorization: 'Bearer ' + key }
const get = (path, headers) => fetch(base + path, { headers, redirect: 'error' })
const post = (path, headers) => fetch(base + path, { method: 'POST', headers, redirect: 'error' })

for (const path of ['/vtop', '/sync', '/vtop/continue', '/vtop-sync', '/vtop-interactive', '/vtop-interactive-continue']) {
  assert.equal((await post(path)).status, 401, path)
}
assert.equal((await get('/stats', { Authorization: 'Bearer invalid' })).status, 401)
for (const path of ['/mcp', '/mcp/messages', '/register', '/oauth/token', '/oauth/authorize', '/internal/cli-top/latest.json']) {
  assert.equal((await post(path, bearer)).status, 404, path)
}
const start = Date.now()
const [health, stats] = await Promise.all([get('/health'), get('/stats', bearer)])
assert.equal(health.status, 200)
assert.equal(stats.status, 200)
const status = await health.json()
assert.equal(status.auth, 'shared-secret')
assert.equal(status.binary, true)
console.log('Concurrent /health and /stats completed in', Date.now() - start, 'ms')
assert.equal((await get('/stats', { 'X-Proxy-Key': key })).status, 200)
assert.equal((await get('/files/invalid/file.pdf')).status, 403)
assert.equal((await post('/vtop', bearer)).status, 400)
for (const path of ['/vtop/continue', '/sync?stream=1']) {
  const result = await post(path, bearer)
  assert.equal(result.status, 400, path)
  assert.equal((await result.json()).errorKind, 'missing_credentials')
}
console.log('Worker routing, authentication, closed bot routes and unsigned file rejection passed')
