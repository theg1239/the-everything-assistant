import type { InferUIMessageChunk, UIMessageStreamWriter } from 'ai'
import type { AppUIMessage } from '@/lib/ai-message-conversion'
import { webSources } from '@/lib/chat-sources'

type Chunk = InferUIMessageChunk<AppUIMessage>

export async function streamReply(
  start: () => AsyncIterable<Chunk>,
  writer: UIMessageStreamWriter<AppUIMessage>,
  signal: AbortSignal
) {
  let text = ''
  let complete = false
  const invocations: unknown[] = []
  const sources = new Set<string>()
  const calls = new Map<string, { toolName: string; args: unknown }>()
  for (let attempt = 0; attempt < 2; attempt++) {
    if (signal.aborted) break
    // A retry must never repeat an action or append to an already visible answer.
    const pending: Chunk[] = []
    let sent = false
    let failed = false
    let finalText = ''
    try {
      for await (const part of start()) {
        if (part.type === 'error' || part.type === 'abort') {
          failed = true
          continue
        }
        if (part.type === 'finish') {
          complete = !failed && part.finishReason === 'stop' && Boolean(finalText.trim())
          continue
        }
        if (part.type === 'start-step') finalText = ''
        if (part.type === 'text-delta') {
          text += part.delta
          finalText += part.delta
        }
        if (part.type === 'tool-input-available') {
          calls.set(part.toolCallId, { toolName: part.toolName, args: part.input })
        }
        if (
          !sent &&
          !part.type.startsWith('tool-') &&
          part.type !== 'text-delta' &&
          part.type !== 'reasoning-delta'
        ) {
          pending.push(part)
          continue
        }
        if (!sent) pending.forEach(chunk => writer.write(chunk))
        sent = true
        writer.write(part)
        if (part.type === 'tool-output-available' && !part.preliminary) {
          const call = calls.get(part.toolCallId)
          if (!call) continue
          invocations.push({
            ...call,
            toolCallId: part.toolCallId,
            result: part.output,
            state: 'result',
          })
          for (const source of webSources(call.toolName, part.output, sources)) writer.write(source)
        }
      }
    } catch {
      complete = false
    }
    if (sent || complete || signal.aborted) break
  }

  return { text, complete, invocations }
}
