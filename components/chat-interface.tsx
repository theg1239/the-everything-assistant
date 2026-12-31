'use client'

import {
  useId,
  useState,
  useRef,
  useEffect,
  useLayoutEffect,
  memo,
  useCallback,
  useMemo,
} from 'react'
import { messageText, messageTools, type AppUIMessage } from '@/lib/chat-message'
import { announceChat } from '@/lib/announce-chat'
import { isRecord } from '@/lib/json'
import dynamic from 'next/dynamic'
import { useStore } from 'zustand'
import { useChat } from '@ai-sdk/react'
import { DefaultChatTransport, isToolUIPart } from 'ai'
import { useRouter } from 'next/navigation'
import { useQueryClient } from '@tanstack/react-query'
import { useSession } from 'next-auth/react'
import { VirtualizedMessages } from '@/components/virtualized-messages'
import { ChevronDown, Download, Share } from '@/components/icons'
import { SelectionMenu } from './selection-menu'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { HomeSuggestions } from '@/components/home-suggestions'
import { Greeting } from '@/components/greeting'
import { Page, PageBar } from '@/components/space'
import { chatQuery } from '@/lib/chat-query'
import { keepQuestions } from '@/lib/home-questions'
import { chatPath, keepChat } from '@/lib/stores/space-view'
import { useGo } from '@/hooks/use-go'
import { useUploads } from '@/hooks/use-uploads'
import { glide } from '@/lib/motion'
import { PdfDockButton } from '@/components/pdf-dock'
import { MultimodalInput } from '@/components/multimodal-input'
import { extractTitleFromContent, generateUUID } from '@/lib/utils'
import { classifyChatError } from '@/lib/chat-errors'
import { VTOPCredentialsDialog } from './vtop-credentials-dialog'
import { VTOPProvider } from '@/contexts/vtop-context'
import { useFlags } from '@/contexts/flags-context'
import { LimitSheet, type Limit } from '@/components/limit-sheet'
import { toast } from 'sonner'
import { readJson } from '@/lib/http'
import { usePreferences } from '@/hooks/use-preferences'
import { chatTitleResponseSchema } from '@/types/api/chats'

import { GuestTurnstile } from '@/components/guest-turnstile'
import { useVTOPCredentialBootstrap } from '@/lib/vtop-credentials'
import { useGuestSession } from '@/hooks/use-guest-session'
import { useChatStore } from '@/hooks/use-chat-store'
import { useOnline } from '@/hooks/use-online'
import { musicPlayerState } from '@/lib/listen/now-playing'
import type { Attachment } from '@/types/attachment'
import { getEnabledMCPConfigs } from '@/lib/mcp-config'
import {
  CHAT_COMPOSER_INPUT_ID,
  createChatInputStore,
  syncChatDraft,
} from '@/lib/stores/chat-input-store'
import { soonLabel } from '@/lib/campus/time'
import { readPreHydrationValue } from '@/lib/hydration-safe'
import { recentPicks } from '@/lib/quiz-picks'
import { CHAT_HISTORY_PAGE_SIZE, chatHistoryPageResponseSchema } from '@/lib/chat-history'

const loadShare = () => import('@/components/share-modal').then(mod => mod.ShareModal)
const CampusTower = dynamic(() => import('./campus-tower').then(mod => mod.CampusTower))
const ShareModal = dynamic(loadShare)

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>
}

const readString = (value: unknown): string | undefined =>
  typeof value === 'string' ? value : undefined

const isBeforeInstallPromptEvent = (event: Event): event is BeforeInstallPromptEvent =>
  'prompt' in event && typeof event.prompt === 'function'

const customEventDetail = (event: Event): Record<string, unknown> | null => {
  const detail: unknown = event instanceof CustomEvent ? event.detail : undefined
  return isRecord(detail) ? detail : null
}

type ConversationTurn = { role: 'user' | 'assistant'; content: string }

const toConversationHistory = (messages: AppUIMessage[]): ConversationTurn[] =>
  messages.flatMap(message =>
    message.role === 'user' || message.role === 'assistant'
      ? [{ role: message.role, content: messageText(message) }]
      : []
  )

const isTranscriptMessage = (message: AppUIMessage): boolean => {
  if (message.role !== 'assistant' || messageText(message).trim()) return true
  const tools = messageTools(message)
  const lookups = tools.filter(tool => tool.toolName === 'knowledgeBase')
  if (lookups.length)
    return lookups.some(
      ({ state, result }) => state === 'result' && isRecord(result) && Boolean(result.chunks)
    )
  return !tools.length || tools.some(tool => !/Memor/.test(tool.toolName))
}

interface ChatInterfaceProps {
  initialMessages?: AppUIMessage[]
  hasEarlierMessages?: boolean
  chatId?: string
  shareId?: string
  chatTitle?: string
  homeQuestions?: Promise<string[] | null>
  own?: boolean
}

const readingAt = new Map<string, number>()

const jumpToBottom = (container: HTMLElement) => {
  container.scrollTop = container.scrollHeight
}

const extractLinkAttachments = (text: string): Attachment[] => {
  const urlRegex = /https?:[^\s)]+/gi
  const matches = text.match(urlRegex) || []
  return matches.flatMap((rawUrl): Attachment[] => {
    const url = rawUrl.replace(/[\])]$/, '')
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

const buildUserMessageParts = (
  text: string,
  attachments: Attachment[],
  quotedText: string | null
): AppUIMessage['parts'] => {
  const parts: AppUIMessage['parts'] = []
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

  const finalContent = quotedText ? `> ${quotedText.replace(/\n/g, '\n> ')}\n\n${text}` : text

  if (finalContent) parts.push({ type: 'text', text: finalContent })
  return parts
}

const loadEarlierHistoryPage = async (
  chatId: string,
  beforeId: string
): Promise<{ messages: AppUIMessage[]; hasMore: boolean } | null> => {
  try {
    const query = new URLSearchParams({ before: beforeId, limit: String(CHAT_HISTORY_PAGE_SIZE) })
    const response = await fetch(`/api/chat/${encodeURIComponent(chatId)}/messages?${query}`, {
      cache: 'no-store',
    })
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    const page = await readJson(response, chatHistoryPageResponseSchema)
    return {
      messages: page.messages,
      hasMore: page.hasMore,
    }
  } catch (error) {
    console.error('Failed to load earlier messages:', error)
    toast.error("couldn't load earlier messages, please try again")
    return null
  }
}

const prependEarlierMessages = (earlier: AppUIMessage[], messages: AppUIMessage[]) => {
  if (earlier.length === 0) return messages
  const present = new Set(messages.map(message => message.id))
  return [...earlier.filter(message => !present.has(message.id)), ...messages]
}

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

const CHAT_TITLE_POLL_DELAYS_MS = [1500, 2000, 2000]

const pollChatTitle = async (chatId: string, attempt = 0): Promise<void> => {
  const title = await fetchChatTitle(chatId)
  const isGenerated = Boolean(title) && title !== 'New Chat'
  if (title && (attempt === 0 || isGenerated)) dispatchChatTitle(chatId, title)
  if (isGenerated) return
  const delay = CHAT_TITLE_POLL_DELAYS_MS[attempt]
  if (delay !== undefined) setTimeout(() => void pollChatTitle(chatId, attempt + 1), delay)
}

const fetchPersistedChatMessages = async (chatId: string) => {
  const response = await fetch(`/api/chat/${encodeURIComponent(chatId)}/messages`, {
    cache: 'no-store',
  })
  if (!response.ok) {
    throw new Error('Failed to refresh conversation')
  }
  const chatData = await readJson(response, chatHistoryPageResponseSchema)
  return chatData.messages
}

function PureChatInterfaceComponent({
  initialMessages = [],
  hasEarlierMessages = false,
  chatId,
  shareId,
  chatTitle,
  homeQuestions,
  own = false,
}: ChatInterfaceProps) {
  const inputId = CHAT_COMPOSER_INPUT_ID + useId()
  const [inputStore] = useState(() => {
    const store = createChatInputStore()
    const draft = readPreHydrationValue(inputId)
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
  const [linkOpen, setLinkOpen] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [revision, setRevision] = useState(0)
  const [expired, setExpired] = useState(false)
  const [isFirstMessageInNewChat, setIsFirstMessageInNewChat] = useState(false)
  const [showFollowUpSuggestions, setShowFollowUpSuggestions] = useState(false)
  const [lastAssistantMessage, setLastAssistantMessage] = useState<string>('')
  const { data: userPreferences = {} } = usePreferences()
  const [isAtBottom, setIsAtBottom] = useState(true)
  const [scrolling, setScrolling] = useState(false)
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null)
  const [titleOpen, setTitleOpen] = useState(false)
  const [canInstall, setCanInstall] = useState(false)
  const [isInstalled, setIsInstalled] = useState(false)
  const [promptHistory, setPromptHistory] = useState<string[]>([])
  const { files, add: addFiles, remove: removeFile, clear: clearFiles } = useUploads()
  const [quotedText, setQuotedText] = useState<string | null>(null)
  const contentRef = useRef<HTMLDivElement>(null)
  const router = useRouter()
  const go = useGo()
  const [resolvedChatId, setResolvedChatId] = useState(() => chatId ?? generateUUID())
  const shared = !!shareId
  const [persisted, setPersisted] = useState(initialMessages.length > 0 && !shared)
  const guestRef = useRef<ReturnType<typeof useGuestSession> | null>(null)
  const guestTurn = useRef({ prompt: '', start: 0 })
  const messagesRef = useRef<AppUIMessage[]>([])

  const [limit, setLimit] = useState<Limit | null>(null)
  const flags = useFlags()
  const { data: session } = useSession()
  const isGuest = !session?.user
  const canAttach = !isGuest && flags.uploads
  useVTOPCredentialBootstrap(!isGuest)
  const shareableChatId = !isGuest && persisted ? resolvedChatId : undefined
  const fallbackTitle = useMemo(
    () =>
      chatTitle ||
      extractTitleFromContent(
        (initialMessages[0] && messageText(initialMessages[0])) || 'new chat'
      ),
    [chatTitle, initialMessages]
  )
  const [currentChatTitle, setCurrentChatTitle] = useState(fallbackTitle)
  const [shareOpen, setShareOpen] = useState(false)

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
    if (typeof window === 'undefined') return
    const prefilledQuery = sessionStorage.getItem('prefilled-query')
    if (prefilledQuery) {
      setInput(prefilledQuery)
      sessionStorage.removeItem('prefilled-query')
      setTimeout(() => {
        const textarea = document.querySelector<HTMLTextAreaElement>(
          'textarea[aria-label="Message input"]'
        )
        textarea?.focus()
      }, 100)
    }
  }, [setInput])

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
      if (detailChatId && detailChatId !== resolvedChatId) return
      setCurrentChatTitle(title)
    }
    window.addEventListener('chatTitleUpdated', handleTitleUpdate)
    return () => window.removeEventListener('chatTitleUpdated', handleTitleUpdate)
  }, [resolvedChatId])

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
    setIsFirstMessageInNewChat(initialMessages.length === 0)
  }, [initialMessages])

  const draftScope = persisted ? resolvedChatId : shareId ? 'share:' + shareId : 'new'
  const draftKey = `chat-draft:${session?.user?.id}:${draftScope}`
  const lastAsked = initialMessages.findLast(message => message.role === 'user')
  const askedLast = useRef(lastAsked && messageText(lastAsked))
  const sendingDraft = useRef<string | null>(null)
  const pendingQuestion = useRef('')
  const queuedStop = useRef(false)
  const replyId = useRef<string | null>(null)
  useEffect(() => {
    if (isGuest && !shared) return
    try {
      return syncChatDraft(
        inputStore,
        draftKey,
        () => sendingDraft.current === draftKey,
        sessionStorage,
        askedLast.current
      )
    } catch {
      return
    }
  }, [draftKey, inputStore, isGuest, shared])

  useEffect(() => {
    if (homeQuestions && !own) keepQuestions(homeQuestions)
  }, [homeQuestions, own])

  const requestStop = useCallback(
    async (messageId: string) => {
      const response = await fetch(`/api/chat/${encodeURIComponent(resolvedChatId)}/stop`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messageId }),
      }).catch(() => null)
      if (!response?.ok) toast.error('couldn’t stop. try again.')
    },
    [resolvedChatId]
  )

  const chatTransport = useMemo(() => {
    return new DefaultChatTransport<AppUIMessage>({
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
              if (
                !init?.signal?.aborted &&
                (window.location.pathname === '/' || window.location.pathname.startsWith('/share/'))
              ) {
                if (!sendingDraft.current && inputStore.getState().input) {
                  try {
                    sessionStorage.removeItem(draftKey)
                  } catch {}
                }
                setPersisted(true)
                keepChat(resolvedChatId, own)
                const title = extractTitleFromContent(pendingQuestion.current)
                setCurrentChatTitle(title)
                announceChat({ id: resolvedChatId, title, path: chatPath(resolvedChatId) })
              }
              const sent = sendingDraft.current
              sendingDraft.current = null
              if (sent) {
                try {
                  sessionStorage.removeItem(sent)
                } catch {}
              }
            }
            return response
          },
      prepareSendMessagesRequest: ({ messages: outgoingMessages, body, ...rest }) => {
        const quizPicks = recentPicks(outgoingMessages.slice(-8).map(message => message.id))
        if (isGuest)
          return { ...rest, body: { messages: outgoingMessages, id: resolvedChatId, quizPicks } }
        queuedStop.current = false
        replyId.current = null
        const question = outgoingMessages.at(-1)
        pendingQuestion.current = question ? messageText(question) : ''
        return {
          ...rest,
          body: {
            ...(body || {}),
            messages: outgoingMessages,
            id: resolvedChatId,
            quizPicks,
            musicPlayerState: musicPlayerState(),
            mcpConfigs: getEnabledMCPConfigs(),
            thinkHarder: useChatStore.getState().thinkHarder,
          },
        }
      },
    })
  }, [resolvedChatId, isGuest, requestStop, draftKey, inputStore, own])

  const [throttleText, setThrottleText] = useState(false)
  const { messages, sendMessage, stop, regenerate, addToolOutput, setMessages, status } =
    useChat<AppUIMessage>({
      id: resolvedChatId,
      messages: initialMessages,
      throttle: throttleText ? 100 : undefined,
      transport: chatTransport,
      onFinish: ({ message, messages: completed, isError }) => {
        if (isGuest || isError || message.role !== 'assistant') return
        if (!shared && message.metadata?.parentId !== completed.at(-3)?.id) {
          void fetchPersistedChatMessages(resolvedChatId)
            .then(page => {
              if (page.at(-1)?.id !== message.id) return
              setMessages(current => (current.at(-1)?.id === message.id ? page : current))
            })
            .catch(() => {})
        }
        if (isFirstMessageInNewChat) {
          setIsFirstMessageInNewChat(false)
          const title = readString(message.metadata?.chatTitle)
          if (title) dispatchChatTitle(resolvedChatId, title)
          else void pollChatTitle(resolvedChatId)
        }
        if (message.metadata?.retryable) return
        const answer = messageText(message)
        if (answer) {
          setLastAssistantMessage(answer)
          setShowFollowUpSuggestions(userPreferences.followUpSuggestions !== false)
        }
      },
      onError: err => {
        if (isGuest) {
          guestRef.current?.handleGuestError(err)
          if (!inputStore.getState().input) setInput(guestTurn.current.prompt)
          setMessages(prev => {
            const last = prev.at(-1)
            if (last?.role === 'user') return prev.slice(0, -1)
            if (
              last?.role === 'assistant' &&
              !last.parts.some(p => p.type === 'text' && p.text.trim())
            ) {
              return prev.slice(0, -2)
            }
            return prev
          })
          return
        }

        sendingDraft.current = null
        if (!replyId.current && !inputStore.getState().input) setInput(pendingQuestion.current)
        const problem = classifyChatError(err)
        if (problem.kind === 'session_expired') setExpired(true)
        else if (problem.kind === 'rate_limit' || problem.kind === 'paused') {
          setLimit(problem)
          const givenBack = !replyId.current && inputStore.getState().input
          setMessages(prev => {
            const last = prev.at(-1)
            const sent = last?.role === 'user' && last.parts.every(part => part.type === 'text')
            return sent && messageText(last) === givenBack ? prev.slice(0, -1) : prev
          })
        } else {
          setErrorMessage(navigator.onLine ? 'couldn’t send' : 'you’re offline')
        }
      },
    })

  const latest = messages.at(-1)
  const hasStreamingText =
    status === 'streaming' && latest?.role === 'assistant' && !!messageText(latest).trim()
  if (throttleText !== hasStreamingText) setThrottleText(hasStreamingText)

  const showFullChat = fullChatRequested || (initialMessages.length > 0 && messages.length > 0)

  useEffect(() => {
    messagesRef.current = messages
  }, [messages])
  const getRecentMessages = useCallback(
    () => toConversationHistory(messagesRef.current).slice(-6),
    []
  )

  useEffect(() => {
    setShowFullChat(initialMessages.length > 0)
  }, [initialMessages.length, setShowFullChat])

  const submitPending = useRef((question: string) => setInput(question))
  const guest = useGuestSession({
    isGuest,
    shared,
    resolvedChatId,
    uiMessages: messages,
    inputStore,
    setUiMessages: setMessages,
    setShowFullChat,
    onSendPendingQuestion: question => void submitPending.current(question),
  })
  useLayoutEffect(() => {
    guestRef.current = guest
  }, [guest])
  const streaming = status === 'submitted' || status === 'streaming'
  const resumeId =
    !isGuest &&
    !latest?.metadata?.sharedHistory &&
    !streaming &&
    latest?.role === 'assistant' &&
    (latest.metadata?.status === 'generating' || latest.metadata?.status === 'stopping')
      ? latest.id
      : null
  const isLoading = streaming || !!resumeId
  const untouched = shared && !!latest?.metadata?.sharedHistory
  const online = useOnline()
  useEffect(() => {
    if (!resumeId) return
    let cancelled = false
    let timer: number
    async function refresh() {
      const page = await fetchPersistedChatMessages(resolvedChatId).catch(() => null)
      if (cancelled) return
      if (page) {
        const reply = page.at(-1)
        if (
          reply?.id !== resumeId ||
          !['generating', 'stopping'].includes(String(reply.metadata?.status))
        ) {
          setMessages(page)
          return
        }
      }
      timer = window.setTimeout(refresh, 1200)
    }
    timer = window.setTimeout(refresh, 600)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [resumeId, resolvedChatId, setMessages])
  const queryClient = useQueryClient()
  const leaving = useRef(() => {})
  useLayoutEffect(() => {
    leaving.current = () => {
      if (!persisted) return
      const { queryKey } = chatQuery(resolvedChatId)
      if (isLoading || shared || errorMessage) queryClient.removeQueries({ queryKey })
      else
        queryClient.setQueryData(queryKey, {
          title: currentChatTitle,
          messages,
          hasMore: hasEarlierMessages,
        })
    }
  })
  useEffect(() => () => leaving.current(), [])
  const adopted = useRef(initialMessages)
  useEffect(() => {
    if (!own || !initialMessages.length || adopted.current === initialMessages || isLoading) return
    adopted.current = initialMessages
    setMessages(initialMessages)
  }, [own, initialMessages, isLoading, setMessages])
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
    let still: ReturnType<typeof setTimeout>
    const atBottom = () => view.scrollHeight - view.clientHeight - view.scrollTop <= 24
    const check = () => setIsAtBottom(atBottom())
    const scrolled = () => {
      check()
      if (atBottom()) readingAt.delete(resolvedChatId)
      else readingAt.set(resolvedChatId, view.scrollTop)
      setScrolling(true)
      clearTimeout(still)
      still = setTimeout(() => setScrolling(false), 1500)
    }
    const observer = new ResizeObserver(check)
    observer.observe(view)
    observer.observe(content)
    view.addEventListener('scroll', scrolled, { passive: true })
    return () => {
      observer.disconnect()
      clearTimeout(still)
      view.removeEventListener('scroll', scrolled)
    }
  }, [showFullChat, resolvedChatId])
  const anchorQuestion =
    revision > 0 ||
    lastQuestion?.id !== initialMessages.findLast(m => m.role === 'user')?.id ||
    initialMessages.at(-1)?.metadata?.status === 'generating'
  useLayoutEffect(() => {
    const content = contentRef.current
    const view = content?.parentElement
    if (!content || !view) return
    const turn = content.querySelector('[data-latest]')
    if (turn && anchorQuestion)
      view.scrollBy(0, turn.getBoundingClientRect().top - view.getBoundingClientRect().top - 16)
    else if (!untouched) {
      const place = readingAt.get(resolvedChatId)
      if (place === undefined) jumpToBottom(view)
      else view.scrollTop = place
    }
  }, [showFullChat, lastQuestion?.id, revision, anchorQuestion, untouched, resolvedChatId])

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

  const composerFrom = useRef<DOMRect | null>(null)
  useLayoutEffect(() => {
    glide(document.querySelector('.chat-form .space-composer'), composerFrom.current, 380)
    composerFrom.current = null
  }, [showFullChat])

  const submitQuestion = useCallback(
    async (suggestion?: string) => {
      const trimmed = suggestion ?? inputStore.getState().input.trim()
      if (isLoading || expired || (!trimmed && !quotedText && !files.length)) return
      const clearDraft = () => {
        if (suggestion !== undefined) return
        if (!isGuest) sendingDraft.current = draftKey
        setInput('')
      }
      if (!isGuest && errorMessage && latest?.role === 'user') {
        setErrorMessage(null)
        clearDraft()
        if (trimmed === messageText(latest)) await regenerate()
        else await sendMessage({ messageId: latest.id, text: trimmed })
        return
      }
      if (!suggestion && files.some(file => !file.url)) return
      if (isGuest) {
        if (guestLimitReached || isLoading) return
        if (
          guest.error &&
          trimmed === guestTurn.current.prompt &&
          latest?.role === 'assistant' &&
          messages.length > guestTurn.current.start
        ) {
          guest.clearGuestError()
          clearDraft()
          await regenerate()
          return
        }
        guest.clearGuestError()
        guestTurn.current = { prompt: trimmed, start: messages.length }
      }

      setPromptHistory(prev => (!trimmed || prev.at(-1) === trimmed ? prev : [...prev, trimmed]))

      setShowFollowUpSuggestions(false)
      setLastUserMessage(trimmed)

      if (!showFullChat) {
        composerFrom.current =
          document.querySelector('.home-composer')?.getBoundingClientRect() ?? null
        setShowFullChat(true)
        setIsFirstMessageInNewChat(true)
      }
      setErrorMessage(null)
      setLimit(null)

      try {
        clearDraft()
        if (suggestion !== undefined) {
          await sendMessage({ text: trimmed })
        } else {
          const parts = buildUserMessageParts(
            trimmed,
            files.flatMap(({ url, name, contentType }) =>
              url ? [{ url, name, contentType }] : []
            ),
            quotedText
          )
          clearFiles()
          setQuotedText(null)
          await sendMessage({ role: 'user', parts })
        }
      } catch (err) {
        sendingDraft.current = null
        if (!replyId.current && !inputStore.getState().input) setInput(trimmed)
        console.error('Error submitting message:', err)
        if (isGuest) {
          guest.handleGuestError(err)
        } else {
          setErrorMessage('Failed to send message. Please try again.')
        }
      }
    },
    [
      inputStore,
      draftKey,
      setInput,
      quotedText,
      setShowFullChat,
      showFullChat,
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
      files,
      clearFiles,
      setLimit,
    ]
  )

  useLayoutEffect(() => {
    submitPending.current = question => void submitQuestion(question)
  })

  const handleFormSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    void submitQuestion()
  }

  const newChat = () => {
    if (shared) return go('/')
    if (isGuest) guest.resetGuestConversation()
    else if (window.location.pathname !== '/') return go('/')
    else {
      setMessages([])
      setPersisted(false)
      setResolvedChatId(generateUUID())
    }
    resetChatStore()
    setInput('')
    clearFiles()
    setQuotedText(null)
    setErrorMessage(null)
    setShowFollowUpSuggestions(false)
    setLimit(null)
    setIsFirstMessageInNewChat(true)
  }

  useEffect(() => {
    const reset = (event: Event) => {
      event.preventDefault()
      newChat()
    }
    window.addEventListener('startChat', reset)
    return () => window.removeEventListener('startChat', reset)
  })

  const createCanvasFromMessage = useCallback(
    (_content: string) => {
      go('/hub')
    },
    [go]
  )

  const handleLoginClick = useCallback(() => {
    if (isGuest) {
      router.push('/login')
      return
    }
    setLinkOpen(true)
  }, [isGuest, router])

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
  const [earlierMessages, setEarlierMessages] = useState<AppUIMessage[]>([])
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

  const transcriptMessages = useMemo(
    () => prependEarlierMessages(earlierMessages, messages).filter(isTranscriptMessage),
    [earlierMessages, messages]
  )
  const conversationHistory = useMemo(() => toConversationHistory(messages), [messages])
  const vtopCalls = transcriptMessages
    .flatMap(message => message.parts)
    .flatMap(part => {
      if (!isToolUIPart(part) || !isRecord(part.output) || !part.output.taskId) return []
      return part.output.taskId + '=' + part.toolCallId
    })
    .join(' ')

  const handleQuote = useCallback((text: string) => {
    setQuotedText(text)
    const textarea = document.querySelector<HTMLTextAreaElement>(
      'textarea[aria-label="Message input"]'
    )
    textarea?.focus()
  }, [])

  const signInButton = isGuest && !guestLimitReached && (
    <Button
      onClick={() => guest.signIn()}
      className="ml-auto min-h-10 rounded-xl px-4 !bg-primary !text-primary-foreground"
    >
      sign in
    </Button>
  )
  const importNotice = !isGuest && guest.importFailed && (
    <div role="alert" className="text-center text-sm">
      chat saved on this device.{' '}
      <button className="underline" onClick={guest.retryImport}>
        retry import
      </button>
    </div>
  )
  const stopReply = () => {
    const id = resumeId ?? replyId.current
    if (id) void requestStop(id)
    else queuedStop.current = true
  }

  const revise = useCallback(
    (message: AppUIMessage, text?: string) => {
      setShowFollowUpSuggestions(false)
      setErrorMessage(null)
      setLimit(null)
      setRevision(count => count + 1)
      if (text !== undefined) {
        const parts = [
          ...message.parts.filter(part => part.type === 'file'),
          { type: 'text' as const, text },
        ]
        setLastUserMessage(text)
        void sendMessage({ messageId: message.id, parts }, { body: { replaceFrom: message.id } })
      } else {
        const retry =
          message.metadata?.retryable === true && message.id === messagesRef.current.at(-1)?.id
        void regenerate({ messageId: message.id, body: retry ? {} : { replaceFrom: message.id } })
      }
    },
    [sendMessage, regenerate, setLastUserMessage, setLimit]
  )

  const composer = expired ? (
    <button
      className="mx-auto block min-h-11 text-primary"
      onClick={() => {
        try {
          sessionStorage.setItem('prefilled-query', pendingQuestion.current)
        } catch {}
        window.location.assign('/login')
      }}
    >
      sign in again to retry
    </button>
  ) : guestLimitReached ? (
    <div className="mx-auto max-w-3xl px-4 py-3 text-center">
      <p className="pb-3 text-sm text-muted-foreground">
        that’s all the messages for today. sign in to keep this chat going
        {guest.quota?.resetAt ? `, or come back after ${soonLabel(guest.quota.resetAt)}` : ''}.
      </p>
      <Button className="min-h-11 w-full rounded-xl" onClick={() => guest.signIn()}>
        sign in to continue
      </Button>
    </div>
  ) : (
    <>
      {!isGuest && errorMessage && (
        <div role="alert" className="flex items-center justify-center gap-3 text-sm">
          {errorMessage}
          <button className="min-h-11 text-primary" onClick={() => void submitQuestion()}>
            retry
          </button>
        </div>
      )}
      {isGuest && guest.error && (
        <div role="alert" className="flex items-center justify-center gap-3 text-sm">
          {guest.error}
          <button
            type="button"
            className="min-h-11 underline"
            onClick={() =>
              void submitQuestion(
                inputStore.getState().input.trim() ? undefined : guestTurn.current.prompt
              )
            }
          >
            try again
          </button>
          <button type="button" className="min-h-11" onClick={guest.clearGuestError}>
            dismiss
          </button>
        </div>
      )}
      <MultimodalInput
        inChat={showFullChat}
        inputId={inputId}
        inputStore={inputStore}
        handleSubmit={handleFormSubmit}
        isLoading={isLoading}
        promptHistory={promptHistory}
        placeholder="ask anything..."
        stop={isGuest ? stop : stopReply}
        getRecentMessages={getRecentMessages}
        files={files}
        onSelectFiles={canAttach ? addFiles : undefined}
        onRemoveFile={removeFile}
        showAttachments={canAttach}
        allowAttachments={canAttach}
        thinkHarder={thinkHarder}
        onThinkHarderChange={flags.thinkHarder ? setThinkHarder : undefined}
        isSignedIn={!isGuest}
        quotedText={quotedText}
        onClearQuote={handleClearQuote}
        onInteract={isGuest ? guest.markComposerIntent : undefined}
      />
      {isGuest && guest.sitekey && (
        <GuestTurnstile sitekey={guest.sitekey} onToken={guest.onToken} onAsk={guest.onAsk} />
      )}
      {isGuest && !isLoading && guest.quota && guest.quota.remaining <= 3 && (
        <p className="text-center text-sm text-muted-foreground py-1">
          {guest.quota.remaining} {guest.quota.remaining === 1 ? 'message' : 'messages'} left
        </p>
      )}
    </>
  )

  return (
    <>
      <VTOPProvider
        calls={vtopCalls}
        output={
          isGuest || untouched
            ? undefined
            : (tool, toolCallId, output) => {
                const replacesPrompt = (value: unknown) =>
                  isRecord(value) &&
                  value.taskId === output.taskId &&
                  ['link', 'working'].includes(String(value.status)) &&
                  output.status !== value.status
                const dropPrompt = (message: AppUIMessage) =>
                  output.status !== 'cancelled' &&
                  messageTools(message).some(
                    call => call.toolCallId === toolCallId && replacesPrompt(call.result)
                  )
                    ? { ...message, parts: message.parts.filter(part => part.type !== 'text') }
                    : message
                const isThisCall = (part: AppUIMessage['parts'][number]) =>
                  isToolUIPart(part) && part.toolCallId === toolCallId
                setMessages(current => current.map(dropPrompt))
                void addToolOutput({ tool, toolCallId, output })
                if (earlierMessages.length)
                  setEarlierMessages(current =>
                    current.map(message =>
                      message.parts.some(isThisCall)
                        ? {
                            ...message,
                            parts: dropPrompt(message).parts.map(part =>
                              isThisCall(part) ? ({ ...part, output } as typeof part) : part
                            ),
                          }
                        : message
                    )
                  )
                if (latest?.parts.some(isThisCall)) setShowFollowUpSuggestions(false)
              }
        }
      >
        <VTOPCredentialsDialog
          isOpen={linkOpen}
          onClose={() => setLinkOpen(false)}
          onSubmit={() => setLinkOpen(false)}
        />
        <Page>
          {!showFullChat ? (
            <>
              <PageBar>{signInButton}</PageBar>
              {importNotice}
              <div className="home-stage" data-guest={isGuest || undefined}>
                {isGuest ? (
                  <h1 className="rise whitespace-nowrap text-center text-[clamp(1.5rem,7.75vw,3rem)] font-light tracking-tight">
                    the everything assistant
                  </h1>
                ) : (
                  <Greeting name={session?.user?.name} />
                )}
                <div className="w-full max-w-3xl">{composer}</div>

                {!(isGuest && (guestLimitReached || isLoading)) && (
                  <HomeSuggestions questions={homeQuestions} onPick={submitQuestion} />
                )}
                {isGuest && (
                  <div className="campus-foot">
                    <CampusTower />
                  </div>
                )}
              </div>
            </>
          ) : (
            <>
              <PageBar
                title={
                  isGuest || shared ? (
                    isGuest && !shared ? (
                      'guest chat'
                    ) : (
                      currentChatTitle
                    )
                  ) : (
                    <>
                      <h1 className="max-[760px]:hidden" title={currentChatTitle}>
                        {currentChatTitle}
                      </h1>
                      <Popover open={titleOpen} onOpenChange={setTitleOpen}>
                        <PopoverTrigger
                          className="chat-name"
                          aria-label={'options for ' + currentChatTitle}
                        >
                          <span className="truncate">{currentChatTitle}</span>
                          <ChevronDown size={15} className="shrink-0 text-muted-foreground" />
                        </PopoverTrigger>
                        <PopoverContent
                          className="z-[70] w-44 rounded-2xl p-2 shadow-float"
                          align="start"
                        >
                          <button
                            className="history-action disabled:opacity-40"
                            disabled={!persisted || isLoading}
                            onClick={() => {
                              setTitleOpen(false)
                              setShareOpen(true)
                            }}
                          >
                            <Share size={16} />
                            share
                          </button>
                          {canInstall && !isInstalled && (
                            <button className="history-action" onClick={handleInstallClick}>
                              <Download size={16} />
                              install app
                            </button>
                          )}
                        </PopoverContent>
                      </Popover>
                    </>
                  )
                }
                onNewChat={guestLimitReached ? undefined : newChat}
                busy={isGuest && isLoading}
              >
                {!isGuest && <PdfDockButton />}
                {canInstall && !isInstalled && (
                  <button
                    className="desktop-control"
                    aria-label="install app"
                    onClick={handleInstallClick}
                  >
                    <Download size={18} />
                  </button>
                )}
                {signInButton}
                {!isGuest && !shared && (
                  <button
                    className="desktop-control"
                    aria-label="share chat"
                    onPointerEnter={() => void loadShare().catch(() => {})}
                    onClick={() => setShareOpen(true)}
                    disabled={!persisted || isLoading}
                  >
                    <Share size={18} />
                  </button>
                )}
              </PageBar>
              <div className="chat-scroll" role="region" aria-label="conversation" tabIndex={0}>
                <div
                  className="chat-thread"
                  data-anchor={anchorQuestion || undefined}
                  ref={contentRef}
                >
                  <SelectionMenu containerRef={contentRef} onQuote={handleQuote} />
                  {importNotice}
                  <VirtualizedMessages
                    messages={transcriptMessages}
                    chatId={resolvedChatId}
                    isLoading={isLoading}
                    isGuest={isGuest}
                    onGuestSignInForQuestion={
                      isGuest && !guestLimitReached ? guest.signIn : undefined
                    }
                    onCreateCanvas={createCanvasFromMessage}
                    onLoginClick={handleLoginClick}
                    onPlacementSearch={handlePlacementSearch}
                    showFollowUpSuggestions={
                      !isGuest &&
                      showFollowUpSuggestions &&
                      userPreferences.followUpSuggestions !== false
                    }
                    lastAssistantMessage={lastAssistantMessage}
                    lastUserMessage={lastUserMessage}
                    conversationHistory={conversationHistory}
                    onSuggestionClick={submitQuestion}
                    onRevise={isGuest || isLoading || expired ? undefined : revise}
                    firstEditableId={messages[0]?.id}
                    working={
                      isLoading && !online
                        ? 'offline, waiting for a connection'
                        : resumeId
                          ? 'catching up'
                          : isLoading && !hasStreamingText
                            ? 'thinking'
                            : undefined
                    }
                    hasEarlier={hasMoreEarlier}
                    loadingEarlier={loadingEarlier}
                    onLoadEarlier={loadEarlierMessages}
                  />
                </div>
              </div>
              <div className="chat-compose">
                {!isAtBottom && (
                  <button
                    className="chat-latest"
                    data-still={!scrolling || undefined}
                    onClick={scrollToBottom}
                    aria-label="scroll to latest message"
                  >
                    <ChevronDown size={20} />
                  </button>
                )}
                {composer}
              </div>
            </>
          )}
        </Page>
      </VTOPProvider>
      {limit && <LimitSheet limit={limit} close={() => setLimit(null)} />}
      {shareOpen && (
        <ShareModal
          onOpenChange={setShareOpen}
          chatId={shareableChatId ?? resolvedChatId}
          title={currentChatTitle}
        />
      )}
    </>
  )
}

export const ChatInterface = memo(
  ({
    initialMessages = [],
    hasEarlierMessages,
    chatId,
    shareId,
    chatTitle,
    homeQuestions,
    own,
  }: ChatInterfaceProps) => {
    return (
      <PureChatInterfaceComponent
        initialMessages={initialMessages}
        hasEarlierMessages={hasEarlierMessages}
        chatId={chatId}
        shareId={shareId}
        chatTitle={chatTitle}
        homeQuestions={homeQuestions}
        own={own}
      />
    )
  },
  (prevProps, nextProps) => {
    if (nextProps.own && prevProps.initialMessages !== nextProps.initialMessages) return false
    return (
      prevProps.chatId === nextProps.chatId &&
      prevProps.shareId === nextProps.shareId &&
      prevProps.hasEarlierMessages === nextProps.hasEarlierMessages &&
      prevProps.chatTitle === nextProps.chatTitle &&
      prevProps.initialMessages?.length === nextProps.initialMessages?.length &&
      (prevProps.initialMessages?.every(
        (msg, index) => msg.id === nextProps.initialMessages?.[index]?.id
      ) ??
        true)
    )
  }
)
