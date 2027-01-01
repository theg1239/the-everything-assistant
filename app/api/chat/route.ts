import {
  createUIMessageStream,
  createUIMessageStreamResponse,
  generateId,
  isStepCount,
  streamText,
  type UIMessageStreamWriter,
} from 'ai'
import { languageModel, providerOptions } from '@/lib/ai'
import { toStored, type AppUIMessage } from '@/lib/chat-message'
import { auth } from '@/lib/auth'
import { TURN_TIMEOUT_MS } from '@/lib/chat-errors'
import { getChatShareWithMessages, saveTokenUsage, updateChat } from '@/lib/db'
import { closeMCPClients, fetchMCPTools } from '@/lib/mcp-server'
import { normalizeTokenUsage } from '@/lib/token-usage'
import { createVITTools } from '@/lib/tools'
import { quizNote } from '@/lib/quiz-picks'
import { deeperAfterAsking } from '@/lib/think-first'
import { readSettings } from '@/lib/settings'
import {
  enforceUserRateLimit,
  userRateLimiter,
  UserPausedError,
  UserRateLimitError,
} from '@/lib/user-rate-limiter'
import { createBackgroundTasks } from './lib/background'
import { generateChatTitle } from './lib/chat-title'
import { buildMemoryContext } from './lib/memory-context'
import { dropUnreadableFiles } from './lib/linked-files'
import { prepareFinalMessages } from './lib/message-prep'
import { parseChatRequestPayload } from './lib/request'
import { isRecord, toToolSet } from './lib/tool-helpers'
import { streamReply } from './lib/stream-reply'
import { beginTurn, finishTurn, interrupted, stopped, TurnConflict, watchStop } from './lib/turn'

const TOOL_STEPS = 10

function replyText(writer: UIMessageStreamWriter<AppUIMessage>, delta: string) {
  const id = generateId()
  writer.write({ type: 'text-start', id })
  writer.write({ type: 'text-delta', id, delta })
  writer.write({ type: 'text-end', id })
}

export async function GET() {
  const [session, limiter] = await Promise.all([auth(), userRateLimiter()])
  if (!session?.user?.id) return new Response(null, { status: 401 })
  await limiter.getUserUsageStats(session.user.id)
  return new Response(null, { status: 204 })
}

export async function POST(req: Request) {
  const asked = Date.now()
  const waits: Record<string, number> = {}
  const reached = (step: string) => (waits[step] ??= Date.now() - asked)
  const background = createBackgroundTasks()
  try {
    const [session] = await Promise.all([auth(), readSettings()])
    if (!session?.user?.id) return Response.json({ error: 'SESSION_EXPIRED' }, { status: 401 })
    const userId = session.user.id
    reached('signedIn')
    const payload = parseChatRequestPayload(await req.json().catch(() => null))
    const last = payload?.messages?.at(-1)
    const question = last?.role === 'user' ? toStored(last) : undefined
    const { replaceFrom } = payload ?? {}
    if (
      !payload ||
      !question ||
      (payload.id && !/^[a-zA-Z0-9_-]{1,160}$/.test(payload.id)) ||
      !(await prepareFinalMessages([question])).length
    ) {
      return Response.json({ error: 'INVALID_REQUEST' }, { status: 400 })
    }

    const chatId = payload.id?.trim() || generateId()
    const shareId = payload.messages?.[0]?.metadata?.shareId
    const known = buildMemoryContext(userId)
    background.track('memory', known)
    const [share] = await Promise.all([
      typeof shareId === 'string' ? getChatShareWithMessages(shareId) : null,
      enforceUserRateLimit(userId),
    ])
    reached('allowed')
    const turn = await beginTurn(userId, chatId, question, replaceFrom)
    reached('saved')
    const shared =
      share?.messages.map(({ role, content, id, toolInvocations }) => ({
        role,
        content,
        id,
        toolInvocations,
      })) ?? []
    const readable = dropUnreadableFiles([...shared, ...turn.history])
    const controller = new AbortController()
    const stopWatching = watchStop(turn.id, controller)
    const abortSignal = AbortSignal.any([controller.signal, AbortSignal.timeout(TURN_TIMEOUT_MS)])
    const title = turn.isNew
      ? generateChatTitle(question.content || turn.title, abortSignal)
          .then(async value => {
            if (value !== turn.title) await updateChat(chatId, value)
            return value
          })
          .catch(() => turn.title)
      : Promise.resolve(turn.title)
    background.track('title', title)

    const stream = createUIMessageStream<AppUIMessage>({
      onError: () => interrupted,
      execute({ writer }) {
        const run = async () => {
          const metadata = {
            chatId,
            chatPath: turn.path,
            questionId: question.id,
            parentId: turn.history.at(-2)?.id,
          }
          writer.write({ type: 'start', messageId: turn.id, messageMetadata: metadata })
          let text = ''
          let complete = false
          let invocations: unknown[] = []
          let mcp: Awaited<ReturnType<typeof fetchMCPTools>> | undefined
          try {
            const [memory, history] = await Promise.all([known, readable])
            if (payload.mcpConfigs?.length) {
              mcp = await fetchMCPTools(payload.mcpConfigs).catch(() => undefined)
            }
            const { features } = await readSettings()
            const tools = toToolSet(
              createVITTools(userId, {
                features,
                sessionUser: { name: session.user.name, email: session.user.email },
                musicPlayerState: payload.musicPlayerState,
              })
            )
            for (const [name, tool] of Object.entries(mcp?.tools ?? {})) {
              if (!(name in tools) && name !== 'chatTurn') tools[name] = tool
            }
            if (!memory.memoryEnabled) {
              delete tools.saveMemory
              delete tools.forgetMemories
            }
            const messages = await prepareFinalMessages(history, tools)
            messages.splice(messages.length - 1, 0, ...quizNote(payload.quizPicks))
            messages.unshift(...memory.notes)
            const role = payload.thinkHarder && features.thinkHarder ? 'thinkHarder' : 'chat'
            if (role === 'thinkHarder') delete tools.thinkFirst
            const [model, options, deeper] = await Promise.all([
              languageModel(role),
              providerOptions(role),
              deeperAfterAsking(role),
            ])
            const start = () => {
              reached('sent')
              return streamText({
                model,
                tools,
                messages,
                instructions: memory.instructions,
                abortSignal,
                providerOptions: options,
                maxRetries: 0,
                maxOutputTokens:
                  Number.parseInt(process.env.OPENAI_MAX_OUTPUT_TOKENS || '', 10) || 8000,
                stopWhen: isStepCount(TOOL_STEPS + 1),
                prepareStep: ({ stepNumber, steps }) => ({
                  ...deeper(steps),
                  ...(stepNumber >= TOOL_STEPS ? { toolChoice: 'none', activeTools: [] } : {}),
                }),
                onChunk({ chunk }) {
                  if (/^(text|reasoning|tool-input)-/.test(chunk.type)) reached('answered')
                },
                onStepEnd({ finishReason, usage, stepNumber }) {
                  const { cachedInputTokens, ...counts } = normalizeTokenUsage(usage)
                  background.track(
                    'usage',
                    saveTokenUsage({
                      userId,
                      chatId,
                      model: model.modelId,
                      stepIndex: stepNumber,
                      ...counts,
                      meta: { finishReason, cachedInputTokens, ...(stepNumber === 0 && { waits }) },
                    })
                  )
                },
                onError: ({ error }) =>
                  console.error('the model stopped', error instanceof Error ? error.name : ''),
              }).toUIMessageStream<AppUIMessage>({ sendStart: false, onError: () => interrupted })
            }
            const answer = await streamReply(start, writer, abortSignal)
            text = answer.text
            complete = answer.complete
            invocations = answer.invocations
          } catch (error) {
            if (!abortSignal.aborted) console.error('Chat generation failed', error)
          } finally {
            background.track('stop watching', stopWatching())
            if (mcp) background.track('close MCP clients', closeMCPClients(mcp.clients))
            const status = await finishTurn(
              turn.id,
              controller.signal.aborted ? 'stopped' : complete ? 'complete' : 'failed',
              text,
              invocations
            ).catch(error => {
              console.error('Could not finalize turn', error)
              return 'failed' as const
            })
            if (!text.trim()) replyText(writer, status === 'stopped' ? stopped : interrupted)
            writer.write({
              type: 'finish',
              finishReason: status === 'failed' ? 'error' : 'stop',
              messageMetadata: {
                ...metadata,
                chatTitle: await title,
                status,
                retryable: status !== 'complete',
                ...(status === 'failed' ? { error: 'GENERATION_FAILED' } : {}),
              },
            })
          }
        }
        const generation = run()
        background.track('turn', generation)
        return generation
      },
    })
    return createUIMessageStreamResponse({
      headers: { 'X-Chat-Id': chatId, 'X-Chat-Path': turn.path, 'X-Message-Id': turn.id },
      stream,
    })
  } catch (error) {
    if (error instanceof UserPausedError) {
      return Response.json({ error: 'PAUSED' }, { status: 403 })
    }
    if (error instanceof UserRateLimitError) {
      return Response.json(
        {
          error: 'RATE_LIMIT_EXCEEDED',
          type: 'user_rate_limit',
          resetTime: error.resetTime,
        },
        { status: 429 }
      )
    }
    if (
      error instanceof TurnConflict ||
      (isRecord(error) && ['P2002', 'P2034'].includes(String(error.code)))
    ) {
      return Response.json({ error: 'TURN_CONFLICT' }, { status: 409 })
    }
    console.error('Chat request failed', error)
    return Response.json({ error: 'SAVE_FAILED', retryable: true }, { status: 500 })
  }
}
