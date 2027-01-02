import * as z from 'zod'
import { actorFor } from '@/lib/action'
import { listAgentTools, runAgentTool } from '@/lib/agent-tools'
import { ToolInputError } from '@/app/api/chat/lib/tool-helpers'
import { fromOurPage } from '@/lib/http'
import { featureOn } from '@/lib/settings'
import { enforceAgentLimit, UserRateLimitError } from '@/lib/user-rate-limiter'
import { agentToolCall } from '@/types/api/agent-tools'

const headers = { 'Cache-Control': 'private, no-store' }
const refuse = (status: number, error: string) => Response.json({ error }, { status, headers })

async function caller() {
  if (!(await featureOn('agentTools'))) return refuse(503, 'These tools are off right now.')
  const actor = await actorFor('user')
  return actor.ok ? actor.data : refuse(401, 'The student is signed out. Ask them to sign in.')
}

export async function GET() {
  const actor = await caller()
  if (actor instanceof Response) return actor
  return Response.json(await listAgentTools(actor.id), { headers })
}

export async function POST(request: Request) {
  if (!fromOurPage(request)) return refuse(403, 'Only the site’s own page can call this.')
  const actor = await caller()
  if (actor instanceof Response) return actor
  const call = agentToolCall.safeParse(await request.json().catch(() => null))
  if (!call.success) return refuse(400, 'The call could not be read.')
  const { name, input } = call.data
  try {
    await enforceAgentLimit(actor.id)
    return Response.json(
      { text: await runAgentTool(actor.id, name, input, request.signal) },
      { headers }
    )
  } catch (error) {
    if (error instanceof ToolInputError)
      return refuse(
        400,
        error.cause instanceof z.ZodError
          ? z.prettifyError(error.cause)
          : 'There is no such tool, or it takes other input.'
      )
    if (error instanceof UserRateLimitError)
      return refuse(429, 'Too many calls. Wait a minute, then go on.')
    console.error('[agent-tools] failed', name, error instanceof Error ? error.name : 'unknown')
    return refuse(500, 'This did not work just now. Try again once.')
  }
}
