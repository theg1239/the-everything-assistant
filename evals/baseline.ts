import { readFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { mock } from 'node:test'
import { asSchema, type ToolSet } from 'ai'
import { extractTool, searchTool } from '@parallel-web/ai-sdk-tools'
import { getGroupConfig, type GroupId } from '../lib/search/group-config'
import { descriptions, type ToolName } from './descriptions'
import { chatInstructions, memoryMessage, type Session } from './prompts'

// The prompt module imports auth at module scope. Load only schema dependencies
// in this standalone CLI. No production executor is exported or called.
const blocked = /^(?:\.\/server-vtop-credentials|\.\/memory-service|\.\/scrapers\/(?!exam-type)|\.\/(?:feedback|redis|vtop-credential-store|mcp-tokens|ffcs-tool|request-resource|static-data|ai|decisions)$|@\/lib\/runtime)/
const hook = registerHooks({
  resolve(id, context, next) {
    if (blocked.test(id) && context.parentURL?.includes('/lib/') && !context.parentURL.includes('node_modules')) {
      return { shortCircuit: true, url: 'stub:disabled' }
    }
    return next(id, context)
  },
  load(url, context, next) {
    if (url !== 'stub:disabled') return next(url, context)
    return { shortCircuit: true, format: 'commonjs', source: 'module.exports = { memoizeAsync: () => undefined, requestResource: () => undefined }' }
  },
})
const { buildSystemPrompt }: typeof import('../app/api/chat/lib/prompt') = require('../app/api/chat/lib/prompt')
const { createVITTools }: typeof import('../lib/tools') = require('../lib/tools')
hook.deregister()

export const now = new Date('2026-12-31T19:30:00Z')
export type Variant = 'A' | 'B'
export type Context = { guest?: boolean; group?: GroupId; note?: string; linked?: boolean; memoryOff?: boolean }
const guestRoute = readFileSync('app/api/guest-chat/route.ts', 'utf8')
const guestText = guestRoute.match(/'(guest preview mode:[^']+)'/)?.[1]
const guestTools = guestRoute.match(/GUEST_TOOLS[^=]+= new Set\(\[([^\]]+)/)?.[1]?.match(/\w+/g)
if (!guestText || !guestTools) throw Error('Guest configuration changed. Refresh the baseline adapter.')

export function promptFor(variant: Variant, c: Context) {
  const group = c.group ?? 'general'
  const session: Session = c.guest ? { guest: true } : { guest: false, group, linked: c.linked, memoryEnabled: !c.memoryOff }
  const notes = c.note ? [{ id: 'm1', content: c.note, updatedAt: '2026-12-01' }] : []
  if (variant === 'B') return { instructions: chatInstructions(session, now), notes: memoryMessage(session, notes) }

  const web = group === 'web'
  const preferred = { general: undefined, campus: 'campus', papers: 'past-papers', vtop: 'vtop', memory: 'memory', web: 'web-search' }
  mock.timers.enable({ apis: ['Date'], now: now.valueOf() })
  try {
    const { systemMessages: instructions } = buildSystemPrompt({
      prefersWebSearch: web, effectivePreferredTool: preferred[group],
      sessionUser: { isGuest: !!c.guest }, channel: c.guest ? 'guest' : 'web',
      isMemoryEnabled: !c.guest && !c.memoryOff,
      memoryContext: c.note ? `\n<memories>\n  <context>Saved information from previous conversations:</context>\n  <memory_list>\n    <memory id="m1">\n      <content>${c.note}</content>\n      <last_updated>12/1/2026</last_updated>\n    </memory>\n  </memory_list>\n</memories>` : '',
    })
    const extra = c.guest ? guestText : group === 'general' || web ? '' : getGroupConfig(group).systemPrompt
    if (extra) instructions.push({ role: 'system', content: extra })
    return { instructions, notes: [] }
  } finally {
    mock.timers.reset()
  }
}

const registry: ToolSet = { ...createVITTools('fixture'), webSearch: searchTool, webExtract: extractTool }
export const names = Object.keys(descriptions) as ToolName[]

export function offered(c: Context, variant: Variant) {
  if (c.guest) return names.filter(n => guestTools!.includes(n))
  const group = c.group ?? 'general'
  const allowed = getGroupConfig(group).tools
  if (variant === 'A') return names.filter(n => !allowed.length || allowed.includes(n))
  if (group === 'memory') return names.filter(n => !c.memoryOff && n === 'saveMemory')
  return names.filter(n => {
    if (c.memoryOff && n === 'saveMemory') return false
    if (group === 'general' || allowed.includes(n)) return true
    return (group === 'campus' || group === 'web') && (n === 'knowledgeBase' || n === 'webSearch')
  })
}

export async function specification(name: ToolName, variant: Variant) {
  const entry = registry[name]
  if (!entry) throw Error(`Missing tool: ${name}`)
  if (typeof entry.description !== 'string') throw Error(`No static description for ${name}`)
  const schema = asSchema(entry.inputSchema)
  const parameters = structuredClone(await schema.jsonSchema)
  const fields = parameters.properties as Record<string, { description?: string }>
  const draft = descriptions[name]
  if (variant === 'B') {
    for (const [key, value] of Object.entries(draft)) {
      if (key === 'description') continue
      const field = fields[key]
      if (!field) throw Error(`Missing field: ${name}.${key}`)
      field.description = value
    }
    if (name === 'queryVTOP') {
      for (const key of ['username', 'password', 'encryptedPassword', 'sessionKey']) delete fields[key]
    }
  }
  return { description: variant === 'A' ? entry.description : draft.description, parameters, validate: schema.validate }
}
