import { toast } from 'sonner'
import { sanitizeVtopFields } from '@/lib/sanitize-tools'
import { classifyVtopFailure } from '@/lib/vtop-errors'
import { isRecord } from '@/lib/json'
import {
  legacyMessagesToUiMessages,
  type AppUIMessage,
  type LegacyMessage,
  type LegacyToolInvocation,
} from '@/lib/ai-message-conversion'

/**
 * Message shape held in `useChat` state. Some flows (VTOP credential retry) inject legacy
 * `content` / `toolInvocations` fields alongside the AI SDK `parts`.
 */
export type MutableAppMessage = AppUIMessage & {
  content?: string
  toolInvocations?: LegacyToolInvocation[]
}

/** The tool call that triggered a VTOP credentials prompt. */
export interface VtopOriginalToolCall {
  toolCallId?: string
  args?: Record<string, unknown>
  result?: unknown
}

const readString = (value: unknown): string | undefined =>
  typeof value === 'string' ? value : undefined

/** Legacy (AI SDK v4) `tool-invocation` part, which may still exist on stored messages. */
interface LegacyToolInvocationPart {
  type: 'tool-invocation'
  toolInvocation: { toolCallId?: string; [key: string]: unknown }
}

const isLegacyToolInvocationPart = (part: unknown): part is LegacyToolInvocationPart =>
  isRecord(part) && part.type === 'tool-invocation' && isRecord(part.toolInvocation)

/** Converts a legacy message to the mutable UI shape kept in `useChat` state (legacy fields included). */
const legacyToMutableMessage = (message: LegacyMessage): MutableAppMessage => ({
  ...message,
  parts: message.parts ?? [],
})

function parseVTOPResponse(raw: string) {
  for (const line of raw.split('\n')) {
    if (!line.startsWith('data: ') || line === 'data: [DONE]') continue
    const part: unknown = JSON.parse(line.slice(6))
    if (isRecord(part) && part.type === 'tool-output-available') return { result: part.output }
  }
  throw new Error('No tool result')
}

interface VtopCredentialsContext {
  chatId: string | undefined
  resolvedChatId: string
  messages: LegacyMessage[]
  uiMessages: MutableAppMessage[]
  showFullChat: boolean
  setVtopLoading: (loading: boolean) => void
  setUiMessages: (
    messages: MutableAppMessage[] | ((prev: MutableAppMessage[]) => MutableAppMessage[])
  ) => void
  setLastAssistantMessage: (text: string) => void
  setShowFullChat: (show: boolean) => void
  clearToolResult: (toolCallId: string) => void
  updateToolResult: (toolCallId: string, command: string, result: unknown) => void
  scrollToBottom: () => void
  refresh: (chatId: string) => Promise<LegacyMessage[]>
}

/**
 * Re-runs the VTOP tool call that asked for credentials as a direct tool call on /api/chat and
 * merges its result into the transcript. Errors are reported with toasts, never thrown.
 */
export const submitVtopCredentials = async (
  originalToolCall: VtopOriginalToolCall | null | undefined,
  {
    chatId,
    resolvedChatId,
    messages,
    uiMessages,
    showFullChat,
    setVtopLoading,
    setUiMessages,
    setLastAssistantMessage,
    setShowFullChat,
    clearToolResult,
    updateToolResult,
    scrollToBottom,
    refresh,
  }: VtopCredentialsContext
): Promise<void> => {
  try {
    setVtopLoading(true)
    const originalResult = isRecord(originalToolCall?.result) ? originalToolCall.result : undefined
    const command =
      readString(originalToolCall?.args?.command) || readString(originalResult?.command)
    if (!command) {
      console.error('No command found in original tool call')
      setVtopLoading(false)
      return
    }
    const toolCallId = originalToolCall?.toolCallId || Date.now().toString()
    clearToolResult(toolCallId)

    const updatedMessagesForLoading = messages.map(message => {
      if (message.toolInvocations) {
        const updatedToolInvocations = message.toolInvocations.map(
          (toolInvocation): LegacyToolInvocation => {
            if (toolInvocation.toolCallId === toolCallId) {
              return {
                ...toolInvocation,
                toolCallId: toolCallId,
                state: 'call',
                result: undefined,
              }
            }
            return toolInvocation
          }
        )
        return {
          ...message,
          toolInvocations: updatedToolInvocations,
        }
      }
      return message
    })

    setUiMessages(prev => {
      const base = updatedMessagesForLoading.map(legacyToMutableMessage)
      const last = base.at(-1)
      if (!last) return base
      const toolInvocationPayload: LegacyToolInvocation = {
        toolCallId: toolCallId,
        toolName: 'queryVTOP',
        args: { command },
        state: 'call',
        result: undefined,
      }
      if (last.role === 'assistant') {
        const exists = last.toolInvocations?.some(t => t.toolCallId === toolCallId)
        if (!exists) {
          base[base.length - 1] = {
            ...last,
            toolInvocations: [...(last.toolInvocations || []), toolInvocationPayload],
          }
        } else {
          base[base.length - 1] = {
            ...last,
            toolInvocations: (last.toolInvocations ?? []).map(t =>
              t.toolCallId === toolCallId ? { ...t, state: 'call', result: undefined } : t
            ),
          }
        }
      } else {
        base.push({
          id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
          role: 'assistant',
          content: '',
          parts: [],
          toolInvocations: [toolInvocationPayload],
        })
      }
      return base
    })

    const response = await fetch('/api/chat', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        messages: legacyMessagesToUiMessages(messages),
        directToolCall: {
          toolName: 'queryVTOP',
          args: { ...sanitizeVtopFields(originalToolCall?.args), command },
          toolCallId: toolCallId,
        },
        id: resolvedChatId,
      }),
    })

    if (response.ok) {
      const responseText = await response.text()

      let parsedResponse: unknown
      try {
        parsedResponse = parseVTOPResponse(responseText)
      } catch (err) {
        console.error(err)
        toast.error('couldn’t load this. try again.')
        setVtopLoading(false)
        return
      }
      const toolResult: unknown = isRecord(parsedResponse) ? parsedResponse.result : undefined
      const toolResultRecord = isRecord(toolResult) ? toolResult : undefined

      if (toolCallId) {
        updateToolResult(toolCallId, command, toolResult)
      }
      const updatedMessages = uiMessages.map(message => {
        if (message.toolInvocations) {
          const updatedToolInvocations = message.toolInvocations.map(
            (toolInvocation): LegacyToolInvocation => {
              if (toolInvocation.toolCallId && toolInvocation.toolCallId === toolCallId) {
                return {
                  ...toolInvocation,
                  result: toolResult,
                  state: 'result',
                }
              }
              return toolInvocation
            }
          )

          const updatedParts = message.parts
            ? message.parts.map(part => {
                if (
                  isLegacyToolInvocationPart(part) &&
                  part.toolInvocation.toolCallId === toolCallId
                ) {
                  return {
                    ...part,
                    toolInvocation: {
                      ...part.toolInvocation,
                      result: toolResult,
                      state: 'result',
                    },
                  }
                }
                return part
              })
            : message.parts

          return {
            ...message,
            toolInvocations: updatedToolInvocations,
            parts: updatedParts,
          }
        }
        return message
      })
      setUiMessages([...updatedMessages])

      try {
        const formattedContent =
          (toolResultRecord &&
            (readString(toolResultRecord.formatted_content) ||
              readString(toolResultRecord.summary))) ||
          ''
        if (formattedContent) {
          setUiMessages(prev => {
            const idx = prev.findIndex(
              m =>
                m.role === 'assistant' && m.toolInvocations?.some(t => t.toolCallId === toolCallId)
            )
            const target = prev[idx]
            if (idx !== -1 && target) {
              const clone = prev.map(message => ({ ...message }))
              const existingContent = target.content || ''
              if (existingContent.trim() === '') {
                clone[idx] = { ...target, content: formattedContent }
              } else if (!existingContent.includes(formattedContent.slice(0, 30))) {
                clone[idx] = {
                  ...target,
                  content: `${existingContent}\n\n${formattedContent}`.trim(),
                }
              }
              return clone
            }
            const newAssistantMsg: MutableAppMessage = {
              id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
              role: 'assistant',
              content: formattedContent,
              parts: [],
              toolInvocations: [
                {
                  toolCallId: toolCallId,
                  toolName: 'queryVTOP',
                  args: { command },
                  result: toolResult,
                  state: 'result',
                },
              ],
            }
            return [...prev, newAssistantMsg]
          })
          try {
            setLastAssistantMessage(
              formattedContent.length > 400 ? formattedContent.slice(0, 400) : formattedContent
            )
          } catch {}
        }
        if (!showFullChat) setShowFullChat(true)
        requestAnimationFrame(scrollToBottom)
      } catch (uiUpdateErr) {
        console.warn('Non-fatal UI update issue after VTOP parse:', uiUpdateErr)
      }

      if (
        toolResultRecord &&
        toolResultRecord.success !== false &&
        (toolResultRecord.data || toolResultRecord.output)
      ) {
        if (chatId) {
          setTimeout(() => {
            refresh(chatId).then(
              persisted =>
                setUiMessages(current => {
                  const merged = new Map(current.map(message => [message.id, message]))
                  for (const message of legacyMessagesToUiMessages(persisted))
                    merged.set(message.id, message)
                  return [...merged.values()]
                }),
              (error: unknown) => {
                console.warn('Failed to refresh conversation after VTOP data retrieval:', error)
              }
            )
          }, 500)
        }
      } else if (classifyVtopFailure(toolResultRecord) === 'auth_rejected') {
        toast.error('Invalid VTOP credentials. Please check your username and password.')
      }
      setVtopLoading(false)
    } else {
      const errorText = await response.text()
      console.error('VTOP API Error:', response.status, errorText)
      toast.error('Failed to retrieve VTOP data. Please try again.')
      setVtopLoading(false)
    }
  } catch (error) {
    console.error('Error executing VTOP tool:', error)
    toast.error('An error occurred while retrieving VTOP data. Please try again.')
    setVtopLoading(false)
  }
}
