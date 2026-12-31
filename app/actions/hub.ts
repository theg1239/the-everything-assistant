'use server'

import * as z from 'zod'
import { runAction, type Result } from '@/lib/action'
import { createVITTools } from '@/lib/tools'
import { getUserVTOPCredentialStatus } from '@/lib/server-vtop-credentials'
import { campusPart, snapshotCommand } from '@/lib/campus/normalize'
import { savedResult } from '@/lib/campus/snapshot'
import { syncCampus } from '@/lib/campus/sync'
import { listHubCapabilities } from '@/lib/hub/capabilities'
import { readHubSnapshots } from '@/lib/hub/snapshots'
import { vtopResultSchema, type VTOPFormattedResult } from '@/lib/hub/vtop-result'
import { getToolExecutor, HUB_DIRECT_TOOLS, ToolInputError } from '@/app/api/chat/lib/tool-helpers'
import { enforceUserRateLimit, UserRateLimitError } from '@/lib/user-rate-limiter'
import { VTOP_COMMANDS } from '@/lib/vtop-schema'
import { upsertVTOPSnapshot } from '@/lib/vtop-snapshots'
import { isRecord, toJsonValue } from '@/lib/json'
import { requiresVtopCredentials } from '@/lib/vtop-errors'
import { type HubVTOPCommand, type HubVTOPRefreshResult, type PersonalHubState } from '@/types/hub'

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
  const [{ linked }, data] = await Promise.all([
    getUserVTOPCredentialStatus(userId),
    readHubSnapshots(userId),
  ])
  return { isLinked: linked, ...data }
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
  if (requiresVtopCredentials(raw)) {
    const record = isRecord(raw) ? raw : {}
    return {
      ok: false,
      requiresCredentials: true,
      ...(typeof record.errorKind === 'string' ? { errorKind: record.errorKind } : {}),
      error: typeof record.error === 'string' ? record.error : 'VTOP credentials required',
    }
  }
  if (!isRecord(raw) || raw.status !== 'completed') {
    const error = isRecord(raw) && (raw.error ?? raw.message)
    return {
      ok: false,
      requiresCredentials: false,
      error: typeof error === 'string' ? error : 'could not refresh this result',
    }
  }
  const title = listHubCapabilities().find(item => item.command === command)?.title ?? command
  const formatted = savedResult(command, title.toLowerCase(), raw, new Date())
  await upsertVTOPSnapshot(userId, command, formatted)
  return { ok: true, formatted }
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
          ? 'too many refreshes. wait a minute and try again.'
          : 'could not refresh this result',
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
      structured_data: toJsonValue(snapshot.structured_data),
      meta: snapshot.meta || null,
      fetchedAt: snapshot.meta?.fetchedAt ?? new Date().toISOString(),
    },
  }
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
