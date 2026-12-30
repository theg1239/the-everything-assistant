import assert from 'node:assert/strict'
import test from 'node:test'
import { handleGetKnowledge } from '../app/api/knowledge/handler'

test('GET /api/knowledge returns 401 for a signed-out request without touching the DB', async () => {
  let poolCalled = false
  const getRagPool = async () => {
    poolCalled = true
    throw new Error('should not be called')
  }

  for (const session of [null, {}, { user: null }, { user: {} }, { user: { id: '' } }]) {
    const response = await handleGetKnowledge({
      getSession: async () => session,
      getRagPool,
    })
    assert.equal(response.status, 401)
    assert.deepEqual(await response.json(), { error: 'Unauthorized' })
  }

  assert.equal(poolCalled, false)
})

test('GET /api/knowledge returns chunks and releases the DB client for a signed-in user', async () => {
  const sampleRows = [{ id: '1', chunk: 'VIT calendar', metadata: { source: 'test' } }]
  let released = false

  const response = await handleGetKnowledge({
    getSession: async () => ({ user: { id: 'user-123' } }),
    getRagPool: async () => ({
      connect: async () => ({
        query: async () => ({ rows: sampleRows }),
        release: () => {
          released = true
        },
      }),
    }),
  })

  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), sampleRows)
  assert.equal(released, true)
})

test('GET /api/knowledge omits internal error details on failure', async () => {
  let released = false

  const response = await handleGetKnowledge({
    getSession: async () => ({ user: { id: 'user-123' } }),
    getRagPool: async () => ({
      connect: async () => ({
        query: async () => {
          throw new Error('FATAL: password authentication failed for internal-role')
        },
        release: () => {
          released = true
        },
      }),
    }),
  })

  assert.equal(response.status, 500)
  const body = await response.json()
  assert.deepEqual(body, { error: 'Failed to fetch knowledge base content.' })
  assert.equal('details' in body, false)
  assert.equal(released, true)
})
