'use client'

import { memo, useMemo } from 'react'
import { Checklist } from '@/components/icons'
import { isVtopTool } from '@/lib/sanitize-tools'
import { quietTools } from '@/lib/quiet-tools'
import { asRecord, readString } from './narrow'
import { Thinking } from './ui/pending'
import { SourceUrlPart } from './message-parts/source-url-part'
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

const internal = new Set([...quietTools, 'musicPlayer', 'searchCourseCatalog', 'lookupCourseCode'])

const unlisted = new Set(['not_enrolled', 'not_listed'])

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
      return 'link VTOP to continue'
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
  const searched = ['findPastPapers', 'webSearch', 'web_search'].includes(name)
  const reads = name === 'readDocuments'
  const verb = pending
    ? searched
      ? 'searching'
      : reads
        ? 'reading'
        : 'checking'
    : searched
      ? 'searched'
      : 'checked'
  const summary = failed
    ? 'couldn’t check ' + label
    : login
      ? 'VTOP needs a login'
      : verb + ' ' + label
  if (isVtopTool(name) && raw && asRecord(raw)?.status === 'working' && !asRecord(raw)?.taskId)
    return (
      <p className="text-sm">
        <Thinking>{readString(asRecord(raw)?.message)}</Thinking>
      </p>
    )
  const resumed = asRecord(raw)
  if (
    name === 'queryVTOP' &&
    resumed?.taskId &&
    Number(resumed.revision) > 1 &&
    resumed.status === 'completed' &&
    resumed.data
  )
    return (
      <ArtifactDisplay
        result={{ type: 'workflow', data: { ...resumed, toolName: name, toolCallId } }}
      />
    )
  if (result?.type === 'workflow') return <ArtifactDisplay result={result} />
  const traceOnly = [
    'webSearch',
    'web_search',
    'webExtract',
    'submitFeedback',
    'contributeKnowledge',
  ].includes(name)
  return (
    <div className="min-w-0 [overflow-wrap:anywhere]">
      <details
        key={pending ? 'running' : 'finished'}
        className="group/trace text-sm text-muted-foreground"
      >
        <summary className="flex min-h-11 w-fit cursor-pointer list-none hover:text-foreground items-center gap-2 [&::-webkit-details-marker]:hidden">
          {pending ? (
            <Thinking>{summary}</Thinking>
          ) : (
            <>
              <Checklist size={17} className="shrink-0" aria-hidden />
              <span role="status">{summary}</span>
            </>
          )}
        </summary>
        <div className="pb-2 pl-5">
          {name === 'web_search' && result?.type === 'general'
            ? result.data.rows.map(
                row => row.href && <SourceUrlPart key={row.href} url={row.href} title={row.title} />
              )
            : detail(result, label)}
          {name !== 'web_search' &&
            traceOnly &&
            result?.type === 'general' &&
            !!result.data.rows.length && <ArtifactDisplay result={result} />}
        </div>
      </details>
      {result && (!traceOnly || failed) && (
        <ArtifactDisplay
          result={result}
          onPlacementSearch={onPlacementSearch}
          onLoginClick={onLoginClick}
        />
      )}
    </div>
  )
}

function foundNothing(tool: ToolCallInput) {
  if (asRecord(tool.result)?.found === false) return true
  if (!tool.result || tool.state === 'error' || tool.state === 'output-error') return false
  const result = getArtifactConfig(
    tool.result,
    tool.toolName ?? '',
    tool.toolCallId,
    commandOf(tool)
  )
  return (
    (result?.type === 'general' || result?.type === 'records') &&
    !result.data.rows.length &&
    !result.data.tables?.length &&
    !('downloads' in result && result.downloads)
  )
}

function readQuietly(tool: ToolCallInput) {
  const result = asRecord(tool.result)
  if (tool.toolName === 'queryVTOP' && result?.taskId) {
    return (
      result.status === 'completed' &&
      Number(result.revision) === 1 &&
      !(Array.isArray(result.files) && result.files.length)
    )
  }
  return foundNothing(tool)
}

const lookedAt = ['webSearch', 'web_search', 'webExtract']
const settled = (tool: ToolCallInput) =>
  lookedAt.includes(tool.toolName ?? '') &&
  !!tool.result &&
  tool.state !== 'error' &&
  tool.state !== 'output-error' &&
  asRecord(tool.result)?.success !== false

function WebTrace({ tools }: { tools: ToolCallInput[] }) {
  const pages = new Map(
    tools.flatMap(({ toolName = '', toolCallId, result }) => {
      const found = getArtifactConfig(result, toolName, toolCallId, '')
      const rows = found?.type === 'general' ? found.data.rows : []
      return rows.flatMap(({ href, title }) => (href ? [[href, title] as const] : []))
    })
  )
  return (
    <details className="text-sm text-muted-foreground">
      <summary className="flex min-h-11 w-fit cursor-pointer list-none items-center gap-2 hover:text-foreground [&::-webkit-details-marker]:hidden">
        <Checklist size={17} className="shrink-0" aria-hidden />
        <span role="status">searched the web</span>
      </summary>
      <div className="pb-2 pl-5">
        {[...pages].map(([url, title]) => (
          <SourceUrlPart key={url} url={url} title={title} />
        ))}
      </div>
    </details>
  )
}

function superseded(tool: ToolCallInput) {
  const result = asRecord(tool.result)
  const statistics = asRecord((asRecord(result?.data) ?? result)?.statistics)
  return tool.toolName === 'getPlacementInfo' && String(statistics?.['Total Offers']) === '0'
}

export const ToolCallDisplay = memo(function ToolCallDisplay({
  toolCalls,
  ...actions
}: ToolCallDisplayProps) {
  const calls = new Map<string, ToolCallInput>()
  for (const [index, tool] of toolCalls.entries()) {
    const name = tool.toolName || ''
    if (internal.has(name) || name.startsWith('mcp_') || asRecord(tool.result)?.hidden) continue
    if (name === 'readDocuments' && tool.result !== undefined) continue
    if (unlisted.has(readString(asRecord(tool.result)?.errorKind) ?? '')) continue
    const key = name + ':' + (tool.toolCallId || tool.id || index)
    const current = calls.get(key)
    if (current && (current.result !== undefined || tool.result === undefined)) continue
    calls.set(key, tool)
  }
  const taskOf = (tool: ToolCallInput) => readString(asRecord(tool.result)?.taskId)
  const lastOf = new Map([...calls].map(([key, tool]) => [taskOf(tool), key]))
  for (const [key, tool] of calls)
    if (taskOf(tool) && lastOf.get(taskOf(tool)) !== key) calls.delete(key)
  const names = [...calls]
  for (const [index, [key, tool]] of names.entries())
    if (
      superseded(tool) &&
      names.slice(index + 1).some(([, later]) => later.toolName === tool.toolName)
    )
      calls.delete(key)
  if (!calls.size) return null
  const web = [...calls.values()].filter(settled)
  if (web.length > 1) for (const [key, tool] of calls) if (web.includes(tool)) calls.delete(key)
  const quiet = [...calls.values()].filter(readQuietly)
  const labelOf = (tool: ToolCallInput) => lookupLabel(tool.toolName ?? '', commandOf(tool))
  const read = new Set(
    quiet
      .filter(
        tool => tool.toolName !== 'queryVTOP' || asRecord(tool.result)?.status === 'completed'
      )
      .map(labelOf)
  )
  for (const tool of calls.values()) if (!quiet.includes(tool)) read.delete(labelOf(tool))
  const links = [...calls].filter(([, tool]) => asRecord(tool.result)?.status === 'link').slice(1)
  for (const [key] of links) calls.delete(key)
  return (
    <div className="min-w-0 space-y-2">
      {!!read.size && (
        <p className="flex items-center gap-2 py-1 text-sm text-muted-foreground">
          <Checklist size={17} className="shrink-0" aria-hidden />
          checked {[...read].join(', ')}
        </p>
      )}
      {web.length > 1 && <WebTrace tools={web} />}
      {Array.from(
        calls,
        ([key, tool]) => !quiet.includes(tool) && <Lookup key={key} tool={tool} {...actions} />
      )}
    </div>
  )
})
