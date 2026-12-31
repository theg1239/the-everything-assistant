import type { ToolCall } from '@/lib/chat-message'
import { isRecord } from '@/lib/json'

type Search = {
  tool: ToolCall
  result: Record<string, unknown>
  papers: unknown[]
  codes: string[]
}

const urlOf = (paper: unknown) => (isRecord(paper) ? paper.url : undefined)

function finished(tool: ToolCall): Search | undefined {
  const { toolName, state, result } = tool
  if (toolName !== 'findPastPapers' || state !== 'result' || !isRecord(result)) return
  if (!Array.isArray(result.papers) || !result.papers.length) return
  const courses = Array.isArray(result.courses) ? result.courses : []
  const codes = courses.flatMap(c => (isRecord(c) && typeof c.code === 'string' ? [c.code] : []))
  return { tool, result, papers: result.papers, codes }
}

function asked(searches: Search[], name: 'examType' | 'year') {
  const values = new Set(searches.map(s => s.tool.args?.[name]).filter(v => typeof v === 'string'))
  return values.size === 1 ? [...values][0] : undefined
}

function combine(searches: Search[]): ToolCall {
  const [first] = searches
  const narrowFirst = searches.toSorted((a, b) => a.papers.length - b.papers.length)
  const papers = [
    ...new Map(narrowFirst.flatMap(s => s.papers).map(p => [urlOf(p) ?? p, p])).values(),
  ]
  const courses = new Map(
    searches.flatMap(s => (s.result.courses as { code: string }[]).map(c => [c.code, c] as const))
  )
  return {
    ...first!.tool,
    result: {
      ...first!.result,
      papers,
      courses: [...courses.values()],
      totalFound: papers.length,
      exam: asked(searches, 'examType'),
      heldIn: asked(searches, 'year'),
    },
  }
}

export function mergePapers(tools: ToolCall[]): ToolCall[] {
  const groups: Search[][] = []
  for (const search of tools.map(finished)) {
    if (!search) continue
    const group = groups.find(g => g.some(s => s.codes.some(code => search.codes.includes(code))))
    if (group) group.push(search)
    else groups.push([search])
  }
  const cards = new Map(groups.map(group => [group[0]!.tool, combine(group)]))
  const merged = new Set(groups.flatMap(group => group.slice(1).map(s => s.tool)))
  return tools.filter(tool => !merged.has(tool)).map(tool => cards.get(tool) ?? tool)
}
