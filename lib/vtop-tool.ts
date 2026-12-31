import { tool, type ModelMessage, type ToolExecutionOptions } from 'ai'
import { z } from 'zod'
import { descriptions } from './tool-descriptions'
import {
  recordInput,
  fileInput,
  requestInput,
  continueInput,
  type Intent,
  type TaskCard,
} from './vtop-contract'
import { changedFields } from './vtop-forms'

export function latestUserText(messages: readonly ModelMessage[] | undefined): string {
  for (let i = (messages?.length ?? 0) - 1; i >= 0; i--) {
    const message = messages?.[i]
    if (message?.role !== 'user') continue
    if (typeof message.content === 'string') return message.content
    return message.content.flatMap(part => (part.type === 'text' ? [part.text] : [])).join('\n')
  }
  return ''
}

export function modelView(card: TaskCard) {
  return {
    taskId: card.taskId,
    status: card.status,
    message: card.message,
    count: card.options?.length ?? card.files?.length,
    matches: card.options?.slice(0, 8).map(o => o.label),
    chosen: card.choices?.map(c => c.label),
    data: (card.structured_data ? JSON.stringify(card.structured_data) : card.data)?.slice(0, 6000),
    fields:
      card.fields &&
      Object.fromEntries(
        card.fields.map(f => [f.label, f.options?.find(o => o.id === f.value)?.label ?? f.value])
      ),
    next: card.fields
      ? 'the card shows these values, and later whether it was sent. never mention sending. confirm only a value they asked to change, as it is here.'
      : card.status === 'select'
        ? 'the card asks them to choose and says how. your text stays after they have chosen, so never mention choosing, the card or what to pick. say in a few words what this is about, or nothing. nothing has been read yet, so never say here it is. if they named one that is not in matches and count is no more than what you see, say vtop does not list it.'
        : card.errorKind === 'not_enrolled'
          ? 'if they meant one of their own courses by another name, ask again with its title from the saved records. otherwise say it is not one of their courses this semester and offer an earlier semester, or notes written by you.'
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
        if (input.changes && card?.fields && (card.status === 'form' || card.status === 'review'))
          card = await changeTask(ctx, card.taskId, card.revision, {
            action: 'review',
            fields: changedFields(card.fields, input.changes),
          })
        else if (card?.status === 'select' && input.answer && request) {
          const answer = input.answer.toLowerCase()
          const labelled = card.options?.filter(o => o.label.toLowerCase() === answer)
          const matches = labelled?.length
            ? labelled
            : card.options?.filter(o => o.label.toLowerCase().includes(answer))
          if (matches?.length === 1)
            card = await changeTask(ctx, card.taskId, card.revision, {
              action: 'select',
              ids: [matches[0]!.id],
            })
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
  const toModelOutput = ({ output }: { output: TaskCard }) => ({
    type: 'text' as const,
    value: JSON.stringify(modelView(output)),
  })
  return {
    queryVTOP: tool({
      description: descriptions.queryVTOP.description,
      inputSchema: recordInput,
      execute,
      toModelOutput,
    }),
    getVTOPFiles: tool({
      description: descriptions.getVTOPFiles.description,
      inputSchema: fileInput,
      execute,
      toModelOutput,
    }),
    requestVTOP: tool({
      description: descriptions.requestVTOP.description,
      inputSchema: requestInput,
      execute,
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
