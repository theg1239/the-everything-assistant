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
import { getRedis } from '@/lib/redis'
import {
  createGuestId,
  detectHostingPlatform,
  getClientIp,
  signGuestId,
  verifyGuestCookie,
} from '@/lib/guest-quota'
import {
  buildGuestLimitBody,
  buildGuestQuotaHeaders,
  canGuestUseWebSearch,
  createMemoryGuestPolicyStore,
  createRedisGuestPolicyStore,
  loadGuestPolicyConfig,
  readGuestQuotaStatus,
  recordGuestWebSearchUse,
  refundGuestQuota,
  reserveGuestQuota,
  type GuestPolicyStore,
  type GuestQuotaReservation,
} from '@/lib/guest-policy'
import {
  GUEST_PROOF_COOKIE,
  GUEST_PROOF_TTL_SECONDS,
  loadTurnstileConfig,
  signGuestProof,
  verifyGuestProof,
  verifyTurnstileToken,
} from '@/lib/guest-turnstile'
import { detectPersonalVtopIntent } from '@/lib/guest-personal'

/**
 * Tools guests may use: read-only lookups over public/campus data plus bounded
 * OpenAI web search (attached below when the guest's daily web-search budget allows).
 * Excluded: personal VTOP data, memory writes, feedback/KB GitHub issues, and
 * arbitrary URL extraction.
 */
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
const GUEST_COOKIE_MAX_AGE = 60 * 60 * 24 * 30

const GENERIC_ERROR = 'something went wrong. please try again.'

const jsonResponse = (body: unknown, status: number, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...headers },
  })

let devPolicyStore: GuestPolicyStore | null = null

/**
 * Acquires the backing `GuestPolicyStore`. Swapping Redis for a Cloudflare
 * Durable Object only requires changing this function.
 */
function getGuestPolicyStore(): GuestPolicyStore | null {
  const redis = getRedis()
  if (redis) return createRedisGuestPolicyStore(redis)
  if (process.env.NODE_ENV !== 'production') {
    devPolicyStore ??= createMemoryGuestPolicyStore()
    return devPolicyStore
  }
  return null
}

function extractTurnstileToken(req: Request, rawPayload: unknown): string | null {
  const headerToken = req.headers.get('x-turnstile-token')?.trim()
  if (headerToken) return headerToken
  if (
    typeof rawPayload === 'object' &&
    rawPayload !== null &&
    'turnstileToken' in rawPayload &&
    typeof (rawPayload as { turnstileToken?: unknown }).turnstileToken === 'string'
  ) {
    const bodyToken = (rawPayload as { turnstileToken: string }).turnstileToken.trim()
    if (bodyToken) return bodyToken
  }
  return null
}

/**
 * Read-only guest status check (no quota or model spend). Lets a returning guest
 * discover whether their 24-hour window has reset or whether their short-lived
 * Turnstile proof cookie is still valid.
 */
export async function GET() {
  const secret = process.env.NEXTAUTH_SECRET
  const policyStore = getGuestPolicyStore()
  const turnstileConfig = loadTurnstileConfig()
  const policyConfig = loadGuestPolicyConfig()

  if (!secret || !policyStore || !turnstileConfig.secretKey) {
    return jsonResponse(
      { error: 'UNAVAILABLE', message: 'guest mode is temporarily unavailable.' },
      503
    )
  }

  const cookieStore = await cookies()
  const guestId = await verifyGuestCookie(cookieStore.get(GUEST_COOKIE)?.value, secret)
  if (!guestId) {
    const freshStatus = {
      limit: policyConfig.perGuestLimit,
      used: 0,
      remaining: policyConfig.perGuestLimit,
      resetAt: 0,
    }
    return jsonResponse(
      { ...freshStatus, verified: false },
      200,
      buildGuestQuotaHeaders(freshStatus, { 'X-Guest-Verified': '0' })
    )
  }

  const [status, verified] = await Promise.all([
    readGuestQuotaStatus(policyStore, guestId, policyConfig),
    verifyGuestProof(cookieStore.get(GUEST_PROOF_COOKIE)?.value, guestId, secret),
  ])

  return jsonResponse(
    { ...status, verified },
    200,
    buildGuestQuotaHeaders(status, { 'X-Guest-Verified': verified ? '1' : '0' })
  )
}

export async function POST(req: Request) {
  const background = createBackgroundTasks()
  const policyStore = getGuestPolicyStore()
  let reservation: GuestQuotaReservation | null = null

  try {
    const secret = process.env.NEXTAUTH_SECRET
    const turnstileConfig = loadTurnstileConfig()
    const policyConfig = loadGuestPolicyConfig()

    if (!secret || !policyStore || !turnstileConfig.secretKey) {
      console.error(
        'Guest chat disabled: NEXTAUTH_SECRET, quota store, or TURNSTILE_SECRET_KEY is not configured'
      )
      return jsonResponse(
        {
          error: 'UNAVAILABLE',
          message: 'guest mode is temporarily unavailable. sign in with google to continue.',
        },
        503
      )
    }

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

    if (messages.length === 0) {
      return jsonResponse(
        {
          error: 'EMPTY',
          message: 'ask a question to start the guest chat.',
        },
        400
      )
    }

    // Guest identity: signed httpOnly cookie, or a fresh one.
    const cookieStore = await cookies()
    let guestId = await verifyGuestCookie(cookieStore.get(GUEST_COOKIE)?.value, secret)
    if (!guestId) {
      guestId = createGuestId()
      cookieStore.set(GUEST_COOKIE, await signGuestId(guestId, secret), {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        path: '/',
        maxAge: GUEST_COOKIE_MAX_AGE,
      })
    }
    const guestUserId = `guest:${guestId}`
    const clientIp = getClientIp(req.headers, detectHostingPlatform())

    // 1. Bot protection BEFORE any quota or model spend.
    // Either a valid short-lived signed proof cookie bound to this guestId, or a fresh Turnstile token.
    const hasValidProof = await verifyGuestProof(
      cookieStore.get(GUEST_PROOF_COOKIE)?.value,
      guestId,
      secret
    )
    if (!hasValidProof) {
      const turnstileToken = extractTurnstileToken(req, rawPayload)
      const verification = await verifyTurnstileToken({
        token: turnstileToken,
        remoteIp: clientIp,
        config: turnstileConfig,
      })
      if (!verification.ok) {
        if (verification.reason === 'missing_secret') {
          return jsonResponse(
            {
              error: 'UNAVAILABLE',
              message: 'guest mode is temporarily unavailable. sign in with google to continue.',
            },
            503
          )
        }
        return jsonResponse(
          {
            error: 'TURNSTILE_REQUIRED',
            message: 'quick browser check needed before sending — try again.',
          },
          403
        )
      }

      const proof = await signGuestProof(guestId, secret)
      cookieStore.set(GUEST_PROOF_COOKIE, proof.token, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        path: '/',
        maxAge: GUEST_PROOF_TTL_SECONDS,
      })
    }

    // 2. Personal VTOP questions: answer briefly with what signing in shows + inline Google CTA,
    // without spending a guest quota message or calling the LLM.
    const latestUserMessage = [...messages].reverse().find(m => m.role === 'user')
    const latestUserText =
      typeof latestUserMessage?.content === 'string' ? latestUserMessage.content : ''
    const personalIntent = detectPersonalVtopIntent(latestUserText)
    if (personalIntent) {
      const currentStatus = await readGuestQuotaStatus(policyStore, guestId, policyConfig)
      const messageId = generateId()
      const textPartId = `text-${messageId}`
      const stream = createUIMessageStream({
        originalMessages: uiMessages,
        execute: ({ writer }) => {
          writer.write({
            type: 'start',
            messageId,
            messageMetadata: {
              guestPersonalPrompt: {
                topic: personalIntent.topic,
                question: personalIntent.originalQuestion,
              },
            },
          })
          writer.write({ type: 'start-step' })
          writer.write({ type: 'text-start', id: textPartId })
          writer.write({
            type: 'text-delta',
            id: textPartId,
            delta: personalIntent.previewReply,
          })
          writer.write({ type: 'text-end', id: textPartId })
          writer.write({ type: 'finish-step' })
          writer.write({ type: 'finish', finishReason: 'stop' })
        },
      })
      return createUIMessageStreamResponse({
        headers: buildGuestQuotaHeaders(currentStatus, {
          'X-Chat-Id': guestChatId,
          'X-Guest-Verified': '1',
        }),
        stream,
        consumeSseStream: consumeStream,
      })
    }

    // 3. Per-guest burst rate limit BEFORE reserving daily quota so 429s never cost a message.
    await enforceUserRateLimit(guestUserId)

    // 4. Reserve authoritative quota (per-guest, per-IP /64, and global daily ceiling).
    const quota = await reserveGuestQuota(
      policyStore,
      { guestId, ip: clientIp },
      policyConfig
    )
    if (!quota.allowed) {
      return jsonResponse(
        buildGuestLimitBody(quota.reason, quota.status),
        403,
        buildGuestQuotaHeaders(quota.status, { 'X-Guest-Verified': '1' })
      )
    }
    reservation = quota.reservation

    // 5. Check bounded web search allowance (per-guest + global daily ceiling).
    const webSearchAllowed = await canGuestUseWebSearch(policyStore, guestId, policyConfig).catch(
      () => false
    )

    const { systemMessages } = buildSystemPrompt({
      prefersWebSearch: false,
      effectivePreferredTool: undefined,
      memoryContext: '',
      isMemoryEnabled: false,
      sessionUser: { isGuest: true },
      channel: 'guest',
    })

    const guestGuidance = [
      'guest mode: give complete, helpful answers for public VIT Vellore topics (exams, past papers, mess menu, courses, syllabus, faculty, campus life) at the same quality as signed-in chat.',
      'use findPastPapers when asked for past exam papers (look up the course code first with searchCourseCatalog if needed).',
      webSearchAllowed
        ? 'web_search is available for current dates, schedules, or news not covered by static VIT tools — use it at most once per turn and keep queries focused.'
        : 'web search is not available on this turn; rely on VIT tools and general knowledge, and note if a date needs live verification.',
      'if the user asks for their own personal VTOP data (attendance, grades, marks, timetable, hostel room, nightslip, fees), answer briefly in 1-2 sentences with what signing in + linking VTOP would show, and invite them to continue with Google.',
    ].join(' ')

    const instructions: SystemModelMessage[] = [
      ...systemMessages,
      { role: 'system', content: guestGuidance },
    ]

    const model = getModelConfig('chat')

    const allTools = toToolSet(
      createVITTools(guestUserId, { channel: 'guest', sessionUser: { isGuest: true } })
    )
    const tools: ToolSet = Object.fromEntries(
      Object.entries(allTools).filter(([name]) => GUEST_TOOLS.has(name))
    )

    if (webSearchAllowed) {
      try {
        // Bounded web search: low search context size + maxToolCalls cap + daily guest & global ceilings.
        tools.web_search = openai.tools.webSearch({ searchContextSize: 'low' })
      } catch (error) {
        console.warn('Guest web search tool unavailable:', error)
      }
    }

    let finalStepUsageSaved: Promise<boolean> = Promise.resolve(false)
    let producedOutput = false
    let webSearchRecorded = false

    const activeReservation = reservation
    const refundIfNoOutput = () => {
      if (producedOutput) return
      background.track(
        'refund guest quota on pre-answer failure',
        refundGuestQuota(policyStore, activeReservation).catch(e => {
          console.warn('Failed to refund guest quota:', e)
        })
      )
    }

    const result = streamText({
      model: languageModel('chat'),
      instructions,
      messages,
      tools,
      maxRetries: 0,
      maxOutputTokens: policyConfig.maxOutputTokens,
      stopWhen: isStepCount(5),
      providerOptions: {
        openai: {
          ...defaultProviderOptions.openai,
          store: false,
          maxToolCalls: 3,
        },
      },
      onChunk: ({ chunk }) => {
        if (chunk.type === 'text-delta' && chunk.text.length > 0) {
          producedOutput = true
        }
      },
      onError: ({ error }) => {
        console.error('Guest chat streaming error:', error)
        refundIfNoOutput()
      },
      onStepEnd: ({ finishReason, usage, stepNumber, toolCalls }) => {
        if (
          !webSearchRecorded &&
          Array.isArray(toolCalls) &&
          toolCalls.some(call => call.toolName === 'web_search')
        ) {
          webSearchRecorded = true
          background.track(
            'record guest web search usage',
            recordGuestWebSearchUse(policyStore, guestId, policyConfig)
          )
        }
        const usageTotals = normalizeTokenUsage(usage)
        if (usageTotals.outputTokens > 0) {
          producedOutput = true
        }
        const saved = saveTokenUsage({
          userId: guestUserId,
          chatId: guestChatId,
          model: model.modelId,
          stepIndex: stepNumber,
          inputTokens: usageTotals.inputTokens,
          outputTokens: usageTotals.outputTokens,
          totalTokens: usageTotals.totalTokens,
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
        const usageTotals = normalizeTokenUsage(usage)
        if (usageTotals.outputTokens > 0) {
          producedOutput = true
        } else {
          refundIfNoOutput()
        }
        background.track(
          'save guest final usage',
          finalStepUsageSaved.then(async savedStopStep => {
            if (savedStopStep) return
            try {
              await saveTokenUsage({
                userId: guestUserId,
                chatId: guestChatId,
                model: model.modelId,
                stepIndex: null,
                inputTokens: usageTotals.inputTokens,
                outputTokens: usageTotals.outputTokens,
                totalTokens: usageTotals.totalTokens,
                meta: { type: 'final', channel: 'guest' },
              })
            } catch (e) {
              console.warn('Failed to persist guest final usage:', e)
            }
          })
        )
      },
    })

    const stream = result.toUIMessageStream({
      originalMessages: uiMessages,
      generateMessageId: generateId,
      onError: () => 'something went wrong while generating the reply. please try again.',
    })

    return createUIMessageStreamResponse({
      headers: buildGuestQuotaHeaders(quota.status, {
        'X-Chat-Id': guestChatId,
        'X-Guest-Verified': '1',
      }),
      stream,
      consumeSseStream: consumeStream,
    })
  } catch (error) {
    if (reservation && policyStore) {
      await refundGuestQuota(policyStore, reservation).catch(() => undefined)
    }
    console.error('Guest chat error:', error)
    if (error instanceof UserRateLimitError) {
      return jsonResponse(
        {
          error: 'RATE_LIMIT_EXCEEDED',
          type: 'user_rate_limit',
          message: 'slow down a sec — too many requests right now. try again in a moment.',
        },
        429
      )
    }
    return jsonResponse({ error: 'SERVER_ERROR', message: GENERIC_ERROR }, 500)
  }
}
