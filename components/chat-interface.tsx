'use client'

import { useState, useRef, useEffect, useLayoutEffect, memo, useCallback, useMemo } from 'react'
import dynamic from 'next/dynamic'
import { useStore } from 'zustand'
import { useChat } from '@ai-sdk/react'
import { DefaultChatTransport } from 'ai'
import { useRouter, usePathname, useSearchParams } from 'next/navigation'
import { useSession, signIn } from 'next-auth/react'
import { VirtualizedMessages } from '@/components/virtualized-messages'
import { Download, SquarePen, ChevronDown, Share, LogIn, PanelLeft, Search, SlidersHorizontal } from 'lucide-react'
import { SelectionMenu } from './selection-menu'
import { HamburgerButton } from '@/components/hamburger-button'
import { Button } from '@/components/ui/button'
import { SuggestedQuestions } from '@/components/suggested-questions'
import { ChatHeader } from '@/components/chat-header'
import { PdfDockButton } from '@/components/pdf-dock'
import { MultimodalInput } from '@/components/multimodal-input'
import type { HubActionHandlers } from '@/components/hub/hub'
import { HubStoreProvider } from '@/components/hub/hub-store'
import { HUB_COMMANDS } from '@/types/hub'
import type { PersonalHubState, HubVTOPCommand } from '@/types/hub'
import { extractTitleFromContent, generateUUID } from '@/lib/utils'
import { classifyChatError } from '@/lib/chat-errors'
import { sanitizeVtopFields } from '@/lib/sanitize-tools'
import { classifyVtopFailure } from '@/lib/vtop-errors'
import { VTOPToolHandler } from '@/components/vtop-tool-handler'
import { VTOPProvider, useVTOP } from '@/contexts/vtop-context'
import { RateLimitProvider, useRateLimit } from '@/contexts/rate-limit-context'
import { RateLimitErrorDisplay } from '@/components/rate-limit-error-display'
import { useOnboarding } from '@/hooks/use-onboarding'
import { toast } from 'sonner'
import { readJson } from '@/lib/http'
import { usePreferences } from '@/hooks/use-preferences'
import { chatTitleResponseSchema } from '@/types/api/chats'
import { cn } from '@/lib/utils'

import { useSidebar } from '@/contexts/sidebar-context'
import { GuestSuggestions } from '@/components/guest-welcome'
import { GuestTurnstile } from '@/components/guest-turnstile'
import { useVTOPCredentialBootstrap } from '@/lib/vtop-credentials'
import { useGuestSession } from '@/hooks/use-guest-session'
import {
  HUB_BRIEFING_ACTION_EVENT,
  HUB_BRIEFING_ACTION_PARAM,
  HUB_BRIEFING_TRIGGER_PARAM,
  HUB_BRIEFING_TRIGGER_VALUE,
} from '@/lib/hub/constants'
import { useChatStore } from '@/hooks/use-chat-store'
import { useMiniPlayerStore, formatTime } from '@/lib/stores/useMiniPlayerStore'
import type { Attachment } from '@/types/attachment'
import { getEnabledMCPConfigs } from '@/lib/mcp-config'
import { CHAT_COMPOSER_INPUT_ID, createChatInputStore } from '@/lib/stores/chat-input-store'
import { readPreHydrationValue } from '@/lib/hydration-safe'
import { CHAT_HISTORY_PAGE_SIZE, chatHistoryPageResponseSchema } from '@/lib/chat-history'
import { mapWithConcurrency } from '@/components/concurrency'
import { VTOP_WORKFLOW_CHOICE_EVENT, vtopWorkflowChoiceSchema } from '@/lib/vtop-workflow-choice'

// Rarely-opened, client-only overlays: loaded on first open instead of with the chat route.
const ShareModal = dynamic(() => import('@/components/share-modal').then(mod => mod.ShareModal))
const loadHub = () => import('@/components/hub/hub')
const Hub = dynamic(loadHub, { ssr: false })
const OnboardingDialog = dynamic(
  () => import('@/components/onboarding-dialog').then(mod => mod.OnboardingDialog),
  { ssr: false }
)

type Message = LegacyMessage

/**
 * Message shape held in `useChat` state. Some flows (VTOP credential retry) inject legacy
 * `content` / `toolInvocations` fields alongside the AI SDK `parts`.
 */
type MutableAppMessage = AppUIMessage & {
  content?: string
  toolInvocations?: LegacyToolInvocation[]
}

/** `beforeinstallprompt` event (not in lib.dom). */
interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>
}

/** The tool call that triggered a VTOP credentials prompt. */
interface VtopOriginalToolCall {
  toolCallId?: string
  args?: Record<string, unknown>
  result?: unknown
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null

const readString = (value: unknown): string | undefined =>
  typeof value === 'string' ? value : undefined

const isBeforeInstallPromptEvent = (event: Event): event is BeforeInstallPromptEvent =>
  'prompt' in event && typeof event.prompt === 'function'

/** `detail` of a CustomEvent as an untyped record, or null for other events. */
const customEventDetail = (event: Event): Record<string, unknown> | null => {
  const detail: unknown = event instanceof CustomEvent ? event.detail : undefined
  return isRecord(detail) ? detail : null
}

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

function useViewportHeight() {
  useEffect(() => {
    const viewport = window.visualViewport
    if (!viewport) return
    const measure = () => {
      if (viewport.scale === 1) document.documentElement.style.setProperty('--app-height', viewport.height + 'px')
    }
    measure()
    viewport.addEventListener('resize', measure)
    return () => viewport.removeEventListener('resize', measure)
  }, [])
}

import {
  cachedUiMessagesToLegacyMessages,
  legacyMessagesToUiMessages,
  uiMessageToLegacyMessage,
  uiMessagesToLegacyMessages,
  type LegacyMessage,
  type LegacyToolInvocation,
  type AppUIMessage,
} from '@/lib/ai-message-conversion'

type ConversationTurn = { role: 'user' | 'assistant'; content: string }

const toConversationHistory = (messages: LegacyMessage[]): ConversationTurn[] =>
  messages.flatMap(m =>
    m.role === 'user' || m.role === 'assistant'
      ? [{ role: m.role, content: typeof m.content === 'string' ? m.content : '' }]
      : []
  )

/** Whether a message is shown in the transcript (assistant messages with only hidden tools are not). */
const isTranscriptMessage = (msg: LegacyMessage): boolean => {
  if (msg.role === 'assistant') {
    const toolInvocations = msg.toolInvocations ?? []
    if (
      (!msg.content || msg.content.trim() === '') &&
      toolInvocations.some(t => t.toolName === 'knowledgeBase')
    ) {
      return toolInvocations.some(
        t =>
          t.toolName === 'knowledgeBase' &&
          t.state === 'result' &&
          isRecord(t.result) &&
          Boolean(t.result.chunks)
      )
    }

    if ((!msg.content || msg.content.trim() === '') && toolInvocations.length > 0) {
      const hasVisibleToolCalls = toolInvocations.some(
        t => t.toolName !== 'knowledgeBase' && t.toolName !== 'saveMemory'
      )
      return hasVisibleToolCalls
    }
  }
  return true
}

const EMPTY_HUB_STATE_PROMISE: Promise<PersonalHubState> = Promise.resolve({
  isLinked: false,
  snapshots: [],
  lastSyncedAt: null,
})

const HUB_COMMAND_LOOKUP: ReadonlySet<string> = new Set<HubVTOPCommand>(HUB_COMMANDS)
const isHubCommand = (value: string): value is HubVTOPCommand => HUB_COMMAND_LOOKUP.has(value)

const areHubActionsEqual = (a?: HubActionHandlers, b?: HubActionHandlers) => {
  if (a === b) return true
  if (!a || !b) return false
  return (
    a.refreshState === b.refreshState &&
    a.syncBatch === b.syncBatch &&
    a.refreshVTOP === b.refreshVTOP &&
    a.runTool === b.runTool
  )
}

interface ChatInterfaceProps {
  /** The newest persisted messages (a page of {@link CHAT_HISTORY_PAGE_SIZE}), oldest first. */
  initialMessages?: Message[]
  /** Whether older persisted messages exist beyond `initialMessages`. */
  hasEarlierMessages?: boolean
  chatId?: string
  /** Link status streams with the page. The drawer requests snapshots on first open. */
  hubActions?: HubActionHandlers
  chatTitle?: string
}


/** Scrolls a container to its end instantly (no smooth scrolling). */
const jumpToBottom = (container: HTMLElement) => {
  container.scrollTop = container.scrollHeight
}

/** PDF/image links in the prompt text, attached alongside uploaded files. */
const extractLinkAttachments = (text: string): Attachment[] => {
  const urlRegex = /https?:[^\s)]+/gi
  const matches = text.match(urlRegex) || []
  return matches
    .flatMap((rawUrl): Attachment[] => {
      const url = rawUrl.replace(/[\]\)]$/, '') // trim trailing bracket/paren
      const lower = url.toLowerCase()
      const isPdf = lower.endsWith('.pdf')
      const isPng = lower.endsWith('.png')
      const isJpg = lower.endsWith('.jpg') || lower.endsWith('.jpeg')
      const isWebp = lower.endsWith('.webp')
      const isGif = lower.endsWith('.gif')
      const isImage = isPng || isJpg || isWebp || isGif
      if (!isPdf && !isImage) return []
      const contentType = isPdf
        ? 'application/pdf'
        : isPng
          ? 'image/png'
          : isJpg
            ? 'image/jpeg'
            : isWebp
              ? 'image/webp'
              : 'image/gif'
      const name = url.split('/').pop() || (isPdf ? 'document.pdf' : 'image')
      return [{ url, name, contentType }]
    })
}

/** Parts of an outgoing user message: file parts for attachments and links, then the (quoted) text. */
const buildUserMessageParts = (
  text: string,
  attachments: Attachment[],
  quotedText: string | null
): MutableAppMessage['parts'] => {
  const parts: MutableAppMessage['parts'] = []
  const allAttachments = [...attachments, ...extractLinkAttachments(text)]

  if (allAttachments.length) {
    parts.push(
      ...allAttachments.map(att => ({
        type: 'file' as const,
        url: att.url,
        mediaType: att.contentType,
        ...(att.name ? { filename: att.name } : {}),
      }))
    )
  }

  const finalContent = quotedText
    ? `> ${quotedText.replace(/\n/g, '\n> ')}\n\n${text}`
    : text

  parts.push({ type: 'text', text: finalContent })
  return parts
}

/**
 * Fetches the page of persisted history before `beforeId` (oldest first), shaped like the
 * transcript's own messages. Failures are logged and toasted; resolves to null then.
 */
const loadEarlierHistoryPage = async (
  chatId: string,
  beforeId: string
): Promise<{ messages: LegacyMessage[]; hasMore: boolean } | null> => {
  try {
    const query = new URLSearchParams({ before: beforeId, limit: String(CHAT_HISTORY_PAGE_SIZE) })
    const response = await fetch(`/api/chat/${encodeURIComponent(chatId)}/messages?${query}`, {
      cache: 'no-store',
    })
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    const page = await readJson(response, chatHistoryPageResponseSchema)
    return {
      // Same legacy -> UI -> legacy round trip the initial messages take through `useChat`.
      messages: uiMessagesToLegacyMessages(legacyMessagesToUiMessages(page.messages)),
      hasMore: page.hasMore,
    }
  } catch (error) {
    console.error('Failed to load earlier messages:', error)
    toast.error("couldn't load earlier messages, please try again")
    return null
  }
}

/** `earlier` + `messages`, skipping earlier entries `messages` already has (e.g. after a full reload). */
const prependEarlierMessages = (earlier: LegacyMessage[], messages: LegacyMessage[]) => {
  if (earlier.length === 0) return messages
  const present = new Set(messages.map(message => message.id))
  return [...earlier.filter(message => !present.has(message.id)), ...messages]
}

/** Shows the PWA install prompt; resolves to whether the user accepted (false on any error). */
const runInstallPrompt = async (event: BeforeInstallPromptEvent): Promise<boolean> => {
  try {
    await event.prompt()
    const choiceResult = await event.userChoice
    return Boolean(choiceResult && choiceResult.outcome === 'accepted')
  } catch {
    return false
  }
}

const dispatchChatTitle = (chatId: string, title: string) => {
  window.dispatchEvent(new CustomEvent('chatTitleUpdated', { detail: { chatId, title } }))
}

/** Reads the chat's current title from the lightweight title endpoint; null on any failure. */
const fetchChatTitle = async (chatId: string): Promise<string | null> => {
  try {
    const res = await fetch(`/api/chats/${chatId}/title`, { cache: 'no-store' })
    if (!res.ok) return null
    const data = await readJson(res, chatTitleResponseSchema)
    return data.title || null
  } catch {
    return null
  }
}

/** Delays before each re-poll while the generated title is still "New Chat". */
const CHAT_TITLE_POLL_DELAYS_MS = [1500, 2000, 2000]

/**
 * Broadcasts the chat's current title, then re-polls (per {@link CHAT_TITLE_POLL_DELAYS_MS}) until
 * the generated title replaces "New Chat". Polls the title endpoint rather than `/api/chats/:id`,
 * which would load every message just to read the title, and stops as soon as a real title lands.
 */
const pollChatTitle = async (chatId: string, attempt = 0): Promise<void> => {
  const title = await fetchChatTitle(chatId)
  const isGenerated = Boolean(title) && title !== 'New Chat'
  if (title && (attempt === 0 || isGenerated)) dispatchChatTitle(chatId, title)
  if (isGenerated) return
  const delay = CHAT_TITLE_POLL_DELAYS_MS[attempt]
  if (delay !== undefined) setTimeout(() => void pollChatTitle(chatId, attempt + 1), delay)
}

/** Reloads a chat's persisted messages. Rejects on HTTP or schema errors. */
const fetchPersistedChatMessages = async (chatId: string) => {
  const response = await fetch(`/api/chat/${encodeURIComponent(chatId)}/messages`, { cache: 'no-store' })
  if (!response.ok) {
    throw new Error('Failed to refresh conversation after VTOP data retrieval')
  }
  const chatData = await readJson(response, chatHistoryPageResponseSchema)
  return chatData.messages
}

type UploadingAttachment = { id: string; name: string; contentType: string }

/** Files uploaded at once: overlaps the round trips without saturating a mobile uplink. */
const UPLOAD_CONCURRENCY = 3

/** Uploads one file; resolves to null (after a toast) when it's over 25MB or the upload fails. */
const uploadAttachmentFile = async (file: File): Promise<Attachment | null> => {
  const sizeMb = file.size / (1024 * 1024)
  if (sizeMb > 25) {
    toast.error(`${file.name} is too large (max 25MB)`, { position: 'top-center' })
    return null
  }
  try {
    const formData = new FormData()
    formData.append('file', file)
    const res = await fetch('/api/files/upload', { method: 'POST', body: formData })
    if (!res.ok) {
      const errJson: unknown = await res.json().catch(() => ({ error: undefined }))
      const errText = isRecord(errJson) ? readString(errJson.error) : undefined
      toast.error(errText || `Failed to upload ${file.name}`)
      return null
    }
    const dataJson: unknown = await res.json()
    const data = isRecord(dataJson) ? dataJson : {}
    return {
      url: readString(data.url) ?? '',
      name: readString(data.name) || file.name,
      contentType: readString(data.contentType) ?? '',
    }
  } catch (err) {
    console.error('attachment upload failed', err)
    // One toast however many files hit the same (likely network) failure.
    toast.error('upload failed, please try again', { id: 'attachment-upload-failed' })
    return null
  }
}

/**
 * Uploads files {@link UPLOAD_CONCURRENCY} at a time; `onFileSettled` fires as each file finishes
 * or is skipped. Resolves to the uploaded attachments in selection order (failed files left out).
 */
const uploadAttachmentFiles = async (
  uploads: Array<{ file: File; placeholder: UploadingAttachment }>,
  onFileSettled: (uploadId: string) => void
): Promise<Attachment[]> => {
  const results = await mapWithConcurrency(uploads, UPLOAD_CONCURRENCY, async ({ file, placeholder }) => {
    const attachment = await uploadAttachmentFile(file)
    onFileSettled(placeholder.id)
    return attachment
  })
  return results.filter((attachment): attachment is Attachment => attachment !== null)
}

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
  getScrollContainer: () => HTMLElement | null | undefined
}

/**
 * Re-runs the VTOP tool call that asked for credentials as a direct tool call on /api/chat and
 * merges its result into the transcript. Errors are reported with toasts, never thrown.
 */
const submitVtopCredentials = async (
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
    getScrollContainer,
  }: VtopCredentialsContext
): Promise<void> => {
  try {
    setVtopLoading(true)
    const originalResult = isRecord(originalToolCall?.result) ? originalToolCall.result : undefined
    const command = readString(originalToolCall?.args?.command) || readString(originalResult?.command)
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
            if (toolInvocation.toolCallId && toolCallId) {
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
            (readString(toolResultRecord.formatted_content) || readString(toolResultRecord.summary))) ||
          ''
        if (formattedContent) {
          setUiMessages(prev => {
            const idx = prev.findIndex(
              m =>
                m.role === 'assistant' &&
                m.toolInvocations?.some(t => t.toolCallId === toolCallId)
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
        setTimeout(() => {
          try {
            const container = getScrollContainer()
            if (container) jumpToBottom(container)
          } catch {}
        }, 50)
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
            fetchPersistedChatMessages(chatId).then(
              persisted => setUiMessages(current => {
                const merged = new Map(current.map(message => [message.id, message]))
                for (const message of legacyMessagesToUiMessages(persisted)) merged.set(message.id, message)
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

function PureChatInterfaceComponent({
  initialMessages = [],
  hasEarlierMessages = false,
  chatId,
  hubActions,
  chatTitle,
}: ChatInterfaceProps) {
  // Composer text lives in a per-instance store (subscribed by MultimodalInput) so typing doesn't
  // re-render this whole tree; read it imperatively via `inputStore.getState().input`.
  const [inputStore] = useState(() => {
    // Keep the server snapshot empty for hydration, then publish any early typing to subscribers.
    const store = createChatInputStore()
    const draft = readPreHydrationValue(CHAT_COMPOSER_INPUT_ID)
    if (draft) store.getState().setInput(draft)
    return store
  })
  const setInput = useStore(inputStore, state => state.setInput)
  const fullChatRequested = useChatStore(state => state.showFullChat)
  const setShowFullChat = useChatStore(state => state.setShowFullChat)
  const lastUserMessage = useChatStore(state => state.lastUserMessage)
  const setLastUserMessage = useChatStore(state => state.setLastUserMessage)
  const thinkHarder = useChatStore(state => state.thinkHarder)
  const setThinkHarder = useChatStore(state => state.setThinkHarder)
  const resetChatStore = useChatStore(state => state.reset)
  const { isOpen: sidebarOpen, toggle: toggleSidebar } = useSidebar()
  const [hubOpen, setHubOpen] = useState(false)
  const [pendingBriefingAction, setPendingBriefingAction] = useState<HubVTOPCommand | null>(null)
  const [loadedHub, setLoadedHub] = useState<Promise<PersonalHubState>>()
  const hubStatePromise = hubActions ? loadedHub : EMPTY_HUB_STATE_PROMISE
  const requestedHub = useRef(false)
  useEffect(() => {
    if (!hubOpen) {
      requestedHub.current = false
      return
    }
    if (!hubActions || requestedHub.current) return
    requestedHub.current = true
    setLoadedHub(
      hubActions.refreshState()
        .then(result => result.ok ? result.data : EMPTY_HUB_STATE_PROMISE)
        .catch(() => EMPTY_HUB_STATE_PROMISE)
    )
  }, [hubOpen, hubActions])

  const hubActionHandlers = useMemo<HubActionHandlers>(() => {
    if (hubActions) return hubActions
    const unavailable = async () => ({ ok: false, code: 'unauthorized' } as const)
    return {
      refreshState: unavailable,
      syncBatch: unavailable,
      refreshVTOP: async () => ({ ok: false, requiresCredentials: true, error: 'Sign in to use the hub.' }),
      runTool: unavailable,
    }
  }, [hubActions])
  const [vtopLoading, setVtopLoading] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [revision, setRevision] = useState(0)
  const [expired, setExpired] = useState(false)
  const [isFirstMessageInNewChat, setIsFirstMessageInNewChat] = useState(false)
  const [showFollowUpSuggestions, setShowFollowUpSuggestions] = useState(false)
  const [lastAssistantMessage, setLastAssistantMessage] = useState<string>('')
  const { data: userPreferences = {} } = usePreferences()
  const [isAtBottom, setIsAtBottom] = useState(true)
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null)
  const [canInstall, setCanInstall] = useState(false)
  const [isInstalled, setIsInstalled] = useState(false)
  const [promptHistory, setPromptHistory] = useState<string[]>([])
  const [attachments, setAttachments] = useState<Attachment[]>([])
  const [uploadingAttachments, setUploadingAttachments] = useState<Array<{ id: string; name: string; contentType: string }>>([])
  const [quotedText, setQuotedText] = useState<string | null>(null)
  const contentRef = useRef<HTMLDivElement>(null)
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const [optimisticChatId, setOptimisticChatId] = useState<string | undefined>(chatId)
  const persistedChatId = chatId ?? optimisticChatId
  // Last known chat id (initially a fresh one), used once neither the prop nor the optimistic id
  // is set — e.g. after "new chat" clears the optimistic id.
  const [fallbackChatId, setFallbackChatId] = useState<string>(() => chatId ?? generateUUID())
  if (persistedChatId && persistedChatId !== fallbackChatId) setFallbackChatId(persistedChatId)
  const resolvedChatId = persistedChatId ?? fallbackChatId
  const currentChatIdRef = useRef<string | undefined>(chatId)
  const guestRef = useRef<ReturnType<typeof useGuestSession> | null>(null)
  const guestTurn = useRef({ prompt: '', start: 0 })
  // Latest committed transcript, for callbacks (useChat's onFinish, composer autocomplete).
  const messagesRef = useRef<LegacyMessage[]>([])
  const { updateToolResult, clearToolResult } = useVTOP()
  const { clearRateLimitError, checkForRateLimitError } = useRateLimit()
  const { data: session } = useSession()
  const isGuest = !session?.user
  useEffect(() => {
    const open = () => setHubOpen(true)
    window.addEventListener('openChatHub', open)
    return () => window.removeEventListener('openChatHub', open)
  }, [])
  useVTOPCredentialBootstrap(!isGuest)
  const shareableChatId = !isGuest ? resolvedChatId : undefined
  const { showOnboarding, closeOnboarding } = useOnboarding()
  const fallbackTitle = useMemo(
    () => chatTitle || extractTitleFromContent(initialMessages[0]?.content || 'new chat'),
    [chatTitle, initialMessages]
  )
  const [currentChatTitle, setCurrentChatTitle] = useState(fallbackTitle)
  const [shareOpen, setShareOpen] = useState(false)
  useViewportHeight()

  useEffect(() => {
    const onBeforeInstallPrompt = (e: Event) => {
      try {
        e.preventDefault()
      } catch {}
      setDeferredPrompt(isBeforeInstallPromptEvent(e) ? e : null)
      setCanInstall(true)
    }

    const onAppInstalled = () => {
      setIsInstalled(true)
      setCanInstall(false)
      setDeferredPrompt(null)
    }

    window.addEventListener('beforeinstallprompt', onBeforeInstallPrompt)
    window.addEventListener('appinstalled', onAppInstalled)

    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstallPrompt)
      window.removeEventListener('appinstalled', onAppInstalled)
    }
  }, [])

  useEffect(() => {
    const handleShare = (event: Event) => {
      const text = readString(customEventDetail(event)?.text)
      if (!text) return
      setShowFullChat(true)
      setInput(text)
    }
    window.addEventListener('hubShareToChat', handleShare)
    return () => window.removeEventListener('hubShareToChat', handleShare)
  }, [])

  useEffect(() => {
    if (typeof window === 'undefined') return
    const prefilledQuery = sessionStorage.getItem('prefilled-query')
    if (prefilledQuery) {
      setInput(prefilledQuery)
      sessionStorage.removeItem('prefilled-query')
      setTimeout(() => {
        const textarea = document.querySelector<HTMLTextAreaElement>('textarea[aria-label="Message input"]')
        textarea?.focus()
      }, 100)
    }
  }, [])

  useEffect(() => {
    if (shareOpen && (!shareableChatId || isGuest)) {
      setShareOpen(false)
    }
  }, [shareOpen, shareableChatId, isGuest])

  useEffect(() => {
    setCurrentChatTitle(fallbackTitle)
  }, [fallbackTitle])

  useEffect(() => {
    if (typeof window === 'undefined') return
    const handleTitleUpdate = (event: Event) => {
      const detail = customEventDetail(event)
      const title = readString(detail?.title)
      if (!title) return
      const detailChatId = readString(detail?.chatId)
      const targetChatId = detailChatId || currentChatIdRef.current || resolvedChatId
      if (!targetChatId) return
      if (detailChatId && detailChatId !== currentChatIdRef.current) return
      setCurrentChatTitle(title)
    }
    window.addEventListener('chatTitleUpdated', handleTitleUpdate)
    return () => window.removeEventListener('chatTitleUpdated', handleTitleUpdate)
  }, [resolvedChatId])

  useEffect(() => {
    if (!searchParams) return
    const trigger = searchParams.get(HUB_BRIEFING_TRIGGER_PARAM)
    const actionValue = searchParams.get(HUB_BRIEFING_ACTION_PARAM)
    const shouldOpen = trigger === HUB_BRIEFING_TRIGGER_VALUE || Boolean(actionValue)
    if (!shouldOpen) return
    setHubOpen(true)
    if (actionValue && isHubCommand(actionValue)) {
      setPendingBriefingAction(actionValue)
    }
    const params = new URLSearchParams(searchParams.toString())
    params.delete(HUB_BRIEFING_TRIGGER_PARAM)
    params.delete(HUB_BRIEFING_ACTION_PARAM)
    const next = params.toString()
    const nextUrl = next ? `${pathname}?${next}` : pathname
    window.history.replaceState(null, '', nextUrl)
  }, [searchParams, pathname])

  useEffect(() => {
    if (!pendingBriefingAction || !hubOpen || !hubStatePromise) return
    let cancelled = false
    let timeout: number | undefined
    // Wait for the drawer and its snapshots before dispatching a briefing command.
    Promise.all([loadHub().catch(() => undefined), hubStatePromise.catch(() => undefined)])
      .then(() => {
        if (cancelled) return
        timeout = window.setTimeout(() => {
          window.dispatchEvent(
            new CustomEvent(HUB_BRIEFING_ACTION_EVENT, {
              detail: { command: pendingBriefingAction },
            })
          )
          setPendingBriefingAction(null)
        }, 400)
      })
    return () => {
      cancelled = true
      window.clearTimeout(timeout)
    }
  }, [pendingBriefingAction, hubOpen, hubStatePromise])

  const handleInstallClick = async () => {
    if (deferredPrompt) {
      const accepted = await runInstallPrompt(deferredPrompt)
      if (accepted) {
        setIsInstalled(true)
      }
      setDeferredPrompt(null)
      setCanInstall(false)
      return
    }

    window.dispatchEvent(new CustomEvent('showPwaInstallHint'))
  }

  useEffect(() => {
    currentChatIdRef.current = resolvedChatId
  }, [resolvedChatId])
  useEffect(() => {
    setIsFirstMessageInNewChat(initialMessages.length === 0)
  }, [initialMessages])

  const initialUiMessages = useMemo(
    () => legacyMessagesToUiMessages(initialMessages),
    [initialMessages]
  )

  const draftKey = `chat-draft:${session?.user?.id}:${chatId ?? 'new'}`
  const pendingQuestion = useRef('')
  const queuedStop = useRef(false)
  const replyId = useRef<string | null>(null)
  useEffect(() => {
    if (isGuest) return
    try {
      const draft = sessionStorage.getItem(draftKey)
      if (draft && !inputStore.getState().input) setInput(draft)
    } catch {}
  }, [draftKey, inputStore, isGuest, setInput])

  const requestStop = useCallback(async (messageId: string) => {
    const response = await fetch(`/api/chat/${encodeURIComponent(resolvedChatId)}/stop`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messageId }),
    }).catch(() => null)
    if (!response?.ok) toast.error('couldn’t stop. try again.')
  }, [resolvedChatId])

  const chatTransport = useMemo(() => {
    return new DefaultChatTransport<MutableAppMessage>({
      api: isGuest ? '/api/guest-chat' : '/api/chat',
      credentials: 'same-origin',
      fetch: isGuest
        ? (input, init) => guestRef.current!.guestFetch(input, init)
        : async (input, init) => {
            const response = await fetch(input, init)
            if (response.status === 401) throw new Error('{"error":"SESSION_EXPIRED"}')
            const id = response.headers.get('X-Message-Id')
            if (response.ok && id) {
              replyId.current = id
              if (queuedStop.current) void requestStop(id)
              if (!currentChatIdRef.current && window.location.pathname === '/') {
                const path = '/chat/' + encodeURIComponent(resolvedChatId)
                currentChatIdRef.current = resolvedChatId
                setOptimisticChatId(resolvedChatId)
                window.history.pushState(null, '', path)
                const title = extractTitleFromContent(pendingQuestion.current)
                setCurrentChatTitle(title)
                const now = new Date().toISOString()
                window.dispatchEvent(new CustomEvent('newChatCreated', {
                  detail: { id: resolvedChatId, title, path, createdAt: now, updatedAt: now },
                }))
              }
              try { sessionStorage.removeItem(draftKey) } catch {}
            }
            return response
          },
      prepareSendMessagesRequest: ({ messages: outgoingMessages, body, ...rest }) => {
        if (isGuest) return { ...rest, body: { messages: outgoingMessages, id: resolvedChatId } }
        queuedStop.current = false
        replyId.current = null
        const question = outgoingMessages.at(-1)
        pendingQuestion.current = question ? uiMessageToLegacyMessage(question).content : ''
        // Get current music player state to pass to tools
        const playerStore = useMiniPlayerStore.getState()
        const currentTrack = playerStore.currentIndex >= 0 && playerStore.currentIndex < playerStore.tracks.length 
          ? playerStore.tracks[playerStore.currentIndex] 
          : null
        const musicPlayerState = {
          isPlaying: playerStore.isPlaying,
          currentTrack: currentTrack ? {
            id: currentTrack.id,
            title: currentTrack.title,
            artist: currentTrack.artist || 'Unknown Artist',
          } : null,
          progress: formatTime(playerStore.progressMs),
          duration: formatTime(playerStore.durationMs),
          progressPercent: playerStore.durationMs > 0 
            ? Math.round((playerStore.progressMs / playerStore.durationMs) * 100) 
            : 0,
          trackPosition: currentTrack ? `${playerStore.currentIndex + 1}/${playerStore.tracks.length}` : null,
          loopMode: playerStore.loopCurrent ? 'current' : playerStore.loopAll ? 'all' : 'none',
          shuffle: playerStore.isShuffled,
          trackCount: playerStore.tracks.length,
          tracks: playerStore.tracks.slice(0, 20).map(t => ({ id: t.id, title: t.title, artist: t.artist || 'Unknown' })),
        }
        
        return {
          ...rest,
          body: {
            ...(body || {}),
            messages: outgoingMessages,
            id: resolvedChatId,
            musicPlayerState,
            mcpConfigs: getEnabledMCPConfigs(),
            thinkHarder: useChatStore.getState().thinkHarder,
          },
        }
      },
    })
  }, [resolvedChatId, isGuest, requestStop, draftKey])

  const [throttleText, setThrottleText] = useState(false)
  const {
    messages: uiMessages = [],
    sendMessage,
    stop,
    regenerate,
    setMessages: setUiMessages,
    status,
  } = useChat<MutableAppMessage>({
    id: resolvedChatId,
    messages: initialUiMessages,
    throttle: throttleText ? 100 : undefined,
    transport: chatTransport,
    onFinish: ({ message, isError }) => {
      if (isGuest || isError || message.role !== 'assistant') return
      if (isFirstMessageInNewChat) {
        setIsFirstMessageInNewChat(false)
        const title = readString(message.metadata?.chatTitle)
        if (title) dispatchChatTitle(resolvedChatId, title)
        else void pollChatTitle(resolvedChatId)
      }
      if (message.metadata?.retryable) return
      const answer = uiMessageToLegacyMessage(message).content
      if (answer) {
        setLastAssistantMessage(answer)
        setShowFollowUpSuggestions(userPreferences.followUpSuggestions !== false)
      }
    },
    onError: err => {
      if (isGuest) {
        guestRef.current?.handleGuestError(err)
        if (!inputStore.getState().input) setInput(guestTurn.current.prompt)
        setUiMessages(prev => {
          const last = prev.at(-1)
          if (last?.role === 'user') return prev.slice(0, -1)
          if (last?.role === 'assistant' && !last.parts.some(p => p.type === 'text' && p.text.trim())) {
            return prev.slice(0, -2)
          }
          return prev
        })
        return
      }

      const draft = pendingQuestion.current
      if (draft) {
        try { sessionStorage.setItem(draftKey, draft) } catch {}
        if (!inputStore.getState().input) setInput(draft)
      }
      if (classifyChatError(err).kind === 'session_expired') {
        setExpired(true)
      } else if (!checkForRateLimitError(err)) {
        setErrorMessage(navigator.onLine ? 'couldn’t send' : 'you’re offline')
      }
    },
  })

  // Per-message cached conversion: unchanged UI messages keep their legacy object, so only the
  // streaming message gets a new object each throttled tick and memoized bubbles skip the rest.
  const messages = useMemo(() => cachedUiMessagesToLegacyMessages(uiMessages), [uiMessages])
  // A text-start or reasoning update can consume the SDK's leading notification.
  // Start throttling only once this turn has actually rendered readable text.
  const latest = messages.at(-1)
  const hasStreamingText = status === 'streaming' && latest?.role === 'assistant' && !!latest.content.trim()
  if (throttleText !== hasStreamingText) setThrottleText(hasStreamingText)

  const showFullChat = fullChatRequested || (initialMessages.length > 0 && messages.length > 0)

  // The composer only needs recent messages when an autocomplete request fires; read them lazily
  // through a stable getter so streaming ticks don't re-render the input.
  useEffect(() => {
    messagesRef.current = messages
  }, [messages])
  const getRecentMessages = useCallback(() => toConversationHistory(messagesRef.current).slice(-6), [])

  useEffect(() => {
    setShowFullChat(initialMessages.length > 0)
  }, [initialMessages.length, setShowFullChat])

  const guest = useGuestSession({
    isGuest,
    resolvedChatId,
    uiMessages,
    inputStore,
    setUiMessages,
    setShowFullChat,
    onSendPendingQuestion: setInput,
  })
  guestRef.current = guest
  const streaming = status === 'submitted' || status === 'streaming'
  const resumeId = !isGuest && !streaming && latest?.role === 'assistant' &&
    (latest.metadata?.status === 'generating' || latest.metadata?.status === 'stopping') ? latest.id : null
  const isLoading = streaming || !!resumeId
  useEffect(() => {
    if (!resumeId) return
    let cancelled = false
    let timer: number
    async function refresh() {
      const page = await fetchPersistedChatMessages(resolvedChatId).catch(() => null)
      if (cancelled) return
      if (page) {
        const saved = legacyMessagesToUiMessages(page)
        const reply = saved.at(-1)
        if (reply?.id !== resumeId || !['generating', 'stopping'].includes(String(reply.metadata?.status))) {
          setUiMessages(saved)
          return
        }
      }
      timer = window.setTimeout(refresh, 1200)
    }
    timer = window.setTimeout(refresh, 600)
    return () => { cancelled = true; window.clearTimeout(timer) }
  }, [resumeId, resolvedChatId, setUiMessages])
  const guestLimitReached = isGuest && !isLoading && guest.quota?.remaining === 0

  const scrollToBottom = () => {
    const view = contentRef.current?.parentElement
    if (view) jumpToBottom(view)
  }
  const lastQuestion = messages.findLast(m => m.role === 'user')
  useLayoutEffect(() => {
    const content = contentRef.current
    const view = content?.parentElement
    if (!content || !view) return
    const check = () => setIsAtBottom(view.scrollHeight - view.clientHeight - view.scrollTop <= 64)
    const observer = new ResizeObserver(check)
    observer.observe(view)
    observer.observe(content)
    view.addEventListener('scroll', check, { passive: true })
    return () => {
      observer.disconnect()
      view.removeEventListener('scroll', check)
    }
  }, [showFullChat])
  useLayoutEffect(() => {
    const content = contentRef.current
    const view = content?.parentElement
    if (!content || !view) return
    const turn = content.querySelector('[data-latest]')
    if (turn) view.scrollTop += turn.getBoundingClientRect().top - view.getBoundingClientRect().top - 16
    else jumpToBottom(view)
  }, [showFullChat, lastQuestion?.id, revision])

  useEffect(() => {
    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      const target = e.target instanceof HTMLElement ? e.target : null
      const isTypingField =
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)

      if (e.key === '/' && !e.metaKey && !e.ctrlKey && !e.altKey) {
        if (!isTypingField) {
          e.preventDefault()
          const textarea = document.querySelector<HTMLTextAreaElement>(
            'textarea[aria-label="Message input"]'
          )
          textarea?.focus()
        }
      }

      if (e.key === 'Escape') {
        const active = document.activeElement
        if (active instanceof HTMLTextAreaElement) {
          active.blur()
        }
      }
    }

    document.addEventListener('keydown', handleGlobalKeyDown)
    return () => document.removeEventListener('keydown', handleGlobalKeyDown)
  }, [])

  const handleAttachmentsSelected = useCallback(
    async (files: FileList | File[]) => {
      if (isGuest) {
        toast.error('File uploads are available after signing in.')
        return
      }
      const incoming = Array.from(files)
      if (!incoming.length) return

      const remaining = Math.max(0, 6 - attachments.length)
      const limited = incoming.slice(0, remaining)

      // Create uploading placeholders for each file
      const uploads = limited.map((file, i) => ({
        file,
        placeholder: {
          id: `uploading-${Date.now()}-${i}`,
          name: file.name,
          contentType: file.type || 'application/octet-stream',
        },
      }))
      setUploadingAttachments(uploads.map(upload => upload.placeholder))

      // Each file leaves the uploading state as soon as it finishes (or is skipped).
      const uploaded = await uploadAttachmentFiles(uploads, uploadId =>
        setUploadingAttachments(prev => prev.filter(u => u.id !== uploadId))
      )
      if (uploaded.length) {
        setAttachments(prev => [...prev, ...uploaded])
      }
      setUploadingAttachments([])
    },
    [attachments.length, isGuest]
  )

  const handleRemoveAttachment = useCallback((url: string) => {
    setAttachments(prev => prev.filter(att => att.url !== url))
    const file = new URL(url, location.origin)
    if (file.origin !== location.origin || file.pathname !== '/api/files/upload') return
    void fetch(file, { method: 'DELETE' }).then(response => {
      if (!response.ok) toast.error('Could not delete the upload')
    }).catch(() => toast.error('Could not delete the upload'))
  }, [])

  const submitQuestion = useCallback(
    async (suggestion?: string) => {
      const trimmed = suggestion ?? inputStore.getState().input.trim()
      if (isLoading || expired || (!trimmed && !quotedText)) return
      if (!isGuest && errorMessage && latest?.role === 'user') {
        setErrorMessage(null)
        setInput('')
        if (trimmed === latest.content) await regenerate()
        else await sendMessage({ messageId: latest.id, text: trimmed })
        return
      }
      if (!suggestion && uploadingAttachments.length > 0) {
        toast.info('files are still uploading')
        return
      }
      if (isGuest) {
        if (guestLimitReached || isLoading) return
        if (guest.error && trimmed === guestTurn.current.prompt && latest?.role === 'assistant' &&
            messages.length > guestTurn.current.start) {
          guest.clearGuestError()
          setInput('')
          await regenerate()
          return
        }
        guest.clearGuestError()
        guestTurn.current = { prompt: trimmed, start: messages.length }
      }

      setPromptHistory(prev =>
        prev.length && prev[prev.length - 1] === trimmed ? prev : [...prev, trimmed]
      )

      setShowFollowUpSuggestions(false)
      setLastUserMessage(trimmed)

      if (!showFullChat) {
        setShowFullChat(true)
        setIsFirstMessageInNewChat(true)
      }
      setErrorMessage(null)
      clearRateLimitError()

      try {
        setInput('')
        if (suggestion) {
          await sendMessage({ text: trimmed })
        } else {
          const parts = buildUserMessageParts(trimmed, attachments, quotedText)
          setAttachments([])
          setUploadingAttachments([])
          setQuotedText(null)
          await sendMessage({ role: 'user', parts })
        }
      } catch (err) {
        console.error('Error submitting message:', err)
        if (isGuest) {
          guest.handleGuestError(err)
          setInput(trimmed)
        } else {
          setErrorMessage('Failed to send message. Please try again.')
        }
      }
    },
    [
      inputStore,
      setInput,
      quotedText,
      setShowFullChat,
      showFullChat,
      clearRateLimitError,
      setShowFollowUpSuggestions,
      setLastUserMessage,
      setErrorMessage,
      sendMessage,
      isGuest,
      guest,
      guestLimitReached,
      latest,
      messages,
      regenerate,
      isLoading,
      expired,
      errorMessage,
      attachments,
      setAttachments,
      uploadingAttachments,
    ]
  )

  const handleFormSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    void submitQuestion()
  }

  // The VTOP workflow card answers a pending step with a structured choice (option id(s), value or
  // confirm boolean). Record the card's description as the user's message and continue the
  // workflow as a direct queryVTOP call, so the exact option id reaches the proxy (the model never
  // has to re-read the choice from text) and the next step / result lands in this chat.
  useEffect(() => {
    const handleWorkflowChoice = (event: Event) => {
      const parsed = vtopWorkflowChoiceSchema.safeParse(customEventDetail(event))
      if (!parsed.success || isGuest) return
      if (status === 'submitted' || status === 'streaming') {
        toast.info('Wait for the current reply to finish, then pick again.')
        return
      }
      const { command, continuation, choice, display } = parsed.data
      setShowFullChat(true)
      setShowFollowUpSuggestions(false)
      setErrorMessage(null)
      clearRateLimitError()
      sendMessage(
        { text: display },
        {
          body: {
            directToolCall: {
              toolName: 'queryVTOP',
              toolCallId: `vtop-${Date.now()}`,
              args: { command, continuation, choice },
            },
          },
        }
      ).catch((err: unknown) => {
        console.error('Error continuing VTOP workflow:', err)
        setErrorMessage('Failed to send your choice. Please try again.')
      })
    }
    window.addEventListener(VTOP_WORKFLOW_CHOICE_EVENT, handleWorkflowChoice)
    return () => window.removeEventListener(VTOP_WORKFLOW_CHOICE_EVENT, handleWorkflowChoice)
  }, [
    isGuest,
    status,
    sendMessage,
    setShowFullChat,
    setShowFollowUpSuggestions,
    setErrorMessage,
    clearRateLimitError,
  ])

  const newChat = () => {
    if (isGuest) guest.resetGuestConversation()
    else if (chatId) return router.push('/')
    else {
      window.history.pushState(null, '', '/')
      setUiMessages([])
      setOptimisticChatId(undefined)
      currentChatIdRef.current = undefined
      setFallbackChatId(generateUUID())
    }
    resetChatStore()
    setInput('')
    setAttachments([])
    setQuotedText(null)
    setErrorMessage(null)
    setShowFollowUpSuggestions(false)
    clearRateLimitError()
    setIsFirstMessageInNewChat(true)
  }

  useEffect(() => {
    const reset = () => newChat()
    window.addEventListener('startChat', reset)
    return () => window.removeEventListener('startChat', reset)
  })

  const createCanvasFromMessage = useCallback((_content: string) => {
    setHubOpen(true)
  }, [])

  const handleLoginClick = useCallback(() => {
    if (isGuest) {
      signIn('google', { callbackUrl: '/' })
      return
    }
    const command = 'attendance'
    window.dispatchEvent(
      new CustomEvent('vtopLoginTrigger', {
        detail: { command, linkOnly: true },
      })
    )
    window.setTimeout(() => {
      window.dispatchEvent(
        new CustomEvent('vtopOpenCredentials', {
          detail: { command },
        })
      )
    }, 30)
  }, [isGuest])

  const handlePlacementSearch = useCallback(
    (company: string) => {
      sendMessage({ text: `Get placement information for ${company}` }).catch(error => {
        console.error('Error sending placement search request:', error)
        setErrorMessage('Failed to send message. Please try again.')
      })
    },
    [sendMessage]
  )

  const handleClearQuote = useCallback(() => setQuotedText(null), [])
  const handleDismissFollowUps = useCallback(() => setShowFollowUpSuggestions(false), [])
  const handleCloseHub = useCallback(() => setHubOpen(false), [])

  // Older history paged in by "show earlier messages". Display-only: it's kept out of `useChat`
  // state, so what the model sees doesn't depend on how far the user has scrolled back.
  const [earlierMessages, setEarlierMessages] = useState<LegacyMessage[]>([])
  const [hasMoreEarlier, setHasMoreEarlier] = useState(hasEarlierMessages)
  const [loadingEarlier, setLoadingEarlier] = useState(false)
  const loadEarlierMessages = useCallback(async () => {
    const oldest = earlierMessages[0] ?? messages[0]
    if (!oldest) {
      setHasMoreEarlier(false)
      return
    }
    setLoadingEarlier(true)
    const page = await loadEarlierHistoryPage(resolvedChatId, oldest.id)
    if (page) {
      setEarlierMessages(prev => [...page.messages, ...prev])
      setHasMoreEarlier(page.hasMore)
    }
    setLoadingEarlier(false)
  }, [earlierMessages, messages, resolvedChatId])

  // Messages rendered in the transcript: hide assistant messages that only carry hidden tools.
  const transcriptMessages = useMemo(
    () => prependEarlierMessages(earlierMessages, messages).filter(isTranscriptMessage),
    [earlierMessages, messages]
  )
  const conversationHistory = useMemo(() => toConversationHistory(messages), [messages])

  // Lazy overlays mount on first use and stay mounted so their close animations still play.
  const [hubMounted, setHubMounted] = useState(false)
  if (hubOpen && !hubMounted) setHubMounted(true)
  const [onboardingMounted, setOnboardingMounted] = useState(false)
  if (showOnboarding && !onboardingMounted) setOnboardingMounted(true)

  const handleQuote = useCallback((text: string) => {
    setQuotedText(text)
    const textarea = document.querySelector<HTMLTextAreaElement>('textarea[aria-label="Message input"]')
    textarea?.focus()
  }, [])

  const handleVTOPCredentials = (
    originalToolCall: VtopOriginalToolCall | null | undefined
  ) =>
    submitVtopCredentials(originalToolCall, {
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
      getScrollContainer: () => contentRef.current?.parentElement,
    })

  useEffect(() => {
    if (messages && messages.length > 0) {
      const lastMessage = messages[messages.length - 1]
      if (lastMessage && lastMessage.toolInvocations) {
        for (const tool of lastMessage.toolInvocations) {
          if (tool.toolName === 'queryVTOP' && tool.state === 'result' && tool.toolCallId) {
            const toolResult: unknown = tool.result
            if (toolResult) {
              const command =
                readString(isRecord(toolResult) ? toolResult.command : undefined) ||
                readString(tool.args?.command) ||
                'unknown'
              updateToolResult(tool.toolCallId, command, toolResult)
            }
          }
        }
      }
    }
  }, [messages, updateToolResult])

  const signInButton = isGuest && !guestLimitReached && (
    <Button variant="ghost" onClick={() => guest.signIn()} className="ml-auto min-h-11 px-3">
      <LogIn className="h-4 w-4 mr-2" aria-hidden="true" />
      sign in
    </Button>
  )
  const importNotice = !isGuest && guest.importFailed && (
    <div role="alert" className="text-center text-sm">
      chat saved on this device.{' '}
      <button className="underline" onClick={guest.retryImport}>retry import</button>
    </div>
  )
  const stopReply = () => {
    const id = resumeId ?? replyId.current
    if (id) void requestStop(id)
    else queuedStop.current = true
  }

  const revise = useCallback((message: LegacyMessage, text?: string) => {
    setShowFollowUpSuggestions(false)
    setErrorMessage(null)
    clearRateLimitError()
    setRevision(count => count + 1)
    if (text !== undefined) {
      const parts = [...(message.parts ?? []).filter(part => part.type === 'file'), { type: 'text' as const, text }]
      setLastUserMessage(text)
      void sendMessage({ messageId: message.id, parts }, { body: { replaceFrom: message.id } })
    } else {
      const retry = message.metadata?.retryable === true && message.id === messagesRef.current.at(-1)?.id
      void regenerate({ messageId: message.id, body: retry ? {} : { replaceFrom: message.id } })
    }
  }, [sendMessage, regenerate, setLastUserMessage, clearRateLimitError])

  const composer = expired ? (
    <button className="mx-auto block min-h-11 text-primary" onClick={() => {
      try { sessionStorage.setItem('prefilled-query', pendingQuestion.current) } catch {}
      window.location.assign('/login')
    }}>sign in again to retry</button>
  ) : guestLimitReached ? (
    <div className="mx-auto max-w-3xl px-4 py-3">
      <Button className="w-full min-h-11" onClick={() => guest.signIn()}>
        sign in to continue
      </Button>
    </div>
  ) : (
    <>
      {!isGuest && errorMessage && (
        <div role="alert" className="flex items-center justify-center gap-3 text-sm">
          {errorMessage}
          <button className="min-h-11 text-primary" onClick={() => void submitQuestion()}>retry</button>
        </div>
      )}
      {isGuest && guest.error && (
        <div role="alert" className="flex items-center justify-center gap-3 text-sm">
          {guest.error}
          <button
            type="button"
            className="min-h-11 underline"
            onClick={() => void submitQuestion(inputStore.getState().input.trim() || guestTurn.current.prompt)}
          >
            try again
          </button>
          <button type="button" className="min-h-11" onClick={guest.clearGuestError}>dismiss</button>
        </div>
      )}
      <MultimodalInput
        inChat={showFullChat}
        inputStore={inputStore}
        handleSubmit={handleFormSubmit}
        isLoading={isLoading}
        lastPrompt={lastUserMessage}
        promptHistory={promptHistory}
        placeholder="ask anything..."
        stop={isGuest ? stop : stopReply}
        getRecentMessages={getRecentMessages}
        attachments={attachments}
        onSelectFiles={isGuest ? undefined : handleAttachmentsSelected}
        onRemoveAttachment={handleRemoveAttachment}
        uploadingAttachments={uploadingAttachments}
        showAttachments={!isGuest}
        allowAttachments={!isGuest}
        thinkHarder={thinkHarder}
        onThinkHarderChange={setThinkHarder}
        isSignedIn={!isGuest}
        quotedText={quotedText}
        onClearQuote={handleClearQuote}
        onInteract={isGuest ? guest.markComposerIntent : undefined}
      />
      {isGuest && guest.sitekey && <GuestTurnstile sitekey={guest.sitekey} onToken={guest.onToken} />}
      {isGuest && !isLoading && guest.quota && guest.quota.remaining <= 3 && (
        <p className="text-center text-sm text-muted-foreground py-1">
          {guest.quota.remaining} {guest.quota.remaining === 1 ? 'message' : 'messages'} left
        </p>
      )}
    </>
  )

  return (
    <HubStoreProvider initialState={hubStatePromise}>
      <VTOPToolHandler toolInvocations={latest?.toolInvocations} onCredentialsSubmit={handleVTOPCredentials}>
        {!isGuest && onboardingMounted && <OnboardingDialog isOpen={showOnboarding} onClose={closeOnboarding} />}
        {!isGuest && hubMounted && (
          <Hub isOpen={hubOpen} actions={hubActionHandlers} onLink={handleLoginClick} onClose={handleCloseHub} />
        )}
        {!showFullChat ? (
        <div
          className={cn(
            'flex flex-col h-[100dvh] bg-transparent text-foreground relative overflow-hidden mobile-viewport-fix transition-[padding] duration-200 ease-in-out',
            sidebarOpen && 'md:pl-[280px] md:pr-10'
          )}
          style={{ height: 'var(--app-height, 100dvh)', overflowX: 'hidden' }}
        >
          <div className="relative z-10 flex flex-col h-full">
            <header
              className="flex-shrink-0 sticky top-0 z-40"
              style={{ paddingTop: 'env(safe-area-inset-top, 0px)' }}
            >
              <div className="flex w-full h-14 items-center px-4 gap-2">
                {!sidebarOpen && !isGuest && (
                  <HamburgerButton onClick={toggleSidebar} className="md:hidden" />
                )}
                {signInButton}
              </div>
            </header>
            {importNotice}
            <div className="flex-1 flex flex-col items-center justify-center px-2 sm:px-4 space-y-6 sm:space-y-8 overflow-y-auto overflow-fix py-6">
              {isGuest ? (
                <h1 className="text-center text-3xl sm:text-4xl font-light tracking-tight">
                  the everything assistant
                </h1>
              ) : <ChatHeader />}
              <div className="w-full max-w-3xl">{composer}</div>


              {!isGuest && <RateLimitErrorDisplay />}

              {isGuest ? (
                !guestLimitReached && !isLoading && <GuestSuggestions onQuestionClick={submitQuestion} />
              ) : (
                <SuggestedQuestions
                  isFirstMessage={true}
                  onQuestionClick={submitQuestion}
                  sidebarOpen={sidebarOpen}
                />
              )}
            </div>
          </div>
        </div>
        ) : (
          <div className={cn('chat-floor', sidebarOpen && !isGuest && 'history-open')}>
            <div className="chat-panel">
              <header className="chat-bar">
                {!isGuest && (
                  <button aria-label={sidebarOpen ? 'close sidebar' : 'open sidebar'} onClick={toggleSidebar}>
                    <PanelLeft size={19} />
                  </button>
                )}
                {!sidebarOpen && !isGuest && (
                  <button className="desktop-control" aria-label="search chats" onClick={() => {
                    toggleSidebar()
                    window.dispatchEvent(new Event('focusChatSearch'))
                  }}><Search size={18} /></button>
                )}
                {(!sidebarOpen || isGuest) && (
                  <button className="new-chat" aria-label="new chat" disabled={isGuest && isLoading} onClick={newChat}>
                    <SquarePen size={18} />
                  </button>
                )}
                <h1 title={currentChatTitle}>{isGuest ? 'guest chat' : currentChatTitle}</h1>
                {!isGuest && <PdfDockButton />}
                {canInstall && !isInstalled && <button aria-label="install app" onClick={handleInstallClick}><Download size={18} /></button>}
                {signInButton}
                {!isGuest && (
                  <div className="chat-notch">
                    <svg aria-hidden="true" viewBox="0 0 48 42" width="48" height="42">
                      <path d="M0 .5C26 .5 18 40 48 40V0H0Z" fill="hsl(var(--sidebar))" />
                      <path d="M0 .5C26 .5 18 40 48 40" stroke="hsl(var(--edge))" fill="none" />
                    </svg>
                    <button aria-label="share chat" onClick={() => setShareOpen(true)} disabled={!persistedChatId || isLoading}><Share size={18} /></button>
                    <button aria-label="open settings" className="desktop-control" onClick={() => window.dispatchEvent(new Event('openChatSettings'))}><SlidersHorizontal size={18} /></button>
                  </div>
                )}
              </header>
              <div className="chat-scroll" data-allow-touch-scroll role="region" aria-label="conversation" tabIndex={0}>
                <div className="chat-thread" ref={contentRef}>
                  <SelectionMenu containerRef={contentRef} onQuote={handleQuote} />
                  {importNotice}
                  {!isGuest && <RateLimitErrorDisplay />}
                <VirtualizedMessages
                  messages={transcriptMessages}
                  chatId={persistedChatId ?? resolvedChatId}
                  isLoading={isLoading}
                  isGuest={isGuest}
                  onGuestSignInForQuestion={isGuest && !guestLimitReached ? guest.signIn : undefined}
                  onCreateCanvas={createCanvasFromMessage}
                  onLoginClick={handleLoginClick}
                  onPlacementSearch={handlePlacementSearch}
                  showFollowUpSuggestions={
                    !isGuest && showFollowUpSuggestions && userPreferences.followUpSuggestions !== false
                  }
                  lastAssistantMessage={lastAssistantMessage}
                  lastUserMessage={lastUserMessage}
                  conversationHistory={conversationHistory}
                  onSuggestionClick={submitQuestion}
                  onDismissSuggestions={handleDismissFollowUps}
                  onRevise={isGuest || isLoading || expired || chatId?.startsWith('share-') ? undefined : revise}
                  firstEditableId={messages[0]?.id}
                  working={resumeId ? 'resuming reply' : (isLoading || vtopLoading) && !hasStreamingText ? 'working' : undefined}
                  hasEarlier={hasMoreEarlier}
                  loadingEarlier={loadingEarlier}
                  onLoadEarlier={loadEarlierMessages}
                />
                </div>
              </div>
              <div className="chat-compose">
                {!isAtBottom && <button className="chat-latest" onClick={scrollToBottom} aria-label="scroll to latest message"><ChevronDown size={20} /></button>}
                {composer}
              </div>
            </div>
          </div>
        )}
      </VTOPToolHandler>
      {shareOpen && <ShareModal
        open={shareOpen}
        onOpenChange={setShareOpen}
        chatId={shareableChatId ?? resolvedChatId}
        title={currentChatTitle}
        previewMessages={messages}
      />}
    </HubStoreProvider>
  )
}

export const ChatInterface = memo(
  ({
    initialMessages = [],
    hasEarlierMessages,
    chatId,
    hubActions,
    chatTitle,
  }: ChatInterfaceProps) => {
    return (
      <RateLimitProvider>
        <VTOPProvider>
          <PureChatInterfaceComponent
            initialMessages={initialMessages}
            hasEarlierMessages={hasEarlierMessages}
            chatId={chatId}
            hubActions={hubActions}
            chatTitle={chatTitle}
          />
        </VTOPProvider>
      </RateLimitProvider>
    )
  },
  (prevProps, nextProps) => {
    return (
      prevProps.chatId === nextProps.chatId &&
      prevProps.hasEarlierMessages === nextProps.hasEarlierMessages &&
      prevProps.chatTitle === nextProps.chatTitle &&
      areHubActionsEqual(prevProps.hubActions, nextProps.hubActions) &&
      prevProps.initialMessages?.length === nextProps.initialMessages?.length &&
      (prevProps.initialMessages?.every(
        (msg, index) => msg.id === nextProps.initialMessages?.[index]?.id
      ) ??
        true)
    )
  }
)
