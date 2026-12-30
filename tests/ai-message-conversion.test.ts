import assert from 'node:assert/strict'
import test from 'node:test'
import {
  cachedUiMessagesToLegacyMessages,
  legacyMessageToUiMessage,
  uiMessageToLegacyMessage,
  type AppUIMessage,
  type LegacyMessage,
} from '../lib/ai-message-conversion'

const legacyAssistant: LegacyMessage = {
  id: 'msg-1',
  role: 'assistant',
  content: 'here are your papers',
  metadata: { model: 'gpt', usage: { totalTokens: 12 } },
  toolInvocations: [
    {
      toolCallId: 'call-1',
      toolName: 'findPastPapers',
      args: { course: 'CSE1001' },
      result: { papers: [{ url: 'https://x/p.pdf' }] },
      state: 'result',
    },
    {
      toolCallId: 'call-2',
      toolName: 'queryVTOP',
      args: { command: 'attendance' },
      state: 'call',
    },
    {
      toolCallId: 'call-3',
      toolName: 'x',
      state: 'error',
      error: 'boom',
    },
  ],
  attachments: [
    { url: 'https://x/a.png', name: 'a.png', contentType: 'image/png' },
    { url: 'https://x/blob', contentType: 'application/octet-stream' },
  ],
}

test('legacy <-> UI round-trips text, tool invocations (including errors), attachments and metadata', () => {
  const ui = legacyMessageToUiMessage(legacyAssistant)
  assert.deepEqual(
    ui.parts.map(part => part.type),
    ['text', 'tool-findPastPapers', 'tool-queryVTOP', 'tool-x', 'file', 'file']
  )
  assert.equal((ui.parts[2] as { state?: string }).state, 'input-available')
  assert.equal((ui.parts[3] as { state?: string }).state, 'output-error')
  assert.deepEqual(ui.parts[4], {
    type: 'file',
    url: 'https://x/a.png',
    mediaType: 'image/png',
    filename: 'a.png',
  })
  assert.deepEqual(ui.parts[5], {
    type: 'file',
    url: 'https://x/blob',
    mediaType: 'application/octet-stream',
  })

  const roundTripped = uiMessageToLegacyMessage(ui)
  assert.equal(roundTripped.id, legacyAssistant.id)
  assert.equal(roundTripped.role, legacyAssistant.role)
  assert.equal(roundTripped.content, legacyAssistant.content)
  assert.deepEqual(roundTripped.metadata, legacyAssistant.metadata)
  assert.deepEqual(roundTripped.toolInvocations, [
    { ...legacyAssistant.toolInvocations?.[0], error: undefined },
    { ...legacyAssistant.toolInvocations?.[1], result: undefined, error: undefined },
    { ...legacyAssistant.toolInvocations?.[2], args: undefined, result: undefined },
  ])
  assert.deepEqual(roundTripped.attachments, [
    { url: 'https://x/a.png', name: 'a.png', contentType: 'image/png' },
    { url: 'https://x/blob', name: undefined, contentType: 'application/octet-stream' },
  ])

  // Whitespace-only content is skipped; missing ids and states get defaults.
  const sparse = legacyMessageToUiMessage({
    id: '',
    role: 'user',
    content: '   \n',
    toolInvocations: [{ toolCallId: '', toolName: 't' }],
  })
  assert.ok(sparse.id.length > 0)
  assert.equal(sparse.parts.length, 1)
  const [toolPart] = sparse.parts as Array<{ toolCallId: string; state: string }>
  assert.ok(toolPart && toolPart.toolCallId.length > 0)
  assert.equal(toolPart?.state, 'output-available')
})

test('UI -> legacy concatenates text parts and maps static and dynamic tool states', () => {
  const ui: AppUIMessage = {
    id: 'u1',
    role: 'assistant',
    metadata: { createdAt: 1 },
    parts: [
      { type: 'text', text: 'hello ' },
      { type: 'reasoning', text: 'ignored' },
      { type: 'text', text: 'world' },
      {
        type: 'tool-knowledgeBase',
        toolCallId: 'k',
        state: 'output-error',
        input: { query: 'q' },
        errorText: 'failed',
      },
      {
        type: 'tool-getMessMenu',
        toolCallId: 'm',
        state: 'input-streaming',
        input: undefined,
      },
      {
        type: 'dynamic-tool',
        toolName: 'mcpTool',
        toolCallId: 'd',
        state: 'output-available',
        input: 'not-an-object',
        output: { ok: true },
      },
      {
        type: 'dynamic-tool',
        toolName: 'mcpTool',
        toolCallId: 'd2',
        state: 'output-denied',
        input: {},
        approval: { id: 'a', approved: false },
      },
    ],
  } as AppUIMessage

  const legacy = uiMessageToLegacyMessage(ui)
  assert.equal(legacy.content, 'hello world')
  assert.deepEqual(legacy.toolInvocations, [
    {
      toolCallId: 'k',
      toolName: 'knowledgeBase',
      args: { query: 'q' },
      result: undefined,
      state: 'error',
      error: 'failed',
    },
    {
      toolCallId: 'm',
      toolName: 'getMessMenu',
      args: undefined,
      result: undefined,
      state: 'partial-call',
      error: undefined,
    },
    {
      toolCallId: 'd',
      toolName: 'mcpTool',
      args: undefined,
      result: { ok: true },
      state: 'result',
      error: undefined,
    },
    {
      toolCallId: 'd2',
      toolName: 'mcpTool',
      args: {},
      result: undefined,
      state: 'error',
      error: undefined,
    },
  ])
})

test('UI -> legacy reads older persisted file part shapes and drops unusable ones', () => {
  const legacy = uiMessageToLegacyMessage({
    id: 'f',
    role: 'user',
    parts: [
      {
        type: 'file',
        file: {
          url: 'https://x/n.pdf',
          mediaType: 'application/pdf',
          providerMetadata: { attachmentName: 'notes.pdf' },
        },
      },
      { type: 'file', url: 'https://x/i.png', mediaType: 'image/png', name: 'pic.png' },
      { type: 'file', url: 'https://x/nothing' },
    ],
  } as unknown as AppUIMessage)
  assert.deepEqual(legacy.attachments, [
    { url: 'https://x/n.pdf', contentType: 'application/pdf', name: 'notes.pdf' },
    { url: 'https://x/i.png', contentType: 'image/png', name: 'pic.png' },
  ])
})

test('cachedUiMessagesToLegacyMessages only re-converts changed messages', () => {
  const stable: AppUIMessage = { id: 's', role: 'user', parts: [{ type: 'text', text: 'q' }] }
  const streaming: AppUIMessage = {
    id: 't',
    role: 'assistant',
    parts: [{ type: 'text', text: '1' }],
  }
  const [stableA, streamingA] = cachedUiMessagesToLegacyMessages([stable, streaming])
  const nextStreaming: AppUIMessage = { ...streaming, parts: [{ type: 'text', text: '12' }] }
  const [stableB, streamingB] = cachedUiMessagesToLegacyMessages([stable, nextStreaming])
  assert.equal(stableB, stableA)
  assert.notEqual(streamingB, streamingA)
  assert.equal(streamingB?.content, '12')
})
