import { tool, type ModelMessage, type ToolExecutionOptions } from 'ai'
import { z } from 'zod'
import { warmVtop } from './vtop-proxy'
import { descriptions } from './tool-descriptions'
import {
  recordInput,
  fileInput,
  requestInput,
  continueInput,
  taskCard,
  type Intent,
  type TaskCard,
} from './vtop-contract'
import { changedFields, formError } from './vtop-forms'
import type { VtopOption } from './vtop-schema'

export function latestUserText(messages: readonly ModelMessage[] | undefined): string {
  for (let i = (messages?.length ?? 0) - 1; i >= 0; i--) {
    const message = messages?.[i]
    if (message?.role !== 'user') continue
    if (typeof message.content === 'string') return message.content
    return message.content.flatMap(part => (part.type === 'text' ? [part.text] : [])).join('\n')
  }
  return ''
}

const describeOption = ({ label, description }: VtopOption) =>
  [label, description].filter(Boolean).join(' · ')

export function modelView(card: TaskCard) {
  return {
    taskId: card.taskId,
    status: card.status,
    message: card.message,
    count: card.options?.length ?? card.files?.length,
    matches: card.options?.slice(0, 60),
    files: card.files?.map(({ name, url }) => ({ name, url })),
    chosen: card.choices?.map(c => c.label),
    data: (card.structured_data ? JSON.stringify(card.structured_data) : card.data)?.slice(0, 6000),
    fields:
      card.fields &&
      Object.fromEntries(
        card.fields.map(({ label, value, options }) => {
          const option = options?.find(o => o.id === value)
          return [label, option ? describeOption(option) : value]
        })
      ),
    choices:
      card.fields &&
      Object.fromEntries(
        card.fields.flatMap(({ label, value, options }) =>
          options && !value ? [[label, options.slice(0, 60).map(describeOption)]] : []
        )
      ),
    next: card.fields
      ? 'the card shows these values and is where they send it, so nothing has been sent. confirm only what they asked to change. when they already named one of the choices in other words, set it with continueVTOP. what they typed into the card themselves is not here, so never call a field empty.'
      : card.status === 'select'
        ? 'the card lets them choose, and your text stays there after they have. nothing has been read yet. a few words on what this is about are enough, or say it if vtop does not list what they named.'
        : card.errorKind === 'not_enrolled'
          ? 'if they meant one of their own courses by another name, ask again with its title from the saved records. otherwise say it is not one of their courses this semester and offer an earlier semester, or notes written by you.'
          : card.errorKind === 'not_listed'
            ? 'data is every course vtop lists there. say it has nothing for theirs and carry on without it.'
            : undefined,
  }
}

async function* executeTask(
  userId: string,
  input: Intent | z.infer<typeof continueInput>,
  { messages, abortSignal: signal }: ToolExecutionOptions<unknown>
) {
  const request = latestUserText(messages)
  const stream = new ReadableStream<TaskCard>({
    async start(controller) {
      const progress = (message: string) =>
        controller.enqueue({ taskId: '', revision: 0, command: '', status: 'working', message })
      progress('opening vtop')
      const ctx = { userId, signal, request, progress }
      const { getTask, changeTask, startTask } = await import('./vtop-task')
      let card: TaskCard | null | undefined
      if ('taskId' in input) {
        card = (await getTask(userId, input.taskId))?.state.card
        if (input.changes && card?.fields && (card.status === 'form' || card.status === 'review')) {
          const fields = changedFields(card.fields, input.changes)
          const unfinished = formError(card.fields.map(f => ({ ...f, value: fields[f.name]! })))
          const action = unfinished ? 'update' : 'review'
          card = await changeTask(ctx, card.taskId, card.revision, { action, fields })
        } else if (card?.status === 'select' && input.answer && request) {
          const ids = input.answer.filter(id => card?.options?.some(o => o.id === id))
          if (ids.length === 1 || (ids.length && card.multiple))
            card = await changeTask(ctx, card.taskId, card.revision, { action: 'select', ids })
        }
      } else card = await startTask(ctx, input)
      controller.enqueue(
        card ?? {
          taskId: '',
          revision: 0,
          command: '',
          status: 'error',
          message: 'this request expired. ask again.',
        }
      )
      controller.close()
    },
  })
  const reader = stream.getReader()
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    yield {
      ...value,
      success: !['error', 'link', 'unknown', 'refused'].includes(value.status),
      requiresCredentials: value.status === 'link',
    }
  }
}

export function vtopTools(userId: string) {
  const execute = (
    input: Intent | z.infer<typeof continueInput>,
    options: ToolExecutionOptions<unknown>
  ) => executeTask(userId, input, options)
  const onInputStart = () => void warmVtop().catch(() => {})
  const toModelOutput = ({ output }: { output: unknown }) => {
    const card = taskCard.safeParse(output).data
    return {
      type: 'text' as const,
      value: card ? JSON.stringify(modelView(card)) : 'this old check is no longer kept.',
    }
  }
  return {
    queryVTOP: tool({
      description: descriptions.queryVTOP.description,
      inputSchema: recordInput,
      execute,
      onInputStart,
      toModelOutput,
    }),
    getVTOPFiles: tool({
      description: descriptions.getVTOPFiles.description,
      inputSchema: fileInput,
      execute,
      onInputStart,
      toModelOutput,
    }),
    requestVTOP: tool({
      description: descriptions.requestVTOP.description,
      inputSchema: requestInput,
      execute,
      onInputStart,
      toModelOutput,
    }),
    continueVTOP: tool({
      description: descriptions.continueVTOP.description,
      inputSchema: continueInput,
      execute,
      toModelOutput,
    }),
  }
}
