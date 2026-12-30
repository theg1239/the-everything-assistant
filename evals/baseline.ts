import { readFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { asSchema, type ToolSet } from 'ai'
import { descriptions, type ToolName } from '../lib/tool-descriptions'
import { chatInstructions, referenceMessage, type Session } from '../lib/prompts'

// Load only the tool schemas. The CLI runs fixture executors.
const blocked =
  /^(?:\.\/server-vtop-credentials|\.\/memory-service|\.\/scrapers\/(?!exam-type)|\.\/(?:feedback|redis|vtop-credential-store|mcp-tokens|ffcs-tool|request-resource|static-data|ai|decisions)$|@\/lib\/runtime)/
const hook = registerHooks({
  resolve(id, context, next) {
    if (
      blocked.test(id) &&
      context.parentURL?.includes('/lib/') &&
      !context.parentURL.includes('node_modules')
    ) {
      return { shortCircuit: true, url: 'stub:disabled' }
    }
    return next(id, context)
  },
  load(url, context, next) {
    if (url !== 'stub:disabled') return next(url, context)
    return {
      shortCircuit: true,
      format: 'commonjs',
      source:
        'module.exports = { memoizeAsync: () => undefined, requestResource: () => undefined }',
    }
  },
})
const { createVITTools }: typeof import('../lib/tools') = require('../lib/tools')
hook.deregister()

export const now = new Date('2026-12-31T19:30:00Z')
export type Context = { guest?: boolean; note?: string; linked?: boolean; memoryOff?: boolean }
const guestRoute = readFileSync('app/api/guest-chat/route.ts', 'utf8')
const guestTools = guestRoute.match(/GUEST_TOOLS[^=]+= new Set\(\[([^\]]+)/)?.[1]?.match(/\w+/g)
if (!guestTools) throw Error('Guest configuration changed. Refresh the baseline adapter.')

export function promptFor(c: Context) {
  const session: Session = c.guest
    ? { guest: true }
    : { guest: false, linked: c.linked, memoryEnabled: !c.memoryOff }
  const notes = c.note ? [{ id: 'm1', content: c.note, updatedAt: '2026-12-01' }] : []
  return { instructions: chatInstructions(session, now), notes: referenceMessage(session, notes) }
}

const registry: Partial<ToolSet> = createVITTools('fixture', { webEnabled: true })
export const names = Object.keys(descriptions) as ToolName[]

export function offered(c: Context) {
  if (c.guest) return names.filter(n => guestTools!.includes(n))
  return names.filter(name => !c.memoryOff || name !== 'saveMemory')
}

export async function specification(name: ToolName) {
  const entry = registry[name]
  if (!entry) throw Error(`Missing tool: ${name}`)
  if (typeof entry.description !== 'string') throw Error(`No static description for ${name}`)
  const schema = asSchema(entry.inputSchema)
  const parameters = structuredClone(await schema.jsonSchema)
  return { description: entry.description, parameters, validate: schema.validate }
}
