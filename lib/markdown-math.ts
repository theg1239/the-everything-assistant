import { fromMarkdown } from 'mdast-util-from-markdown'

/** Markdown consumes the backslashes in TeX delimiters before the math plugin sees them. */
export function normalizeMath(source: string) {
  if (!/\\[[(]/.test(source)) return source

  function convert(text: string) {
    return text.replace(
      /(?<!\\)\\\(([\s\S]*?)\\\)|(?<!\\)\\\[([\s\S]*?)\\\]/g,
      (match, inline, display, offset) => {
        const math = (inline ?? display).trim()
        if (!math) return match
        if (display !== undefined) {
          const line = text.slice(text.lastIndexOf('\n', offset) + 1, offset)
          const end = text.slice(offset + match.length).split('\n', 1)[0]
          if (!line.trim() && !end?.trim()) {
            // The entire display must stay indented inside a numbered step.
            return ['$$', ...math.split('\n'), '$$'].join('\n' + line)
          }
        }
        return '$' + math + '$'
      }
    )
  }

  if (!/[`~]|^ {4}|^\t/m.test(source)) return convert(source)
  let result = ''
  let start = 0
  function visit(
    node: ReturnType<typeof fromMarkdown> | ReturnType<typeof fromMarkdown>['children'][number]
  ) {
    if ((node.type === 'code' || node.type === 'inlineCode') && node.position) {
      const { start: from, end } = node.position
      result += convert(source.slice(start, from.offset)) + source.slice(from.offset, end.offset)
      start = end.offset!
    } else if ('children' in node) node.children.forEach(visit)
  }
  visit(fromMarkdown(source))
  return result + convert(source.slice(start))
}
