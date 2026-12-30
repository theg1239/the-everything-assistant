'use server'

import { generateText, Output, type LanguageModelUsage } from 'ai'
import * as z from 'zod'
import { runAction, type Result } from '@/lib/action'
import { createVITTools } from '@/lib/tools'
import { getUserVTOPCredentials, getUserVTOPCredentialStatus } from '@/lib/server-vtop-credentials'
import { mapWithConcurrency } from '@/lib/concurrency'
import { readHubSnapshots } from '@/lib/hub/snapshots'
import { getHubCapability } from '@/lib/hub/capabilities'
import { vtopResultSchema, type VTOPFormattedResult } from '@/lib/hub/vtop-result'
import { getToolExecutor, HUB_DIRECT_TOOLS, ToolInputError } from '@/app/api/chat/lib/tool-helpers'
import { parseHubCommandResult } from '@/lib/hub/parsers'
import type { RawVTOPResult } from '@/lib/hub/parsers/attendance'
import { defaultProviderOptions, languageModel } from '@/lib/ai'
import { enforceUserRateLimit, UserRateLimitError } from '@/lib/user-rate-limiter'
import { callVtopSync, vtopProxyHeaders, VTOP_COMMANDS } from '@/lib/vtop-proxy'
import { saveTokenUsage } from '@/lib/db'
import { normalizeTokenUsage } from '@/lib/token-usage'
import { upsertVTOPSnapshot } from '@/lib/vtop-snapshots'
import { isRecord, toJsonValue } from '@/lib/json'
import { requiresVtopCredentials, STALE_CREDENTIAL_ERROR_KINDS } from '@/lib/vtop-errors'
import { getModelConfig } from '@/lib/model-registry'
import {
  HUB_COMMANDS,
  type HubSyncBatchResult,
  type HubVTOPCommand,
  type HubVTOPRefreshResult,
  type PersonalHubState,
} from '@/types/hub'

/** Lenient read of a VTOP tool/proxy payload: wrong-typed fields become undefined. */
const rawVTOPResultSchema = z
  .object({
    success: z.boolean().optional().catch(undefined),
    command: z.string().optional().catch(undefined),
    data: z.unknown(),
    output: z.string().optional().catch(undefined),
    raw: z.boolean().optional().catch(undefined),
    message: z.string().optional().catch(undefined),
    structured_data: z.unknown(),
    meta: z.unknown(),
  })
  .loose()

const toRawVTOPResult = (value: unknown): RawVTOPResult | null => {
  const parsed = rawVTOPResultSchema.safeParse(value)
  return parsed.success ? parsed.data : null
}

/** `POST {VTOP_PROXY_URL}/sync` response; malformed entries are dropped. */
const proxySyncEntrySchema = z.object({
  command: z.string(),
  success: z.boolean(),
  result: z.unknown(),
  error: z.unknown(),
  errorKind: z.string().optional().catch(undefined),
})

/** Proxy error kinds that mean the stored VTOP login is missing or was rejected. */
const CREDENTIAL_ERROR_KINDS = STALE_CREDENTIAL_ERROR_KINDS

const parseProxySyncResults = (value: unknown) => {
  const results =
    typeof value === 'object' && value !== null && 'results' in value ? value.results : undefined
  if (!Array.isArray(results)) return []
  return results.flatMap(entry => {
    const parsed = proxySyncEntrySchema.safeParse(entry)
    return parsed.success ? [parsed.data] : []
  })
}

const HUB_CORE_COMMANDS: HubVTOPCommand[] = [
  'profile',
  'timetable',
  'attendance',
  'marks',
  'cgpa',
  'exams',
  'da',
]

/**
 * Snapshot formatting/persisting (and the per-command fallback refresh, each a VTOP proxy call
 * plus possibly an LLM call) run in parallel, capped so a long client-supplied command list
 * can't fan out unbounded proxy/model calls or exhaust the DB pool.
 */
const HUB_SYNC_CONCURRENCY = 4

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
  const rawResult = toRawVTOPResult(raw)
  let object: VTOPFormattedResult | null = rawResult
    ? parseHubCommandResult(command, rawResult)
    : null
  let usage: LanguageModelUsage | null = null
  let modelConfig: ReturnType<typeof getModelConfig> | null = null

  if (!object) {
    const prompt = [
      'You format VTOP portal JSON into a structured digest for the personalized hub.',
      `Command: ${command}`,
      'Return valid JSON that matches the provided schema. Preserve all critical data points.',
      'Raw JSON:',
      JSON.stringify(raw || {}, null, 2),
    ].join('\n')

    modelConfig = getModelConfig('hubVtop')

    await enforceUserRateLimit(userId)
    const response = await generateText({
      model: languageModel('hubVtop'),
      providerOptions: defaultProviderOptions,
      output: Output.object({ schema: vtopResultSchema }),
      prompt,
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
      fetchedAt: new Date().toISOString(),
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

const proxyErrorSchema = z
  .object({
    error: z.string().optional().catch(undefined),
    errorKind: z.string().optional().catch(undefined),
    requiresCredentials: z.boolean().optional().catch(undefined),
  })
  .loose()

/**
 * Refreshes several hub snapshots with ONE proxy `/sync` call (one VTOP login), instead of
 * the client calling `refreshVTOPSnapshotAction` per command — server actions from one client
 * run one at a time, so that was up to N sequential round trips. Never throws for VTOP-side
 * failures: credential problems come back as `requiresCredentials` so the UI can prompt a
 * re-link, other per-command failures as `failed`.
 */
export async function syncHubSnapshotsBatch(
  requested?: HubVTOPCommand[]
): Promise<Result<HubSyncBatchResult>> {
  const schema = z.array(z.enum(HUB_COMMANDS)).min(1).max(HUB_COMMANDS.length).optional()
  return runAction({ role: 'user', schema, limit: limitHub }, requested, async ({ id }, values) => {
    const commands = [...new Set(values ?? HUB_CORE_COMMANDS)].filter(isBatchSyncCommand)
    if (!commands.length) return { ok: false, code: 'invalid' }
    return { ok: true, data: await syncSnapshots(id, commands, values === undefined) }
  })
}

async function syncSnapshots(
  userId: string,
  commands: HubVTOPCommand[],
  manual: boolean
): Promise<HubSyncBatchResult> {
  const result = (partial: Omit<HubSyncBatchResult, 'state'>) =>
    buildHubState(userId).then(state => ({ state, ...partial }))

  // Fails here (clear server error) when the proxy key is missing in production.
  const proxyHeaders = vtopProxyHeaders()
  const creds = await getUserVTOPCredentials(userId)
  if (!creds) return result({ updated: [], failed: [], requiresCredentials: true })

  const fallback = async () => {
    const updated: HubVTOPCommand[] = []
    const failed: HubSyncBatchResult['failed'] = []
    let requiresCredentials = false
    await mapWithConcurrency(commands, HUB_SYNC_CONCURRENCY, async command => {
      try {
        const outcome = await executeVTOPCommand(userId, command)
        if (outcome.ok) updated.push(command)
        else if (outcome.requiresCredentials) requiresCredentials = true
      } catch {
        failed.push({ command, error: 'Unable to refresh snapshot' })
      }
    })
    return result({ updated, failed, requiresCredentials })
  }

  let response
  try {
    response = await callVtopSync(creds, commands, proxyHeaders)
  } catch (error) {
    if (manual) return fallback()
    console.error('[hub/actions] batch sync request failed', error)
    const failed = commands.map(command => ({ command, error: 'VTOP proxy unreachable' }))
    return result({ updated: [], failed, requiresCredentials: false })
  }
  const { payload } = response
  const topLevel = proxyErrorSchema.safeParse(payload)
  const topLevelCredentialError =
    topLevel.success &&
    (topLevel.data.requiresCredentials === true ||
      CREDENTIAL_ERROR_KINDS.has(topLevel.data.errorKind ?? ''))

  if (!response.ok) {
    if (manual && !topLevelCredentialError && response.status >= 500) return fallback()
    const info = topLevel
    const requiresCredentials = topLevelCredentialError
    const error = (info.success && info.data.error) || `proxy sync failed: ${response.status}`
    console.error(
      '[hub/actions] batch sync failed',
      response.status,
      info.success ? info.data.errorKind : null
    )
    return result({
      updated: [],
      failed: requiresCredentials ? [] : commands.map(command => ({ command, error })),
      requiresCredentials,
    })
  }

  const entries = parseProxySyncResults(payload)
  // One login serves the whole batch: a credential failure on any entry (or at the top level
  // of a 200 response) means the stored login is bad, so prompt a re-link instead.
  if (
    topLevelCredentialError ||
    entries.some(entry => CREDENTIAL_ERROR_KINDS.has(entry.errorKind ?? ''))
  ) {
    return result({ updated: [], failed: [], requiresCredentials: true })
  }
  if (manual && !entries.length) return fallback()
  const updated: HubVTOPCommand[] = []
  const failed: HubSyncBatchResult['failed'] = []
  // Formatting may call the model and each entry upserts its own row: independent, bounded.
  await mapWithConcurrency(commands, HUB_SYNC_CONCURRENCY, async command => {
    const entry = entries.find(candidate => candidate.command === command)
    if (!entry || !entry.success || entry.result === undefined) {
      failed.push({ command, error: typeof entry?.error === 'string' ? entry.error : 'no result' })
      return
    }
    try {
      await formatAndPersistVTOPResult(userId, command, entry.result)
      updated.push(command)
    } catch (error) {
      console.error('[hub/actions] failed to store sync result', command, error)
      failed.push({ command, error: 'failed to store result' })
    }
  })

  return result({ updated, failed, requiresCredentials: false })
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
      const execute = getToolExecutor(createVITTools(id), input.toolName)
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
