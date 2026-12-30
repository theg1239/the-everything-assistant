import assert from 'node:assert/strict'
import test from 'node:test'
import { sanitizeToolInvocations } from '../lib/sanitize-tools'

test('strips VTOP credentials (including legacy fields) without mutating input or other tools', () => {
  const vtop = {
    toolCallId: 'c1',
    toolName: 'queryVTOP',
    args: {
      command: 'attendance',
      username: '21BCE0001',
      password: 'hunter2',
      encryptedPassword: 'cipher:::key',
      sessionKey: 'key',
    },
    result: {
      success: true,
      args: { command: 'attendance', username: '21BCE0001', password: 'hunter2' },
      rawArgs: '{"username":"21BCE0001","password":"hunter2"}',
      data: [1, 2],
    },
  }
  const other = { toolName: 'login', args: { username: 'keep', password: 'keep' } }

  const [sanitizedVtop, sanitizedOther] = sanitizeToolInvocations([vtop, other])
  assert.deepEqual(sanitizedVtop, {
    toolCallId: 'c1',
    toolName: 'queryVTOP',
    args: { command: 'attendance' },
    result: { success: true, args: { command: 'attendance' }, data: [1, 2] },
  })
  assert.ok(!JSON.stringify(sanitizedVtop).includes('hunter2'))
  assert.deepEqual(sanitizedOther, other)
  assert.equal(vtop.args.password, 'hunter2')
  assert.ok(vtop.result.rawArgs.length > 0)
})

test('strips credentials from OpenAI-style function.arguments and tolerates unparseable JSON', () => {
  const warn = console.warn
  console.warn = () => {}
  try {
    const [fromString, fromObject, badJson] = sanitizeToolInvocations([
      {
        function: {
          name: 'queryVTOP',
          arguments: JSON.stringify({ command: 'marks', username: 'u', password: 'p' }),
        },
      },
      {
        function: {
          name: 'queryVTOP',
          arguments: { command: 'marks', username: 'u', password: 'p' },
        },
      },
      { function: { name: 'queryVTOP', arguments: '{not json' } },
    ])
    assert.deepEqual(fromString, {
      function: { name: 'queryVTOP', arguments: JSON.stringify({ command: 'marks' }) },
    })
    assert.deepEqual(fromObject, {
      function: { name: 'queryVTOP', arguments: { command: 'marks' } },
    })
    assert.deepEqual(badJson, { function: { name: 'queryVTOP', arguments: '{not json' } })
  } finally {
    console.warn = warn
  }
})

test('clones to plain JSON: drops functions, cycles and uncloneable values, converts bigint', () => {
  const cyclic: Record<string, unknown> = { name: 'loop' }
  cyclic.self = cyclic
  const [sanitized] = sanitizeToolInvocations([
    {
      toolName: 'x',
      fn: () => 1,
      big: BigInt(42),
      response: new Response('body'),
      when: new Date('2026-01-01T00:00:00Z'),
      cyclic,
      list: [1, undefined, 'a'],
    },
  ])
  assert.deepEqual(sanitized, {
    toolName: 'x',
    big: 42,
    when: '2026-01-01T00:00:00.000Z',
    cyclic: { name: 'loop' },
    list: [1, null, 'a'],
  })
})
