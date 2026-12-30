import assert from 'node:assert/strict'

const base = process.env.PROXY_BASE_URL || 'http://127.0.0.1:8789'
const key = process.env.PROXY_API_KEY
assert.ok(key)
const bearer = { Authorization: 'Bearer ' + key }
const get = (path, headers) => fetch(base + path, { headers, redirect: 'error' })
const post = (path, headers) => fetch(base + path, { method: 'POST', headers, redirect: 'error' })

for (const path of ['/vtop', '/sync', '/vtop/continue', '/vtop-sync']) {
  assert.equal((await post(path)).status, 401, path)
}
assert.equal((await get('/stats', { Authorization: 'Bearer invalid' })).status, 401)
for (const path of [
  '/mcp',
  '/mcp/messages',
  '/register',
  '/oauth/token',
  '/oauth/authorize',
  '/vtop-interactive',
  '/internal/cli-top/latest.json',
]) {
  assert.equal((await post(path, bearer)).status, 404, path)
}
assert.deepEqual(await (await get('/health')).json(), { status: 'ok' })
for (const path of ['/', '/commands']) assert.equal((await get(path)).status, 404, path)
if (process.env.EXPECT_ASLEEP) assert.equal((await get('/files/invalid/file.pdf')).status, 410)
const start = Date.now()
const stats = await get('/stats', bearer)
assert.equal(stats.status, 200)
console.log('Authenticated /stats completed in', Date.now() - start, 'ms')
assert.equal((await get('/stats', { 'X-Proxy-Key': key })).status, 200)
assert.equal((await get('/files/invalid/file.pdf')).status, 403)
assert.equal((await post('/vtop', bearer)).status, 400)
for (const [path, kind] of [
  ['/vtop/continue', 'token_invalid'],
  ['/sync?stream=1', 'missing_credentials'],
]) {
  const result = await post(path, bearer)
  assert.equal(result.status, 400, path)
  assert.equal((await result.json()).errorKind, kind)
}
console.log('Worker routing, authentication, closed bot routes and unsigned file rejection passed')
