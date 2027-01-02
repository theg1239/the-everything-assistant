import { asSchema, type ToolSet } from 'ai'

import { isRecord } from '@/lib/json'

export { isRecord }

export type UnknownRecord = Record<string, unknown>

export const readString = (record: UnknownRecord | null | undefined, key: string) => {
  const value = record?.[key]
  return typeof value === 'string' && value.length > 0 ? value : undefined
}

export function toToolSet(tools: Record<string, ToolSet[string] | undefined>): ToolSet {
  const toolSet: ToolSet = {}
  for (const [name, tool] of Object.entries(tools)) {
    if (tool) toolSet[name] = tool
  }
  return toolSet
}

export const HUB_DIRECT_TOOLS: ReadonlySet<string> = new Set([
  'getFacultyInfo',
  'getPlacementInfo',
  'findPastPapers',
  'getSyllabus',
  'getMessMenu',
])

export class ToolInputError extends Error {
  constructor(toolName: string, cause?: unknown) {
    super(`Invalid input for tool ${toolName}`, { cause })
    this.name = 'ToolInputError'
  }
}

export function getToolExecutor(
  tools: Record<string, ToolSet[string] | undefined>,
  toolName: string
) {
  const tool = Object.hasOwn(tools, toolName) ? tools[toolName] : undefined
  const execute = tool?.execute
  if (!tool || typeof execute !== 'function') return undefined
  const schema = asSchema(tool.inputSchema)

  return async (
    input: unknown,
    toolCallId: string = `${toolName}-${Date.now()}`,
    abortSignal?: AbortSignal
  ) => {
    const validation = schema.validate ? await schema.validate(input) : null
    if (!validation?.success) throw new ToolInputError(toolName, validation?.error)
    const output: unknown = await execute(validation.value, {
      toolCallId,
      messages: [],
      abortSignal,
      context: {},
    })
    if (output && typeof output === 'object' && Symbol.asyncIterator in output) {
      let last: unknown
      for await (const item of output as AsyncIterable<unknown>) last = item
      return last
    }
    return output
  }
}
