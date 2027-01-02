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

async function probe(request, _env, ctx) {
  const store = ctx.exports.AccessState
  const race = fn => Promise.all(Array.from({ length: 32 }, fn))
  const config = { requestsPerMinute: 5, requestsPerHour: 100, requestsPerDay: 1000, enabled: true }
  if (new URL(request.url).pathname === '/after-eviction') {
    return Response.json({
      chat: await store.getByName('chat').usage(config),
      network: await store.getByName('ip').getCounter(),
    })
  }
  const chats = await race(() => store.getByName('chat').consumeChat(config))
  const windows = await race(() =>
    store.getByName('ip').consumeWindow({ max: 7, windowSeconds: 60 })
  )
  const steps = await race(() => store.getByName('totp').claimStep(123))
  const email = store.getByName('email')
  const issued = await race(() => email.reserveEmail('attempt'))
  await email.finishEmail('attempt', 'aa11')
  const taken = await race(() => email.takeEmail('aa11'))
  const challenge = store.getByName('challenge')
  await challenge.putChallenge({ userId: 'user', challenge: 'nonce' })
  const challenges = await race(() => challenge.takeChallenge('user'))
  const times = []
  for (let i = 0; i < 5; i++) {
    const subject = store.getByName('timing-' + i)
    const limits = { ...config, requestsPerMinute: 100 }
    await subject.consumeChat(limits)
    const start = performance.now()
    for (let n = 0; n < 50; n++) {
      const rate = await subject.consumeChat(limits)
      if (!rate.allowed || rate.limits.day.remaining !== 998 - n) throw Error('Incorrect balance')
    }
    times.push((performance.now() - start) / 50)
  }
  return Response.json({
    allowed: chats.filter(c => c.allowed).length,
    windows: windows.filter(Boolean).length,
    steps: steps.filter(Boolean).length,
    issued: issued.filter(x => x === 'reserved').length,
    taken: taken.filter(Boolean).length,
    challenges: challenges.filter(x => x === 'nonce').length,
    times,
  })
}

modules['probe.mjs'] = {
  type: 'esm',
  contents: `export { AccessState, ListeningRoom, Overnight } from './${manifest.mainModule}'; export default {fetch: ${probe}}`,
}
const runtime = new Miniflare({
  cf: false,
  workers: [
    {
      config: {
        name: 'check-access-state',
        compatibilityDate,
        compatibilityFlags,
        exports,
        manifest: { mainModule: 'probe.mjs', modules },
      },
    },
  ],
})
try {
  const response = await runtime.dispatchFetch('http://localhost/')
  assert.equal(response.status, 200, await response.clone().text())
  const { times, ...results } = await response.json()
  assert.deepEqual(results, {
    allowed: 5,
    windows: 7,
    steps: 1,
    issued: 1,
    taken: 1,
    challenges: 1,
  })
  await runtime.unsafeEvictDurableObject('check-access-state', 'AccessState', { name: 'ip' })
  const after = await runtime.dispatchFetch('http://localhost/after-eviction')
  const { chat, network } = await after.json()
  assert.equal(network.count, 7)
  assert.equal(chat.day.remaining, 968)
  console.log('Kept the count across eviction, and all 32 daily charges')
  console.log('32 parallel requests per operation', results)
  console.log('Warm consumeChat ms/call, 50 sequential writes per sample', times)
} finally {
  await runtime.dispose()
}
