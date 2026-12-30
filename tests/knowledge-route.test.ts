import assert from 'node:assert/strict'
import test from 'node:test'
import { handleGetKnowledge } from '../app/api/knowledge/handler'

test('GET /api/knowledge returns 401 for signed-out requests without touching the DB', async () => {
  let poolCalled = false
  const getRagPool = async () => {
    poolCalled = true
    throw new Error('should not be called')
  }

  for (const session of [null, {}, { user: null }, { user: {} }, { user: { id: '' } }]) {
    const response = await handleGetKnowledge({ getSession: async () => session, getRagPool })
    assert.equal(response.status, 401)
  }
  assert.equal(poolCalled, false)
})

test('GET /api/knowledge returns chunks for signed-in users, hides DB error details on 500, and releases the client', async () => {
  const sampleRows = [{ id: '1', chunk: 'VIT calendar', metadata: { source: 'test' } }]
  let released = 0
  const signedIn = async () => ({ user: { id: 'user-123' } })

  const ok = await handleGetKnowledge({
    getSession: signedIn,
    getRagPool: async () => ({
      connect: async () => ({ query: async () => ({ rows: sampleRows }), release: () => { released++ } }),
    }),
  })
  assert.equal(ok.status, 200)
  assert.deepEqual(await ok.json(), sampleRows)

  const err = await handleGetKnowledge({
    getSession: signedIn,
    getRagPool: async () => ({
      connect: async () => ({
        query: async () => {
          throw new Error('FATAL: password authentication failed for internal-role')
        },
        release: () => { released++ },
      }),
    }),
  })
  assert.equal(err.status, 500)
  const body = await err.json()
  assert.ok(!JSON.stringify(body).includes('internal-role'))
  assert.equal('details' in body, false)
  assert.equal(released, 2)
})
