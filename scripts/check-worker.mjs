import assert from 'node:assert/strict'

const origin = new URL(`http://127.0.0.1:${process.argv[2] ?? 4173}`)

async function check(path, status, contentType, headers) {
  const response = await fetch(new URL(path, origin), {
    headers,
    redirect: 'manual',
    signal: AbortSignal.timeout(15000),
  })
  console.log(response.status, path)
  assert.equal(response.status, status, path)
  if (contentType) assert.ok(response.headers.get('content-type')?.startsWith(contentType), path)
  if (contentType !== 'image/png') {
    assert.match(response.headers.get('cache-control') ?? '', /private.*no-store/, path)
    assert.equal(response.headers.get('cdn-cache-control'), 'no-store', path)
    assert.equal(response.headers.get('cloudflare-cdn-cache-control'), 'no-store', path)
  }
  return response
}

const pages = ['/', '/login', '/?guest=1', '/features', '/guidelines/privacy', '/guidelines/terms']
for (const path of [...pages, '/updates', '/updates']) {
  const page = await check(path, 200, 'text/html')
  assert.match(await page.text(), /<html\b/)
}

const rsc = await check('/login?_rsc', 200, 'text/x-component', {
  RSC: '1',
  Accept: 'text/x-component',
})
await rsc.arrayBuffer()
const icon = await check('/icons/icon-512.png', 200, 'image/png')
assert.equal(Buffer.from(await icon.arrayBuffer()).toString('hex', 0, 8), '89504e470d0a1a0a')
const providers = await check('/api/auth/providers', 200, 'application/json')
assert.equal((await providers.json()).google?.id, 'google')

for (const path of ['/api/chats', '/api/knowledge', '/api/user/preferences']) {
  await check(path, 401)
}
