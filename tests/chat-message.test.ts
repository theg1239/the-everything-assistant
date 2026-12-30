import assert from 'node:assert/strict'
import test from 'node:test'
import {
  fromStored,
  messageFiles,
  messageText,
  messageTools,
  toStored,
  type AppUIMessage,
  type StoredMessage,
} from '../lib/chat-message'

const saved: StoredMessage = {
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

test('a stored message keeps its text, tool invocations (including errors), files and metadata on the way to the chat and back', () => {
  const ui = fromStored(saved)
  assert.deepEqual(
    ui.parts.map(part => part.type),
    ['tool-findPastPapers', 'tool-queryVTOP', 'tool-x', 'step-start', 'text', 'file', 'file']
  )
  assert.equal((ui.parts[1] as { state?: string }).state, 'input-available')
  assert.equal((ui.parts[2] as { state?: string }).state, 'output-error')
  assert.deepEqual(ui.parts[5], {
    type: 'file',
    url: 'https://x/a.png',
    mediaType: 'image/png',
    filename: 'a.png',
  })
  assert.deepEqual(ui.parts[6], {
    type: 'file',
    url: 'https://x/blob',
    mediaType: 'application/octet-stream',
  })

  const roundTripped = toStored(ui)
  assert.equal(roundTripped.id, saved.id)
  assert.equal(roundTripped.role, saved.role)
  assert.equal(roundTripped.content, saved.content)
  assert.deepEqual(roundTripped.metadata, saved.metadata)
  assert.deepEqual(roundTripped.toolInvocations, [
    { ...saved.toolInvocations?.[0], error: undefined },
    { ...saved.toolInvocations?.[1], result: undefined, error: undefined },
    { ...saved.toolInvocations?.[2], args: undefined, result: undefined },
  ])
  assert.deepEqual(roundTripped.attachments, [
    { url: 'https://x/a.png', name: 'a.png', contentType: 'image/png' },
    { url: 'https://x/blob', name: undefined, contentType: 'application/octet-stream' },
  ])
})

test('a stored tool call without an id or a state still gets both, the same each time', () => {
  const row: StoredMessage = {
    id: 'm',
    role: 'assistant',
    content: '   \n',
    toolInvocations: [
      { toolCallId: '', toolName: 'a' },
      { toolCallId: '', toolName: 'b' },
    ],
  }
  const message = fromStored(row)
  assert.deepEqual(
    messageTools(message).map(({ toolCallId, toolName, state }) => [toolCallId, toolName, state]),
    [
      ['m-0', 'a', 'result'],
      ['m-1', 'b', 'result'],
    ]
  )
  assert.equal(messageText(message), '')
  assert.deepEqual(fromStored(row), message)
})

test('a reply that never finished is shown as failed once its time is up', () => {
  const at = (age: number) =>
    fromStored({
      id: 'r',
      role: 'assistant',
      content: '',
      createdAt: new Date(Date.now() - age),
      toolInvocations: [
        {
          toolCallId: 'r',
          toolName: 'chatTurn',
          result: { status: 'generating', retryable: true },
        },
      ],
    })
  assert.equal(at(1000).metadata?.status, 'generating')
  assert.equal(at(24 * 3_600_000).metadata?.status, 'failed')
  assert.deepEqual(at(1000).parts, [])
})

test('text parts are joined and every kind of tool part has one state', () => {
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

  assert.equal(messageText(ui), 'hello world')
  assert.deepEqual(messageTools(ui), [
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

test('a tool call that appears twice counts once, and a file without a type is left out', () => {
  const call = { type: 'tool-x', toolCallId: '1', state: 'output-available', input: {}, output: 1 }
  const message = {
    parts: [
      call,
      { ...call, output: 2 },
      { type: 'file', url: 'https://x/i.png', mediaType: 'image/png', filename: 'pic.png' },
      { type: 'file', url: 'https://x/nothing' },
    ],
  } as unknown as AppUIMessage
  assert.deepEqual(
    messageTools(message).map(tool => tool.result),
    [1]
  )
  assert.deepEqual(messageFiles(message), [
    { url: 'https://x/i.png', contentType: 'image/png', name: 'pic.png' },
  ])
})
