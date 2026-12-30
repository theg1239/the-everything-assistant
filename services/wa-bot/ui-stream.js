function isRecord(value) {
  return typeof value === 'object' && value !== null
}

function extractMessageFromToolResults(toolResults = []) {
  for (const item of toolResults) {
    if (!isRecord(item)) continue
    const payload = item.output ?? item.result ?? item.data ?? item
    if (!isRecord(payload)) continue

    for (const key of ['message', 'formatted_content', 'summary', 'content', 'text']) {
      const value = payload[key]
      if (typeof value === 'string' && value.trim()) {
        return value.trim()
      }
    }
  }
  return ''
}

async function readUIStream(body, options = {}) {
  const warn = options.onWarning || (message => console.warn(message))
  let text = ''
  let reasoning = ''
  const toolResults = []
  let error = null
  let invalidEvents = 0
  let done = false

  const processEvent = rawEvent => {
    if (done) return
    const dataLines = []
    for (const line of rawEvent.split('\n')) {
      if (!line || line.startsWith(':')) continue
      if (line.startsWith('data:')) {
        const value = line.slice(5)
        dataLines.push(value.startsWith(' ') ? value.slice(1) : value)
      }
    }
    if (dataLines.length === 0) return

    const payload = dataLines.join('\n').trim()
    if (!payload) return
    if (payload === '[DONE]') {
      done = true
      return
    }

    let chunk
    try {
      chunk = JSON.parse(payload)
    } catch {
      invalidEvents += 1
      warn('ignoring broken SSE JSON event')
      return
    }

    if (!isRecord(chunk) || typeof chunk.type !== 'string') {
      invalidEvents += 1
      warn('ignoring SSE event without string type')
      return
    }

    switch (chunk.type) {
      case 'text-delta':
        if (typeof chunk.delta !== 'string') {
          invalidEvents += 1
          warn('ignoring malformed text-delta event')
          return
        }
        text += chunk.delta
        break
      case 'reasoning-delta':
        if (typeof chunk.delta !== 'string') {
          invalidEvents += 1
          warn('ignoring malformed reasoning-delta event')
          return
        }
        reasoning += chunk.delta
        break
      case 'tool-output-available':
      case 'tool-result':
        toolResults.push(chunk)
        break
      case 'error': {
        const message =
          (typeof chunk.errorText === 'string' && chunk.errorText) ||
          (typeof chunk.error === 'string' && chunk.error) ||
          'Stream error'
        error = error || message
        break
      }
      default:
        break
    }
  }

  if (!body) {
    return { text: '', reasoning: '', toolResults: [], error: null, invalidEvents: 0 }
  }

  const decoder = new TextDecoder()
  let buffer = ''
  let pendingCr = false

  const pushText = chunkText => {
    let normalized = chunkText
    if (pendingCr) {
      if (normalized.startsWith('\n')) normalized = normalized.slice(1)
      pendingCr = false
    }
    if (normalized.endsWith('\r')) {
      pendingCr = true
      normalized = `${normalized.slice(0, -1)}\n`
    }
    buffer += normalized.replace(/\r\n/g, '\n').replace(/\r/g, '\n')
    let boundary = buffer.indexOf('\n\n')
    while (boundary !== -1 && !done) {
      const rawEvent = buffer.slice(0, boundary)
      buffer = buffer.slice(boundary + 2)
      processEvent(rawEvent)
      boundary = buffer.indexOf('\n\n')
    }
  }

  if (typeof body.getReader === 'function') {
    const reader = body.getReader()
    try {
      while (!done) {
        const { value, done: streamDone } = await reader.read()
        if (streamDone) break
        if (value) pushText(decoder.decode(value, { stream: true }))
      }
    } finally {
      reader.releaseLock()
    }
  } else {
    for await (const chunk of body) {
      if (done) break
      pushText(typeof chunk === 'string' ? chunk : decoder.decode(chunk, { stream: true }))
    }
  }

  if (!done) {
    pushText(decoder.decode())
    if (buffer.trim()) {
      processEvent(buffer)
    }
  }

  const finalText = text.trim() || extractMessageFromToolResults(toolResults)
  return {
    text: finalText,
    reasoning: reasoning.trim(),
    toolResults,
    error,
    invalidEvents,
  }
}

async function readPlainTextStream(body) {
  if (!body) return ''
  const decoder = new TextDecoder()
  let result = ''

  if (typeof body.getReader === 'function') {
    const reader = body.getReader()
    try {
      while (true) {
        const { value, done } = await reader.read()
        if (done) break
        if (value) result += decoder.decode(value, { stream: true })
      }
    } finally {
      reader.releaseLock()
    }
  } else {
    for await (const chunk of body) {
      result += typeof chunk === 'string' ? chunk : decoder.decode(chunk, { stream: true })
    }
  }

  return (result + decoder.decode()).trim()
}

module.exports = {
  extractMessageFromToolResults,
  readPlainTextStream,
  readUIStream,
}
