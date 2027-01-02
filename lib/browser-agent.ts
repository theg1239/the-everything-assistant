import { agentToolList, agentToolReply, type AgentToolEntry } from '@/types/api/agent-tools'
import { readApiMessage, readJson } from '@/lib/http'

const path = '/api/agent-tools'

const call =
  (name: string): WebMcpExecute =>
  async (input, options) => {
    const response = await fetch(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, input }),
      signal: options?.signal,
    })
    if (!response.ok)
      throw new Error((await readApiMessage(response)).error ?? 'This did not work just now.')
    return (await readJson(response, agentToolReply)).text
  }

function register(
  { name, title, description, inputSchema, untrusted }: AgentToolEntry,
  signal: AbortSignal
) {
  const execute = call(name)
  return window.toolManager
    ? window.toolManager.registerTool({
        name,
        naturalLanguageProperties: {
          title,
          description,
          inputSchema,
          outputSchema: { type: 'string' },
          annotations: {
            effectHint: 'none',
            outputTrustHint: untrusted ? 'untrusted' : 'trusted',
            audienceHint: 'user',
          },
        },
        execute,
        signal,
      })
    : document.modelContext?.registerTool(
        {
          name,
          title,
          description,
          inputSchema,
          annotations: { readOnlyHint: true, untrustedContentHint: untrusted },
          execute: (input, options) =>
            execute(input, options).catch((reason: unknown) => {
              if (!(reason instanceof Error) || options?.signal?.aborted) throw reason
              return reason.message
            }),
        },
        { signal }
      )
}

export async function offerTools(signal: AbortSignal) {
  const response = await fetch(path, { cache: 'no-store', signal })
  if (!response.ok) return
  const entries = await readJson(response, agentToolList)
  if (!signal.aborted) await Promise.all(entries.map(entry => register(entry, signal)))
}
