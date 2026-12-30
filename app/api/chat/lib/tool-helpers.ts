import { asSchema, type ToolSet } from 'ai'

import { isRecord } from '@/lib/json'

export { isRecord }

export type UnknownRecord = Record<string, unknown>

/** Reads `record[key]` when it is a non-empty string. */
export const readString = (record: UnknownRecord | null | undefined, key: string) => {
  const value = record?.[key]
  return typeof value === 'string' && value.length > 0 ? value : undefined
}

/**
 * A `ToolSet` from a tool map whose entries may be absent (e.g. `createVITTools`
 * only adds `webSearch`/`webExtract` when configured, so they type as optional).
 */
export function toToolSet(tools: Record<string, ToolSet[string] | undefined>): ToolSet {
  const toolSet: ToolSet = {}
  for (const [name, tool] of Object.entries(tools)) {
    if (tool) toolSet[name] = tool
  }
  return toolSet
}

/**
 * Tools the hub panels run directly (no model in the loop), via the
 * `runHubToolAction` server action. Everything else (memory, feedback/GitHub
 * issues, web search, VTOP, ...) is only reachable through the model.
 */
export const HUB_DIRECT_TOOLS: ReadonlySet<string> = new Set([
  'getFacultyInfo',
  'getPlacementInfo',
  'findPastPapers',
  'getSyllabus',
  'getMessMenu',
])

/** The input of a direct tool call did not match the tool's `inputSchema`. */
export class ToolInputError extends Error {
  constructor(toolName: string) {
    super(`Invalid input for tool ${toolName}`)
    this.name = 'ToolInputError'
  }
}

/**
 * Runs a tool from a tool set by name outside of a model call (direct tool
 * calls, hub actions). Returns `undefined` when the tool does not exist or has
 * no `execute`. The input is validated (and defaulted/stripped) with the tool's
 * own `inputSchema` first, exactly as the SDK does for model-issued calls; an
 * invalid input, or a schema without a validator, throws `ToolInputError`.
 */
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
    if (!validation?.success) throw new ToolInputError(toolName)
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
