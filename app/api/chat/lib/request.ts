import * as z from 'zod'
import { isQueryVtopInvocation, sanitizeToolInvocations } from '@/lib/sanitize-tools'

import type { AppUIMessage } from '@/lib/ai-message-conversion'
import { parseMCPConfigList, type MCPClientConfig } from '@/lib/mcp-config'

const trackSchema = z.object({ id: z.string(), title: z.string(), artist: z.string() })

const musicPlayerStateSchema = z.object({
  together: z.boolean().default(false),
  isPlaying: z.boolean(),
  currentTrack: trackSchema.nullable(),
  progress: z.string(),
  duration: z.string(),
  progressPercent: z.number(),
  trackPosition: z.string().nullable(),
  loopMode: z.enum(['none', 'all', 'current']),
  shuffle: z.boolean(),
  trackCount: z.number(),
  tracks: z.array(trackSchema),
  upNext: z.array(trackSchema).default([]),
})

export type MusicPlayerState = z.infer<typeof musicPlayerStateSchema>

export type ChatRequestPayload = {
  id?: string
  replaceFrom?: string
  messages?: AppUIMessage[]
  musicPlayerState?: MusicPlayerState
  mcpConfigs?: MCPClientConfig[]
  thinkHarder?: boolean
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

/**
 * Structural check for a UI message: id, role and a parts array. `system` is
 * accepted structurally and stripped by `parseChatRequestPayload`. Part shapes
 * are deliberately not validated here (`safeValidateUIMessages` would reject
 * the legacy file-part shapes still present in stored chat history); every
 * consumer reads parts defensively.
 */
const isUIMessageLike = (value: unknown): value is AppUIMessage =>
  isRecord(value) &&
  typeof value.id === 'string' &&
  (value.role === 'user' || value.role === 'assistant' || value.role === 'system') &&
  Array.isArray(value.parts) &&
  value.parts.every(isRecord)

export const parseChatRequestPayload = (value: unknown): ChatRequestPayload | null => {
  if (!isRecord(value)) {
    return null
  }

  const payload: ChatRequestPayload = {}

  if (typeof value.id === 'string') {
    payload.id = value.id
  }

  if (value.replaceFrom !== undefined) {
    if (typeof value.replaceFrom !== 'string' || !value.replaceFrom.trim() || !payload.id)
      return null
    payload.replaceFrom = value.replaceFrom
  }

  if (Array.isArray(value.messages)) {
    if (!value.messages.every(isUIMessageLike)) return null
    // The server builds every instruction itself. Client-supplied `system` messages
    // would otherwise be promoted to model instructions (prompt injection), so they
    // are dropped here rather than rejected: stored histories may still contain them.
    const messages = value.messages
      .filter(message => message.role !== 'system')
      .map(message => ({
        ...message,
        parts: message.parts.map(part =>
          isQueryVtopInvocation(part) ? sanitizeToolInvocations([part])[0] : part
        ),
      }))
    if (!messages.every(isUIMessageLike)) return null
    payload.messages = messages
  }

  const musicPlayerState = musicPlayerStateSchema.safeParse(value.musicPlayerState)
  if (musicPlayerState.success) {
    payload.musicPlayerState = musicPlayerState.data
  }

  if (Array.isArray(value.mcpConfigs)) {
    payload.mcpConfigs = parseMCPConfigList(value.mcpConfigs)
  }

  if (typeof value.thinkHarder === 'boolean') {
    payload.thinkHarder = value.thinkHarder
  }

  return payload
}
