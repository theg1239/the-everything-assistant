'use server'

import { generateText, Output, type LanguageModelUsage } from 'ai'
import * as z from 'zod'
import { runAction, type Result } from '@/lib/action'
import { createVITTools } from '@/lib/tools'
import { getUserVTOPCredentialStatus } from '@/lib/server-vtop-credentials'
import { campusPart, snapshotCommand } from '@/lib/campus/normalize'
import { proxyParts, syncCampus, syncSnapshots } from '@/lib/campus/sync'
import { CAMPUS_PARTS } from '@/lib/campus/types'
import { readHubSnapshots } from '@/lib/hub/snapshots'
import { getHubCapability } from '@/lib/hub/capabilities'
import { vtopResultSchema, type VTOPFormattedResult } from '@/lib/hub/vtop-result'
import { getToolExecutor, HUB_DIRECT_TOOLS, ToolInputError } from '@/app/api/chat/lib/tool-helpers'
import { parseHubCommandResult } from '@/lib/hub/parsers'
import { languageModel, providerOptions } from '@/lib/ai'
import { enforceUserRateLimit, UserRateLimitError } from '@/lib/user-rate-limiter'
import { VTOP_COMMANDS } from '@/lib/vtop-proxy'
import { saveTokenUsage } from '@/lib/db'
import { taskPrompt } from '@/lib/prompts'
import { normalizeTokenUsage } from '@/lib/token-usage'
import { upsertVTOPSnapshot } from '@/lib/vtop-snapshots'
import { isRecord, toJsonValue } from '@/lib/json'
import { requiresVtopCredentials } from '@/lib/vtop-errors'
import { getModelConfig } from '@/lib/model-registry'
import {
  HUB_COMMANDS,
  type HubSyncBatchResult,
  type HubVTOPCommand,
  type HubVTOPRefreshResult,
  type PersonalHubState,
} from '@/types/hub'

async function limitHub(userId: string) {
  try {
    await enforceUserRateLimit(userId)
    return null
  } catch (error) {
    return error instanceof UserRateLimitError
      ? ({ ok: false, code: 'limited', resetTime: error.resetTime } as const)
      : ({ ok: false, code: 'unavailable' } as const)
  }
}

async function buildHubState(userId: string): Promise<PersonalHubState> {
  // Status by user id: the caller already ran auth(), which isn't memoised in server actions.
  const [{ linked }, data] = await Promise.all([
    getUserVTOPCredentialStatus(userId),
    readHubSnapshots(userId),
  ])
  return { isLinked: linked, ...data }
}

async function formatAndPersistVTOPResult(
  userId: string,
  command: HubVTOPCommand,
  raw: unknown
): Promise<VTOPFormattedResult> {
  let object: VTOPFormattedResult | null = parseHubCommandResult(command, raw)
  let usage: LanguageModelUsage | null = null
  let modelConfig: ReturnType<typeof getModelConfig> | null = null

  if (!object) {
    modelConfig = getModelConfig('hubVtop')

    await enforceUserRateLimit(userId)
    const response = await generateText({
      model: languageModel('hubVtop'),
      providerOptions: providerOptions('hubVtop'),
      output: Output.object({ schema: vtopResultSchema }),
      ...taskPrompt('hub', { command, raw }),
    })

    object = response.output
    usage = response.usage

    if (!object) {
      throw new Error('Failed to format VTOP response')
    }
  }

  // Independent rows (snapshot, usage log): written together, one round trip instead of two.
  const usageTotals = usage ? normalizeTokenUsage(usage) : null
  await Promise.all([
    upsertVTOPSnapshot(userId, command, object),
    usageTotals
      ? saveTokenUsage({
          userId,
          chatId: null,
          model: modelConfig?.modelId ?? getModelConfig('hubVtop').modelId,
          stepIndex: null,
          inputTokens: usageTotals.inputTokens,
          outputTokens: usageTotals.outputTokens,
          totalTokens: usageTotals.totalTokens,
          meta: { type: 'hub-vtop', command },
        })
      : undefined,
  ])

  return object
}

type VTOPCommandOutcome =
  { ok: true; formatted: VTOPFormattedResult } | Extract<HubVTOPRefreshResult, { ok: false }>

async function executeVTOPCommand(
  userId: string,
  command: HubVTOPCommand
): Promise<VTOPCommandOutcome> {
  const part = campusPart(command)
  if (part) {
    const code = await syncCampus(userId, { parts: [part], force: true })
    if (code === 'ok') {
      const { snapshots } = await readHubSnapshots(userId, [snapshotCommand(part)])
      const saved = snapshots[0]
      if (saved) return { ok: true, formatted: vtopResultSchema.parse(saved) }
    }
    return {
      ok: false,
      requiresCredentials: code === 'link',
      error: code === 'busy' ? 'sync already in progress' : 'could not refresh this part',
    }
  }
  const executeVtop = getToolExecutor(createVITTools(userId), 'queryVTOP')
  if (!executeVtop) {
    throw new Error('VTOP tool is unavailable')
  }

  const raw = await executeVtop({ command }, `vtop-${Date.now()}`)
  // A rejected/missing login must reach the UI as a re-link prompt, not a formatted snapshot.
  if (requiresVtopCredentials(raw)) {
    const record = isRecord(raw) ? raw : {}
    return {
      ok: false,
      requiresCredentials: true,
      ...(typeof record.errorKind === 'string' ? { errorKind: record.errorKind } : {}),
      error: typeof record.error === 'string' ? record.error : 'VTOP credentials required',
    }
  }
  return { ok: true, formatted: await formatAndPersistVTOPResult(userId, command, raw) }
}

export async function refreshVTOPSnapshotAction(
  command: HubVTOPCommand
): Promise<HubVTOPRefreshResult> {
  const result = await runAction(
    { role: 'user', schema: z.enum(VTOP_COMMANDS), limit: limitHub },
    command,
    async ({ id }, value) => ({ ok: true, data: await executeVTOPCommand(id, value) })
  )
  if (!result.ok)
    return {
      ok: false,
      requiresCredentials: false,
      error:
        result.code === 'limited'
          ? 'Please wait before refreshing again.'
          : 'Unable to refresh this snapshot.',
    }
  const outcome = result.data
  if (!outcome.ok) return outcome
  const snapshot = outcome.formatted
  return {
    ok: true,
    snapshot: {
      command,
      title: snapshot.title,
      summary: snapshot.summary,
      formatted_content: snapshot.formatted_content,
      structured_data: toJsonValue(snapshot.structured_data),
      meta: snapshot.meta || null,
      fetchedAt: snapshot.meta?.fetchedAt ?? new Date().toISOString(),
    },
  }
}

/**
 * Commands the proxy's `/sync` accepts (`sync: true` in hub-capabilities.json). `/sync` rejects
 * the whole request if any command isn't batch-syncable, so filter before sending.
 */
const isBatchSyncCommand = (value: string): value is HubVTOPCommand => {
  const command = HUB_COMMANDS.find(candidate => candidate === value)
  return command !== undefined && getHubCapability(command)?.sync === true
}

export async function syncHubSnapshotsBatch(
  requested?: HubVTOPCommand[]
): Promise<Result<HubSyncBatchResult>> {
  const schema = z.array(z.enum(HUB_COMMANDS)).min(1).max(HUB_COMMANDS.length).optional()
  return runAction({ role: 'user', schema, limit: limitHub }, requested, async ({ id }, values) => {
    const commands = [...new Set(values ?? proxyParts(CAMPUS_PARTS))].filter(isBatchSyncCommand)
    if (!commands.length) return { ok: false, code: 'invalid' }
    const updated: HubVTOPCommand[] = []
    const code = await syncSnapshots(
      id,
      commands,
      {
        force: true,
        onPart(part, status) {
          if (!status.error) updated.push(...proxyParts([part]))
        },
      },
      async (command, result) => {
        await formatAndPersistVTOPResult(id, command, result)
        updated.push(command)
      }
    )
    const failed =
      code === 'link'
        ? []
        : commands
            .filter(c => !updated.includes(c))
            .map(command => ({
              command,
              error: code === 'busy' ? 'sync already in progress' : 'could not refresh this part',
            }))
    return {
      ok: true,
      data: {
        state: await buildHubState(id),
        updated,
        failed,
        requiresCredentials: code === 'link',
      },
    }
  })
}

export async function loadPersonalHubState(): Promise<Result<PersonalHubState>> {
  return runAction(
    { role: 'user', schema: z.undefined(), limit: null },
    undefined,
    async ({ id }) => ({ ok: true, data: await buildHubState(id) })
  )
}

const hubTool = z.object({
  toolName: z.string().refine(name => HUB_DIRECT_TOOLS.has(name)),
  args: z
    .record(z.string().max(40), z.union([z.string().max(256), z.boolean(), z.undefined()]))
    .refine(args => Object.keys(args).length <= 10),
})

export async function runHubToolAction(
  toolName: string,
  args: Record<string, unknown> = {}
): Promise<Result<unknown>> {
  return runAction(
    { role: 'user', schema: hubTool, limit: limitHub },
    { toolName, args },
    async ({ id }, input) => {
      const execute = getToolExecutor(
        // Signed-in placement answers are summarised by a model, which this view never shows.
        createVITTools(input.toolName === 'getPlacementInfo' ? '' : id),
        input.toolName
      )
      if (!execute) return { ok: false, code: 'invalid' }
      if (input.toolName === 'getMessMenu') {
        const date = z.iso
          .date()
          .safeParse(
            input.args.date ?? new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })
          )
        if (!date.success) return { ok: false, code: 'invalid' }
        input.args.date = date.data
      }
      try {
        return { ok: true, data: await execute(input.args) }
      } catch (error) {
        if (error instanceof ToolInputError) return { ok: false, code: 'invalid' }
        throw error
      }
    }
  )
}
