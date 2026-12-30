'use client'

import { memo, useMemo } from 'react'
import { ChevronRight, ListChecks } from 'lucide-react'
import { useVTOP } from '@/contexts/vtop-context'
import { asRecord, readString } from './narrow'
import { ArtifactDisplay, type ArtifactDisplayProps } from './artifact-display'
import { getArtifactConfig, lookupLabel, type Result } from './artifacts/results'
export { getArtifactConfig } from './artifacts/results'

export type ToolCallInput = {
  toolName?: string
  toolCallId?: string
  id?: string
  type?: string
  args?: Record<string, unknown>
  result?: unknown
  state?: string
  function?: unknown
}
type Actions = Omit<ArtifactDisplayProps, 'result'>
type ToolCallDisplayProps = Actions & { toolCalls: ToolCallInput[] }

const internal = new Set([
  'knowledgeBase',
  'saveMemory',
  'musicPlayer',
  'askToSignIn',
  'searchCourseCatalog',
  'lookupCourseCode',
])

function commandOf(tool: ToolCallInput) {
  const command = readString(asRecord(tool.result)?.command) || readString(tool.args?.command)
  if (command) return command
  const args = asRecord(tool.function)?.arguments
  try {
    return readString(asRecord(typeof args === 'string' ? JSON.parse(args) : args)?.command) || ''
  } catch {
    return ''
  }
}

function detail(result: Result | null, label: string) {
  if (!result) return 'waiting for a response'
  switch (result.type) {
    case 'error':
      return 'lookup failed'
    case 'login':
      return 'link your account to continue'
    case 'workflow':
      return 'review the next step below'
    case 'papers':
      return (
        [...new Set(result.data.items.map(p => p.archive).filter(Boolean))].join(' · ') ||
        result.data.items.length + ' papers returned'
      )
    case 'attendance':
      return result.data.length === 1 ? '1 course' : result.data.length + ' courses'
    case 'records':
    case 'placements':
    case 'general': {
      if ('downloads' in result && result.downloads) return 'files and links'
      let count = result.data.rows.length
      for (const table of result.data.tables ?? []) count += table.rows.length
      return count ? count + (count === 1 ? ' record' : ' records') : label + ' lookup complete'
    }
    default:
      return label + ' lookup complete'
  }
}

function Lookup({ tool, onLoginClick, onPlacementSearch }: Actions & { tool: ToolCallInput }) {
  const { toolName: name = '', toolCallId, state, result: raw } = tool
  const command = commandOf(tool)
  const label = lookupLabel(name, command)
  const error = state === 'error' || state === 'output-error'
  const pending = !error && raw === undefined && state !== 'result' && state !== 'output-available'
  const result = useMemo(
    () =>
      pending
        ? null
        : getArtifactConfig(raw ?? (error ? { success: false } : null), name, toolCallId, command),
    [pending, raw, error, name, toolCallId, command]
  )
  const login = result?.type === 'login'
  const rejected = login && result.data === 'auth_rejected'
  const failed = error || result?.type === 'error' || rejected
  const searched = name === 'findPastPapers' || name === 'webSearch'
  const verb = pending ? (searched ? 'searching' : 'checking') : searched ? 'searched' : 'checked'
  const summary = failed
    ? 'couldn’t check ' + label
    : login
      ? 'VTOP needs a login'
      : verb + ' ' + label
  const trigger = () =>
    window.dispatchEvent(
      new CustomEvent(rejected ? 'vtopLoginTrigger' : 'vtopOpenCredentials', {
        detail: { command: command || 'data', toolCallId },
      })
    )
  const traceOnly = ['webSearch', 'webExtract', 'submitFeedback', 'contributeKnowledge'].includes(
    name
  )
  return (
    <div className="min-w-0 [overflow-wrap:anywhere]">
      <details
        key={pending ? 'running' : 'finished'}
        className="group/trace text-sm text-muted-foreground"
      >
        <summary className="flex min-h-11 w-fit cursor-pointer list-none items-center gap-2 [&::-webkit-details-marker]:hidden">
          <ListChecks size={17} className="shrink-0" aria-hidden />
          <span role="status">{summary}</span>
          <ChevronRight size={14} className="shrink-0 group-open/trace:rotate-90" aria-hidden />
        </summary>
        <div className="pb-2 pl-5">
          {detail(result, label)}
          {traceOnly && result?.type === 'general' && !!result.data.rows.length && (
            <ArtifactDisplay result={result} />
          )}
        </div>
      </details>
      {result && (!traceOnly || failed) && (
        <ArtifactDisplay
          result={result}
          onPlacementSearch={onPlacementSearch}
          onLoginClick={onLoginClick ? trigger : undefined}
        />
      )}
    </div>
  )
}

export const ToolCallDisplay = memo(function ToolCallDisplay({
  toolCalls,
  ...actions
}: ToolCallDisplayProps) {
  const { getToolResult } = useVTOP()
  const calls = new Map<string, ToolCallInput>()
  for (const [index, tool] of toolCalls.entries()) {
    const name = tool.toolName || ''
    if (internal.has(name) || name.startsWith('mcp_') || asRecord(tool.result)?.hidden) continue
    const key = name + ':' + (tool.toolCallId || tool.id || index)
    const current = calls.get(key)
    if (current && (current.result !== undefined || tool.result === undefined)) continue
    const updated =
      name === 'queryVTOP' && tool.toolCallId ? getToolResult(tool.toolCallId) : undefined
    if (updated && asRecord(updated.result)?.hidden) continue
    calls.set(key, updated ? { ...tool, result: updated.result, state: 'result' } : tool)
  }
  if (!calls.size) return null
  return (
    <div className="min-w-0 space-y-2">
      {Array.from(calls, ([key, tool]) => (
        <Lookup key={key} tool={tool} {...actions} />
      ))}
    </div>
  )
})
