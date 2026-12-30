import {
  createUIMessageStream,
  createUIMessageStreamResponse,
  generateId,
  isStepCount,
  streamText,
  type UIMessageStreamWriter,
} from 'ai'
import { languageModel, providerOptions } from '@/lib/ai'
import { uiMessagesToLegacyMessages, type AppUIMessage } from '@/lib/ai-message-conversion'
import { auth } from '@/lib/auth'
import { TURN_TIMEOUT_MS } from '@/lib/chat-errors'
import { saveTokenUsage, updateChat } from '@/lib/db'
import { closeMCPClients, fetchMCPTools } from '@/lib/mcp-server'
import { normalizeTokenUsage } from '@/lib/token-usage'
import { createVITTools } from '@/lib/tools'
import { enforceUserRateLimit, UserRateLimitError } from '@/lib/user-rate-limiter'
import { createBackgroundTasks } from './lib/background'
import { generateChatTitle } from './lib/chat-title'
import { executeDirectToolCall } from './lib/direct-tool-call'
import { buildMemoryContext } from './lib/memory-context'
import { prepareFinalMessages } from './lib/message-prep'
import { parseChatRequestPayload } from './lib/request'
import { isRecord, readString, toToolSet } from './lib/tool-helpers'
import { streamReply } from './lib/stream-reply'
import { beginTurn, finishTurn, interrupted, stopped, TurnConflict, watchStop } from './lib/turn'

const TOOL_STEPS = 10

function replyText(writer: UIMessageStreamWriter<AppUIMessage>, delta: string) {
  const id = generateId()
  writer.write({ type: 'text-start', id })
  writer.write({ type: 'text-delta', id, delta })
  writer.write({ type: 'text-end', id })
}

export async function POST(req: Request) {
  const background = createBackgroundTasks()
  try {
    const session = await auth()
    if (!session?.user?.id) return Response.json({ error: 'SESSION_EXPIRED' }, { status: 401 })
    const userId = session.user.id
    const payload = parseChatRequestPayload(await req.json().catch(() => null))
    const history = uiMessagesToLegacyMessages(payload?.messages ?? [])
    const last = history.at(-1)
    const question = last?.role === 'user' ? last : undefined
    const { directToolCall, replaceFrom } = payload ?? {}
    if (
      !payload ||
      (!question && !directToolCall) ||
      (payload.id && !/^[a-zA-Z0-9_-]{1,160}$/.test(payload.id)) ||
      (question && !question.content.trim() && !question.attachments?.length) ||
      (directToolCall && directToolCall.toolName !== 'queryVTOP')
    ) {
      return Response.json({ error: 'INVALID_REQUEST' }, { status: 400 })
    }

    const messages = prepareFinalMessages(history)
    if (question && messages.at(-1)?.role !== 'user')
      return Response.json({ error: 'INVALID_REQUEST' }, { status: 400 })
    await enforceUserRateLimit(userId)
    const chatId = payload.id?.trim() || generateId()
    const turn = await beginTurn(userId, chatId, question, replaceFrom)
    const controller = new AbortController()
    const stopWatching = watchStop(turn.id, controller)
    const abortSignal = AbortSignal.any([controller.signal, AbortSignal.timeout(TURN_TIMEOUT_MS)])
    const title =
      turn.isNew && question
        ? generateChatTitle(question.content, abortSignal)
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
          const metadata = { chatId, chatPath: turn.path, questionId: question?.id }
          writer.write({ type: 'start', messageId: turn.id, messageMetadata: metadata })
          let text = ''
          let complete = false
          let invocations: unknown[] = []
          let mcp: Awaited<ReturnType<typeof fetchMCPTools>> | undefined
          try {
            if (directToolCall) {
              const { result } = await executeDirectToolCall({
                directToolCall,
                messages: history,
                userId,
                abortSignal,
              })
              abortSignal.throwIfAborted()
              if (!result || !isRecord(result.result)) return
              invocations.push(result)
              const { toolCallId, toolName, args, result: output } = result
              writer.write({
                type: 'tool-input-available',
                toolName,
                toolCallId,
                input: args ?? {},
              })
              writer.write({ type: 'tool-output-available', toolCallId, output })
              text = readString(output, 'formatted_content')?.trim() ?? ''
              if (text) replyText(writer, text)
              complete = Boolean(text && (output.success !== false || output.requiresCredentials))
              return
            }

            const memory = await buildMemoryContext(userId)
            messages.splice(messages.length - 1, 0, ...memory.notes)
            if (payload.mcpConfigs?.length) {
              mcp = await fetchMCPTools(payload.mcpConfigs).catch(() => undefined)
            }
            const tools = toToolSet(
              createVITTools(userId, {
                sessionUser: { name: session.user.name, email: session.user.email },
                musicPlayerState: payload.musicPlayerState,
              })
            )
            for (const [name, tool] of Object.entries(mcp?.tools ?? {})) {
              if (!(name in tools) && name !== 'chatTurn') tools[name] = tool
            }
            if (!memory.memoryEnabled) delete tools.saveMemory
            const role = payload.thinkHarder ? 'thinkHarder' : 'chat'
            const model = languageModel(role)
            const start = () =>
              streamText({
                model,
                tools,
                messages,
                instructions: memory.instructions,
                abortSignal,
                providerOptions: providerOptions(role),
                maxRetries: 0,
                maxOutputTokens:
                  Number.parseInt(process.env.OPENAI_MAX_OUTPUT_TOKENS || '', 10) || 8000,
                stopWhen: isStepCount(TOOL_STEPS + 1),
                prepareStep: ({ stepNumber }) =>
                  stepNumber >= TOOL_STEPS ? { toolChoice: 'none', activeTools: [] } : {},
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
                      meta: { finishReason, cachedInputTokens },
                    })
                  )
                },
                onError: () => {},
              }).toUIMessageStream<AppUIMessage>({ sendStart: false, onError: () => interrupted })
            const answer = await streamReply(start, writer, abortSignal)
            text = answer.text
            complete = answer.complete
            invocations = answer.invocations
          } catch (error) {
            if (!abortSignal.aborted) console.error('Chat generation failed', error)
          } finally {
            stopWatching()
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
