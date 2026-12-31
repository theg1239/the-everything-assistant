import type { ToolCall } from '@/lib/chat-message'
import { cardTitle } from '@/lib/activity'
import { quietTools } from '@/lib/quiet-tools'
import { asRecord, readString } from '../narrow'
import type { Records } from './records'
import { getArtifactConfig, type Result } from './results'

export type Card = { key: string; result: Result; title?: string }

const silent = new Set([
  ...quietTools,
  'musicPlayer',
  'searchCourseCatalog',
  'lookupCourseCode',
  'readDocuments',
  'webSearch',
  'web_search',
  'webExtract',
  'submitFeedback',
  'contributeKnowledge',
])
const unlisted = ['not_enrolled', 'not_listed']
const dismissed = ['cancelled', 'stopped']

const taskOf = (tool: ToolCall) => readString(asRecord(tool.result)?.taskId)

const finished = ({ toolName, result, state }: ToolCall) =>
  state !== 'call' &&
  state !== 'partial-call' &&
  !silent.has(toolName) &&
  !toolName.startsWith('mcp_') &&
  !asRecord(result)?.hidden &&
  !unlisted.includes(readString(asRecord(result)?.errorKind) ?? '') &&
  !(asRecord(result)?.status === 'working' && !asRecord(result)?.taskId)

function noOffers({ toolName, result }: ToolCall) {
  const outer = asRecord(result)
  const statistics = asRecord((asRecord(outer?.data) ?? outer)?.statistics)
  return toolName === 'getPlacementInfo' && String(statistics?.['Total Offers']) === '0'
}

function resultOf({ toolName, toolCallId, args, result: raw, state }: ToolCall): Result {
  const result = asRecord(raw)
  const command = readString(result?.command) || readString(args?.command) || ''
  if (
    toolName === 'queryVTOP' &&
    result?.taskId &&
    Number(result.revision) > 1 &&
    result.status === 'completed' &&
    result.data
  )
    return { type: 'workflow', data: { ...result, toolName, toolCallId } }
  return getArtifactConfig(
    raw ?? (state === 'error' ? { success: false } : null),
    toolName,
    toolCallId,
    command
  )
}

const hasFiles = (result: Result) => 'downloads' in result && !!result.downloads

function nothingToShow({ toolName, result: raw }: ToolCall, result: Result) {
  const record = asRecord(raw)
  if (record?.found === false) return true
  if (record?.status === 'cancelled') return dismissed.includes(readString(record.message) ?? '')
  if (toolName === 'queryVTOP' && record?.taskId)
    return (
      record.status === 'completed' &&
      Number(record.revision) === 1 &&
      !(Array.isArray(record.files) && record.files.length)
    )
  return (
    (result.type === 'general' || result.type === 'records') &&
    !result.data.rows.length &&
    !result.data.tables?.length &&
    !hasFiles(result)
  )
}

const once = <T>(items: readonly T[]) => [
  ...new Map(items.map(item => [JSON.stringify(item), item])).values(),
]

const joinRecords = (a: Records, b: Records): Records => ({
  rows: once([...a.rows, ...b.rows]),
  tables: once([...(a.tables ?? []), ...(b.tables ?? [])]),
  long: a.long || b.long,
})

function joined(a: Result, b: Result): Result | undefined {
  if (a.type === 'syllabus' && b.type === 'syllabus')
    return { ...a, data: once([...a.data, ...b.data]) }
  if (a.type === 'records' && b.type === 'records' && !hasFiles(a) && !hasFiles(b))
    return { type: 'records', data: joinRecords(a.data, b.data) }
  return a.type === 'login' && b.type === 'login' ? a : undefined
}

export function cardsOf(tools: ToolCall[], answered: boolean): Card[] {
  const calls = tools.filter(finished)
  const cards: (Card & { group: string })[] = []
  let linking = false
  calls.forEach((tool, index) => {
    const later = calls.slice(index + 1)
    const task = taskOf(tool)
    if (task && later.some(other => taskOf(other) === task)) return
    if (noOffers(tool) && later.some(other => other.toolName === tool.toolName)) return
    if (asRecord(tool.result)?.status === 'link') {
      if (linking) return
      linking = true
    }
    const result = resultOf(tool)
    if (nothingToShow(tool, result) || (answered && result.type === 'error')) return
    const command = readString(asRecord(tool.result)?.command) || readString(tool.args?.command)
    const group = result.type === 'login' ? 'login' : [tool.toolName, command].join(' ')
    const same = cards.find(card => card.group === group)
    const both = same && joined(same.result, result)
    if (both) same.result = both
    else
      cards.push({
        key: tool.toolCallId,
        group,
        result,
        title: cardTitle(tool.toolName, command ?? ''),
      })
  })
  return cards
}
