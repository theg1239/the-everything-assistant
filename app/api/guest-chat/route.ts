import { answerText } from '@/lib/answers/parse'
import {
  createUIMessageStream,
  createUIMessageStreamResponse,
  generateId,
  isStepCount,
  consumeStream,
  streamText,
  tool,
  type ToolSet,
} from 'ai'
import * as z from 'zod'
import { cookies } from 'next/headers'
import { languageModel, openai, providerOptions } from '@/lib/ai'
import { parseChatRequestPayload } from '@/app/api/chat/lib/request'
import { toToolSet } from '@/app/api/chat/lib/tool-helpers'
import { prepareFinalMessages } from '@/app/api/chat/lib/message-prep'
import { TURN_TIMEOUT_MS } from '@/lib/chat-errors'
import { toStored } from '@/lib/chat-message'
import { chatInstructions } from '@/lib/prompts'
import { createBackgroundTasks } from '@/app/api/chat/lib/background'
import { readSettings } from '@/lib/settings'
import type { Settings } from '@/lib/settings/schema'
import { createVITTools } from '@/lib/tools'
import { GUEST_TOOLS } from '@/lib/guest-tools'
import { deeperAfterAsking } from '@/lib/think-first'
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
import { quizNote } from '@/lib/quiz-picks'

const GUEST_MAX_HISTORY_MESSAGES = 12
const GUEST_MAX_MESSAGE_CHARS = 16_000
const GUEST_ROOM_FOR_RESULTS = 12_000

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

function guestPolicy({ limits }: Settings) {
  return {
    ...loadGuestPolicyConfig(),
    perGuestLimit: limits.guestEach,
    perIpLimit: limits.guestNetwork,
    globalDailyLimit: limits.guestTotal,
    perGuestWebSearchLimit: limits.guestSearches,
    globalWebSearchDailyLimit: limits.guestSearchTotal,
  }
}

export async function GET() {
  const secret = process.env.NEXTAUTH_SECRET
  const store = guestPolicyStore(getAccessStore())
  if (!secret || !store) return Response.json({ error: 'UNAVAILABLE' }, { status: 503 })
  const jar = await cookies()
  const id = verifyGuestCookie(jar.get(GUEST_COOKIE)?.value, secret)
  const settings = await readSettings()
  if (!settings.features.guests) return Response.json({ error: 'UNAVAILABLE' }, { status: 503 })
  const status = await readGuestQuotaStatus(store, id, guestPolicy(settings))
  const verified =
    !process.env.TURNSTILE_SECRET_KEY?.trim() ||
    Boolean(id && verifyGuestProof(jar.get(PROOF_COOKIE)?.value, id, secret))
  return Response.json({ ...status, verified }, { headers: quotaHeaders(status, verified) })
}

export async function POST(req: Request) {
  const secret = process.env.NEXTAUTH_SECRET
  const store = guestPolicyStore(getAccessStore())
  if (!secret || !store) return Response.json({ error: 'UNAVAILABLE' }, { status: 503 })
  const settings = await readSettings()
  if (!settings.features.guests) return Response.json({ error: 'UNAVAILABLE' }, { status: 503 })
  const background = createBackgroundTasks()
  const config = guestPolicy(settings)
  let refundMessage: (() => Promise<void>) | undefined
  let refundSearch: (() => Promise<void>) | undefined
  const releaseUnused = () => Promise.all([refundMessage?.(), refundSearch?.()])

  try {
    const rawPayload = await req.json().catch(() => null)
    const payload = parseChatRequestPayload(rawPayload)

    if (!payload) {
      return new Response('Invalid request body', { status: 400 })
    }

    const guestChatId =
      typeof payload.id === 'string' && payload.id.trim().length > 0
        ? payload.id.trim().slice(0, 128)
        : generateId()

    const uiMessages = payload.messages ?? []

    const history = uiMessages.slice(-GUEST_MAX_HISTORY_MESSAGES).flatMap(message => {
      const { id, role, content, toolInvocations } = toStored(message)
      const words = (role === 'assistant' ? answerText(content) : content)
        .trim()
        .slice(0, GUEST_MAX_MESSAGE_CHARS)
      if (!words || role === 'system') return []
      const calls = toolInvocations?.filter(call => GUEST_TOOLS.has(call.toolName))
      return { id, role, content: words, toolInvocations: calls }
    })

    const question = history.at(-1)
    if (question?.role !== 'user') {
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
    const search =
      settings.features.webSearch && config.perGuestWebSearchLimit
        ? await reserveGuestSearch(store, guestId, config)
        : { allowed: false as const }
    if (search.allowed) refundSearch = search.refund

    const usageContext = {
      userId: guestUserId,
      chatId: guestChatId,
      model: settings.models.guestChat.modelId,
    }

    const allTools = toToolSet(
      createVITTools(guestUserId, { channel: 'guest', sessionUser: { isGuest: true } })
    )
    const tools: ToolSet = Object.fromEntries(
      Object.entries(allTools).filter(([name]) => GUEST_TOOLS.has(name))
    )

    const askedQuestion = question.content
    tools.askToSignIn = tool({
      description:
        "Shows a sign-in button under your reply. Call it when the answer depends on this student's own attendance, marks, grades, timetable, fees, hostel or assignment records. Linking works for the Vellore campus only, so for a student of another campus say that instead and point to the VTOP of their own.",
      inputSchema: z.object({}),
      execute: async () => ({ question: askedQuestion }),
    })
    if (search.allowed) tools.web_search = openai.tools.webSearch({ searchContextSize: 'low' })

    const messages = await prepareFinalMessages(history, tools, GUEST_ROOM_FOR_RESULTS)
    messages.splice(messages.length - 1, 0, ...quizNote(payload.quizPicks))

    let finalStepUsageSaved: Promise<boolean> = Promise.resolve(false)
    const options = await providerOptions('guestChat')
    const deeper = await deeperAfterAsking('guestChat')
    const result = streamText({
      model: await languageModel('guestChat'),
      instructions: chatInstructions({ guest: true, web: search.allowed }, new Date()),
      messages,
      tools,
      abortSignal: AbortSignal.timeout(TURN_TIMEOUT_MS),
      maxRetries: 0,
      maxOutputTokens: config.maxOutputTokens,
      stopWhen: isStepCount(5),
      providerOptions: {
        openai: {
          ...options.openai,
          maxToolCalls: 1,
        },
      },
      prepareStep: ({ steps }) => ({
        ...deeper(steps),
        ...(!refundSearch && {
          activeTools: Object.keys(tools).filter(name => name !== 'web_search'),
        }),
      }),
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
          for await (const part of result.toUIMessageStream({
            generateMessageId: generateId,
            onError: () => 'could not answer',
          })) {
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
