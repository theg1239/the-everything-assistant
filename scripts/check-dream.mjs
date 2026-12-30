import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'

const require = createRequire(import.meta.url)
const { Miniflare } = createRequire(require.resolve('cf'))('miniflare')
const output = resolve('.cloudflare/output/v1/workers/default')
const { compatibilityDate, compatibilityFlags, exports, manifest } = JSON.parse(
  readFileSync(resolve(output, 'worker.config.json'), 'utf8')
)
assert.equal(exports.AccessState.storage, 'sqlite')
const bundle = resolve(output, 'bundle')
const modules = {}
for (const file of readdirSync(bundle, { recursive: true })) {
  const type =
    manifest.modules[file]?.type ?? (file.endsWith('.js') || file.endsWith('.mjs') ? 'esm' : null)
  if (type) modules[file] = { type, contents: readFileSync(resolve(bundle, file)) }
}

assert.equal(exports.Overnight.type, 'workflow')
assert.equal(exports.Overnight.defaultRetention.successRetention, '1 day')

modules['probe.mjs'] = {
  type: 'esm',
  contents: `export { AccessState, ListeningRoom, Overnight } from './${manifest.mainModule}'
    import { exports as local } from 'cloudflare:workers'
    export default { async fetch(request) {
      const workflow = local.Overnight
      const id = 'test-dream'
      const params = { userId: 'fake', day: '2000-01-01', time: '07:30' }
      if (new URL(request.url).pathname === '/status') {
        return Response.json(await (await workflow.get(id)).status())
      }
      const batch = await workflow.createBatch({ instances: [{ id, params }] })
      return Response.json({ created: batch.created.length, errors: batch.errors.length })
    } }`,
}
const runtime = new Miniflare({
  cf: false,
  workers: [
    {
      config: {
        name: 'check-overnight',
        compatibilityDate,
        compatibilityFlags,
        exports,
        env: { HYPERDRIVE: { type: 'json', value: { connectionString: '' } } },
        manifest: { mainModule: 'probe.mjs', modules },
      },
    },
  ],
})
try {
  async function get(path) {
    const response = await runtime.dispatchFetch('http://localhost/' + path)
    assert.equal(response.status, 200, await response.clone().text())
    return response.json()
  }
  assert.deepEqual(await get('start'), { created: 1, errors: 0 })
  assert.deepEqual(await get('repeat'), { created: 0, errors: 1 })
  let state
  for (let i = 0; i < 30; i++) {
    state = await get('status')
    if (!['queued', 'running'].includes(state.status)) break
    await new Promise(resolve => setTimeout(resolve, 100))
  }
  assert.equal(state.status, 'complete', JSON.stringify(state))
  console.log('one local workflow completed without a daily budget. duplicate start rejected.')
} finally {
  await runtime.dispose()
}
