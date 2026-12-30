import {
  createUIMessageStream,
  createUIMessageStreamResponse,
  generateId,
  isStepCount,
  consumeStream,
  streamText,
  type ModelMessage,
  type SystemModelMessage,
  type ToolSet,
} from 'ai'
import { cookies } from 'next/headers'
import { defaultProviderOptions, languageModel, openai } from '@/lib/ai'
import { parseChatRequestPayload } from '@/app/api/chat/lib/request'
import { toToolSet } from '@/app/api/chat/lib/tool-helpers'
import { uiMessagesToLegacyMessages } from '@/lib/ai-message-conversion'
import { buildSystemPrompt } from '@/app/api/chat/lib/prompt'
import { createBackgroundTasks } from '@/app/api/chat/lib/background'
import { getModelConfig } from '@/lib/model-registry'
import { createVITTools } from '@/lib/tools'
import { saveTokenUsage } from '@/lib/db'
import { normalizeTokenUsage } from '@/lib/token-usage'
import { enforceUserRateLimit, UserRateLimitError } from '@/lib/user-rate-limiter'
import { getAccessStore } from '@/lib/access-store'
import { detectHostingPlatform, getClientIp } from '@/lib/client-ip'
import {
  createGuestId,
  signGuestId,
  verifyGuestCookie,
  GUEST_PROOF_TTL_SECONDS,
  signGuestProof,
  verifyGuestProof,
} from '@/lib/guest-identity'
import {
  guestPolicyStore,
  loadGuestPolicyConfig,
  readGuestQuotaStatus,
  reserveGuestQuota,
  reserveGuestSearch,
} from '@/lib/guest-policy'
import { verifyTurnstileToken } from '@/lib/guest-turnstile'
import { detectPersonalVtopIntent } from '@/lib/guest-personal'

const GUEST_TOOLS: ReadonlySet<string> = new Set([
  'getMessMenu',
  'getCourseInfo',
  'searchCourseCatalog',
  'lookupCourseCode',
  'getFacultyInfo',
  'getSyllabus',
  'getCampusInfo',
  'findPastPapers',
])

/** Only the most recent turns reach the model (bounds cost of long shared histories). */
const GUEST_MAX_HISTORY_MESSAGES = 12
const GUEST_MAX_MESSAGE_CHARS = 16_000

const GUEST_COOKIE = 'tea_guest'
const PROOF_COOKIE = 'tea_guest_proof'
const cookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax',
  path: '/',
} as const

function quotaHeaders(
  status: { limit: number; remaining: number; resetAt: number },
  verified: boolean
) {
  return {
    'Cache-Control': 'private, no-store',
    'X-Guest-Mode': 'true',
    'X-Guest-Message-Limit': String(status.limit),
    'X-Guest-Limit': String(status.limit),
    'X-Guest-Remaining': String(status.remaining),
    'X-Guest-Reset-At': String(status.resetAt),
    'X-Guest-Verified': verified ? '1' : '0',
  }
}

export async function GET() {
  const secret = process.env.NEXTAUTH_SECRET
  const store = guestPolicyStore(getAccessStore())
  if (!secret || !store) return Response.json({ error: 'UNAVAILABLE' }, { status: 503 })
  const jar = await cookies()
  const id = verifyGuestCookie(jar.get(GUEST_COOKIE)?.value, secret)
  const status = await readGuestQuotaStatus(store, id, loadGuestPolicyConfig())
  const verified =
    !process.env.TURNSTILE_SECRET_KEY?.trim() ||
    Boolean(id && verifyGuestProof(jar.get(PROOF_COOKIE)?.value, id, secret))
  return Response.json({ ...status, verified }, { headers: quotaHeaders(status, verified) })
}

export async function POST(req: Request) {
  const secret = process.env.NEXTAUTH_SECRET
  const store = guestPolicyStore(getAccessStore())
  if (!secret || !store) return Response.json({ error: 'UNAVAILABLE' }, { status: 503 })
  const background = createBackgroundTasks()
  const config = loadGuestPolicyConfig()
  let refundMessage: (() => Promise<void>) | undefined
  let refundSearch: (() => Promise<void>) | undefined
  const releaseUnused = () => Promise.all([refundMessage?.(), refundSearch?.()])

  try {
    const rawPayload = await req.json().catch(() => null)
    // Client `system` messages are already stripped by the parser.
    const payload = parseChatRequestPayload(rawPayload)

    if (!payload) {
      return new Response('Invalid request body', { status: 400 })
    }

    const guestChatId =
      typeof payload.id === 'string' && payload.id.trim().length > 0
        ? payload.id.trim().slice(0, 128)
        : generateId()

    const uiMessages = payload.messages ?? []
    const legacyMessages = uiMessagesToLegacyMessages(uiMessages)

    const messages: ModelMessage[] = []
    for (const m of legacyMessages.slice(-GUEST_MAX_HISTORY_MESSAGES)) {
      const content = (m.content ?? '').trim().slice(0, GUEST_MAX_MESSAGE_CHARS)
      if (!content || m.role === 'system') continue
      messages.push({ role: m.role, content })
    }

    const question = messages.at(-1)
    if (question?.role !== 'user' || typeof question.content !== 'string') {
      return Response.json({ error: 'EMPTY' }, { status: 400 })
    }

    const jar = await cookies()
    const id = verifyGuestCookie(jar.get(GUEST_COOKIE)?.value, secret)
    const guestId = id ?? createGuestId()
    if (!id) {
      jar.set(GUEST_COOKIE, signGuestId(guestId, secret), { ...cookieOptions, maxAge: 30 * 86400 })
    }
    const guestUserId = `guest:${guestId}`
    const ip = getClientIp(req.headers, detectHostingPlatform())
    const turnstile = process.env.TURNSTILE_SECRET_KEY?.trim()
    if (turnstile && !verifyGuestProof(jar.get(PROOF_COOKIE)?.value, guestId, secret)) {
      if (!(await verifyTurnstileToken(turnstile, req.headers.get('x-turnstile-token'), ip))) {
        return Response.json({ error: 'TURNSTILE_REQUIRED' }, { status: 403 })
      }
      jar.set(PROOF_COOKIE, signGuestProof(guestId, secret), {
        ...cookieOptions,
        maxAge: GUEST_PROOF_TTL_SECONDS,
      })
    }

    const personal = detectPersonalVtopIntent(question.content)
    if (personal) {
      const status = await readGuestQuotaStatus(store, guestId, config)
      const messageId = generateId()
      return createUIMessageStreamResponse({
        headers: { ...quotaHeaders(status, true), 'X-Chat-Id': guestChatId },
        stream: createUIMessageStream({
          execute({ writer }) {
            writer.write({
              type: 'start',
              messageId,
              messageMetadata: { guestQuestion: question.content },
            })
            writer.write({ type: 'text-start', id: messageId })
            writer.write({ type: 'text-delta', id: messageId, delta: personal })
            writer.write({ type: 'text-end', id: messageId })
            writer.write({ type: 'finish', finishReason: 'stop' })
          },
        }),
      })
    }

    await enforceUserRateLimit(guestUserId)
    const quota = await reserveGuestQuota(store, guestId, ip, config)
    const headers = { ...quotaHeaders(quota.status, true), 'X-Chat-Id': guestChatId }
    if (!quota.allowed) {
      return Response.json(
        { error: 'GUEST_LIMIT', reason: quota.reason, ...quota.status },
        { status: 403, headers }
      )
    }
    refundMessage = quota.refund
    const search = await reserveGuestSearch(store, guestId, config)
    if (search.allowed) refundSearch = search.refund

    const { systemMessages } = buildSystemPrompt({
      memoryContext: '',
      isMemoryEnabled: false,
      sessionUser: { isGuest: true },
      channel: 'guest',
    })

    const guestGuidance = [
      'Answer public campus questions fully. Use findPastPapers for exams and searchCourseCatalog for course codes.',
      search.allowed
        ? 'For this turn web_search is enabled. Use it at most once for current information.'
        : 'Web search is unavailable. Flag dates needing verification.',
      'Personal records require signing in and linking VTOP.',
    ].join(' ')

    const instructions: SystemModelMessage[] = [
      ...systemMessages,
      { role: 'system', content: guestGuidance },
    ]

    const usageContext = {
      userId: guestUserId,
      chatId: guestChatId,
      model: getModelConfig('chat').modelId,
    }

    const allTools = toToolSet(
      createVITTools(guestUserId, { channel: 'guest', sessionUser: { isGuest: true } })
    )
    const tools: ToolSet = Object.fromEntries(
      Object.entries(allTools).filter(([name]) => GUEST_TOOLS.has(name))
    )

    if (search.allowed) tools.web_search = openai.tools.webSearch({ searchContextSize: 'low' })

    let finalStepUsageSaved: Promise<boolean> = Promise.resolve(false)
    const result = streamText({
      model: languageModel('chat'),
      instructions,
      messages,
      tools,
      maxRetries: 0,
      maxOutputTokens: config.maxOutputTokens,
      stopWhen: isStepCount(5),
      providerOptions: {
        openai: {
          ...defaultProviderOptions.openai,
          store: false,
          maxToolCalls: 1,
        },
      },
      prepareStep: () =>
        !refundSearch
          ? { activeTools: Object.keys(tools).filter(name => name !== 'web_search') }
          : {},
      onError: ({ error }) => console.error('Guest chat streaming error:', error),
      onStepEnd: ({ finishReason, usage, stepNumber, toolCalls }) => {
        if (toolCalls.some(call => call.toolName === 'web_search')) refundSearch = undefined
        const saved = saveTokenUsage({
          ...usageContext,
          ...normalizeTokenUsage(usage),
          stepIndex: stepNumber,
          meta: { finishReason, channel: 'guest' },
        }).then(
          () => true,
          (e: unknown) => {
            console.warn('Failed to persist guest step usage:', e)
            return false
          }
        )
        background.track('save guest step usage', saved)
        if (finishReason === 'stop') {
          finalStepUsageSaved = saved
        }
      },
      onEnd: ({ usage }) => {
        background.track(
          'save guest final usage',
          finalStepUsageSaved.then(saved => {
            if (saved) return
            return saveTokenUsage({
              ...usageContext,
              ...normalizeTokenUsage(usage),
              meta: { type: 'final', channel: 'guest' },
            })
          })
        )
      },
    })

    const stream = createUIMessageStream({
      async execute({ writer }) {
        try {
          for await (const part of result.toUIMessageStream({ generateMessageId: generateId })) {
            if (part.type === 'text-delta' && part.delta.trim()) refundMessage = undefined
            if (part.type === 'error' || (part.type === 'finish' && refundMessage)) {
              throw new Error('Guest answer failed')
            }
            writer.write(part)
          }
        } finally {
          await releaseUnused()
        }
      },
      onError: () => 'could not answer',
    })
    return createUIMessageStreamResponse({ headers, stream, consumeSseStream: consumeStream })
  } catch (error) {
    await releaseUnused()
    console.error('Guest chat error:', error)
    if (error instanceof UserRateLimitError) {
      return Response.json(
        { error: 'RATE_LIMIT_EXCEEDED', type: 'user_rate_limit' },
        { status: 429 }
      )
    }
    return Response.json({ error: 'SERVER_ERROR' }, { status: 500 })
  }
}
