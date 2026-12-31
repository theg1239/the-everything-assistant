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

const spansYears = ({ tool: { args } }: Search) => !!args?.lastYear && args.lastYear !== args.year

const courseOf = (paper: unknown) => (isRecord(paper) ? paper.courseCode : undefined)

function only(codes: string[], { tool, result, papers }: Search): Search {
  const inside = (code: unknown) => typeof code === 'string' && codes.includes(code)
  const courses = (result.courses as { code: string }[]).filter(({ code }) => inside(code))
  return {
    tool,
    result: { ...result, courses },
    papers: papers.filter(paper => inside(courseOf(paper))),
    codes: courses.map(({ code }) => code),
  }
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
      heldIn: searches.some(spansYears) ? undefined : asked(searches, 'year'),
    },
  }
}

const narrows = (search: Search, group: Search[]) =>
  group.every(({ codes }) => search.codes.length < codes.length) &&
  search.codes.every(code => group.some(({ codes }) => codes.includes(code)))

export function mergePapers(tools: ToolCall[]): ToolCall[] {
  const groups: Search[][] = []
  for (const search of tools.map(finished)) {
    if (!search) continue
    const group = groups.find(g => g.some(s => s.codes.some(code => search.codes.includes(code))))
    if (!group) groups.push([search])
    else if (narrows(search, group))
      group.splice(
        0,
        group.length,
        ...group.map(s => only(search.codes, s)).filter(s => s.papers.length),
        search
      )
    else group.push(search)
  }
  if (!groups.length) return tools
  const cards = new Map(groups.map(group => [group[0]!.tool, combine(group)]))
  return tools.flatMap(tool =>
    tool.toolName === 'findPastPapers' && tool.state === 'result' ? (cards.get(tool) ?? []) : tool
  )
}
