import { hasAnswerTag } from '@/lib/answers/detect'
import { registry, type Tag } from './registry'

type Parsed = NonNullable<ReturnType<(typeof registry)[Tag]['parse']>>
export type Block =
  | { kind: 'markdown'; text: string }
  | { kind: 'literal'; text: string }
  | { kind: 'sketch'; key: string; text: string; alt: string; height: number; html: string }
  | ({ kind: 'part'; tag: Tag; key: string; children: Block[] } & Parsed)

function attributes(source: string) {
  const result: Record<string, unknown> = Object.create(null)
  const attr = /\s+([a-zA-Z]\w*)\s*=\s*("(?:[^"\\]|\\.)*"|\{)/y
  let i = 0
  while (i < source.length) {
    attr.lastIndex = i
    const match = attr.exec(source)
    if (!match || Object.hasOwn(result, match[1]!)) return
    const key = match[1]!
    i = attr.lastIndex
    let value = match[2]!
    if (value === '{') {
      const start = i
      let quoted = false,
        depth = 1
      for (; i < source.length && depth; i++) {
        const c = source[i]
        if (quoted && c === '\\') i++
        else if (c === '"') quoted = !quoted
        else if (!quoted && c === '{') depth++
        else if (!quoted && c === '}') depth--
      }
      if (depth) return
      value = source.slice(start, i - 1)
    }
    result[key] = JSON.parse(value)
  }
  return result
}

function readable(attrs?: Record<string, unknown>) {
  if (typeof attrs?.label === 'string') return attrs.label
  const rows = attrs?.items ?? attrs?.rows
  if (!Array.isArray(rows)) return ''
  return rows
    .map(row =>
      [row]
        .flat(2)
        .filter(cell => typeof cell === 'string')
        .join('\n')
    )
    .join('\n\n')
}

export function parseAnswer(content: string) {
  const blocks: Block[] = []
  const inputs = new Map<string, number>()
  let target = blocks
  let fence = ''
  let markdown: string[] = []
  let sketch: { start: number; info: string } | undefined
  const flush = () => {
    const text = markdown.join('\n')
    if (text.trim()) target.push({ kind: 'markdown', text })
    markdown = []
  }
  const lines = content.split(/\r?\n/)
  for (const [index, line] of lines.entries()) {
    const marker = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(line)
    if (fence || marker) {
      if (!fence) {
        fence = marker![1]!
        if (/^\s*sketch\b/.test(marker![2]!)) {
          flush()
          sketch = { start: index, info: marker![2]! }
        }
      } else if (marker?.[1]?.startsWith(fence) && !marker[2]?.trim()) {
        fence = ''
        if (sketch) {
          const { start, info } = sketch
          const alt = /\balt="([^"]*)"/.exec(info)?.[1]?.trim() ?? ''
          const height = Number(/\bheight=(\d+)/.exec(info)?.[1] ?? 280)
          target.push({
            kind: 'sketch',
            key: `${start}-sketch`,
            text: alt,
            alt,
            height: Math.min(Math.max(height, 80), 640),
            html: lines.slice(start + 1, index).join('\n'),
          })
          sketch = undefined
          continue
        }
      }
      if (!sketch) markdown.push(line)
      continue
    }
    if (!hasAnswerTag(line)) {
      markdown.push(line)
      continue
    }
    flush()
    const raw = line.trim()
    if (raw === '</Columns>') {
      target = blocks
      continue
    }
    if (raw.length > 32_768) continue
    const start = /^<([A-Z]\w*)/.exec(raw)
    if (!start) continue
    const tag = start[1]!
    const inner = raw.match(/^<(?:[^">]|"[^"]*")*>([^<]*)/)?.[1]?.trim()
    let attrs
    try {
      if (tag !== 'Ask' && tag !== 'Columns' && raw.endsWith('/>'))
        attrs = attributes(raw.slice(start[0].length, -2).trimEnd())
      else if (raw === '<Columns>') attrs = {}
      else if (tag === 'Ask' && /^<Ask>[^<]+<\/Ask>$/.test(raw)) attrs = { text: inner }
    } catch {}
    const part = attrs && Object.hasOwn(registry, tag) && registry[tag as Tag].parse(attrs)
    if (!part || (tag === 'Columns' && target !== blocks)) {
      if (tag === 'Ask' && raw.startsWith('<Ask>')) continue
      const fallback = inner || readable(attrs)
      if (fallback) target.push({ kind: 'literal', text: fallback })
      continue
    }
    const children: Block[] = []
    const { data } = part
    const key = `${index}-${tag}${'name' in data ? '-' + data.name : ''}`
    if ('name' in data) inputs.set(data.name, data.value)
    target.push({ kind: 'part', tag: tag as Tag, key, children, ...part })
    if (tag === 'Columns') target = children
  }
  flush()
  return { blocks, inputs }
}

export function answerText(content: string, showQuizAnswers = true) {
  if (!hasAnswerTag(content)) return content
  const { blocks, inputs } = parseAnswer(content)
  function plain(block: Block): string {
    if (block.kind !== 'part') return block.text
    if (block.tag === 'Columns') return block.children.map(plain).join('\n')
    return block.plain(inputs, showQuizAnswers)
  }
  return blocks.map(plain).filter(Boolean).join('\n').trim()
}
