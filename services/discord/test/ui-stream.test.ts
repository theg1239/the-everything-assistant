import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { readPlainTextStream, readUIStream } from '../src/ui-stream'

function streamFromChunks(chunks: string[]): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder()
  return new ReadableStream({
    start(controller) {
      for (const chunk of chunks) {
        controller.enqueue(encoder.encode(chunk))
      }
      controller.close()
    },
  })
}

describe('readUIStream', () => {
  it('parses recorded UI message stream lines including a split chunk', async () => {
    const warnings: string[] = []
    const stream = streamFromChunks([
      'data: {"type":"start","messageId":"m1"}\n\n',
      'data: {"type":"reasoning-start","id":"r1"}\n\n',
      'data: {"type":"reasoning-delta","id":"r1","delta":"Checking "}\n\n',
      'data: {"type":"reasoning-delta","id":"r1","delta":"schedule."}\n\n',
      'data: {"type":"text-start","id":"t1"}\n\n',
      'data: {"type":"text-delta","id":"t1","del',
      'ta":"Classes start at "}\r',
      '\n\r\ndata: {"type":"text-delta","id":"t1","delta":"8 AM."}\n\n',
      'data: {"type":"finish","finishReason":"stop"}\n\n',
      'data: [DONE]\n\n',
    ])

    const result = await readUIStream(stream, { onWarning: msg => warnings.push(msg) })
    assert.equal(result.text, 'Classes start at 8 AM.')
    assert.equal(result.reasoning, 'Checking schedule.')
    assert.equal(result.error, undefined)
    assert.equal(result.invalidEvents, 0)
    assert.deepEqual(warnings, [])
  })

  it('captures error events from the stream', async () => {
    const stream = streamFromChunks([
      'data: {"type":"start","messageId":"m2"}\n\n',
      'data: {"type":"error","errorText":"Model request timed out"}\n\n',
      'data: [DONE]\n\n',
    ])

    const result = await readUIStream(stream)
    assert.equal(result.text, '')
    assert.equal(result.error, 'Model request timed out')
    assert.equal(result.invalidEvents, 0)
  })

  it('warns on a broken line and keeps reading valid events without regex fallback', async () => {
    const warnings: string[] = []
    const stream = streamFromChunks([
      'data: {"type":"text-delta","id":"t1","delta":"Hello "}\n\n',
      'data: {"type":"text-delta","delta":"broken\n\n',
      '0:"legacy numbered line should be ignored"\n\n',
      'data: {"type":"text-delta","id":"t1","delta":"world"}\n\n',
      'data: [DONE]\n\n',
    ])

    const result = await readUIStream(stream, { onWarning: msg => warnings.push(msg) })
    assert.equal(result.text, 'Hello world')
    assert.equal(result.invalidEvents, 1)
    assert.equal(warnings.length, 1)
  })

  it('reads plain text responses without SSE framing', async () => {
    const text = await readPlainTextStream(streamFromChunks(['Plain ', 'answer.\n']))
    assert.equal(text, 'Plain answer.')
  })
})
