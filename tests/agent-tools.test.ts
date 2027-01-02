import assert from 'node:assert/strict'
import test from 'node:test'
import { ToolInputError } from '../app/api/chat/lib/tool-helpers'
import { listAgentTools, runAgentTool } from '../lib/agent-tools'
import { offerTools } from '../lib/browser-agent'
import { fromOurPage } from '../lib/http'

test('browser agents get short descriptions, and nothing that sends, saves or deletes', async () => {
  const tools = await listAgentTools('nobody')
  assert.deepEqual(tools.map(({ name }) => name).sort(), [
    'check_vtop',
    'find_course_sections',
    'find_faculty',
    'find_past_papers',
    'find_syllabus',
    'read_mess_menu',
    'read_my_records',
    'search_campus_guide',
    'search_student_opinions',
  ])
  for (const { name, title, description, inputSchema } of tools) {
    assert.ok(name.length <= 30 && title && description.length <= 500, name)
    assert.equal(inputSchema.type, 'object', name)
  }
  for (const name of ['requestVTOP', 'continueVTOP', 'saveMemory', '__proto__', 'constructor'])
    await assert.rejects(runAgentTool('nobody', name, {}), ToolInputError)
  await assert.rejects(runAgentTool('nobody', 'find_syllabus', { query: '' }), ToolInputError)
})

test('calls are taken only from our own page', () => {
  const from = (headers: Record<string, string>) =>
    fromOurPage(new Request('https://site.test/api', { method: 'POST', headers }))
  assert.equal(from({ origin: 'https://site.test', 'sec-fetch-site': 'same-origin' }), true)
  assert.equal(from({ origin: 'https://site.test' }), true)
  assert.equal(from({ origin: 'https://other.test', 'sec-fetch-site': 'cross-site' }), false)
  assert.equal(from({ origin: 'https://site.test', 'sec-fetch-site': 'same-site' }), false)
  assert.equal(from({}), false)
})

test('both shapes of the browser interface get every tool, and a refusal says why', async t => {
  const entry = {
    name: 'read_my_records',
    title: 'my records',
    description: 'what was read last',
    untrusted: true,
    inputSchema: { type: 'object' },
  }
  let refused = false
  const bodies: unknown[] = []
  t.mock.method(globalThis, 'fetch', async (_: unknown, init?: RequestInit) => {
    if (init?.method !== 'POST') return Response.json([entry])
    bodies.push(JSON.parse(String(init.body)))
    return refused
      ? Response.json({ error: 'Too many calls.' }, { status: 429 })
      : Response.json({ text: 'free today' })
  })
  type Shape = { name: string; execute: (input: object) => Promise<string> }
  const offered: { shape: string; tool: Shape & Record<string, unknown>; signal?: AbortSignal }[] =
    []
  const page = globalThis as unknown as { window?: object; document?: object }
  t.after(() => {
    delete page.window
    delete page.document
  })
  page.document = {
    modelContext: {
      registerTool: async (tool: Shape & Record<string, unknown>, options: object) =>
        void offered.push({ shape: 'older', tool, ...options }),
    },
  }
  page.window = {}
  const leaving = new AbortController()
  await offerTools(leaving.signal)
  page.window = {
    toolManager: {
      registerTool: async (tool: Shape & Record<string, unknown>) =>
        void offered.push({ shape: 'newer', tool, signal: tool.signal as AbortSignal }),
    },
  }
  await offerTools(leaving.signal)

  assert.deepEqual(
    offered.map(({ shape }) => shape),
    ['older', 'newer']
  )
  const [older, newer] = offered
  assert.deepEqual(older!.tool.annotations, { readOnlyHint: true, untrustedContentHint: true })
  assert.partialDeepStrictEqual(newer!.tool.naturalLanguageProperties, {
    description: entry.description,
    annotations: { effectHint: 'none', outputTrustHint: 'untrusted' },
  })
  for (const { tool, signal } of offered) {
    assert.equal(signal, leaving.signal)
    assert.equal(await tool.execute({}), 'free today')
  }
  assert.deepEqual(bodies[0], { name: entry.name, input: {} })
  refused = true
  await assert.rejects(newer!.tool.execute({}), /Too many calls/)
  assert.equal(await older!.tool.execute({}), 'Too many calls.', 'the older one hides errors')
})
