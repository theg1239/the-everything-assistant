const rule = /^\s*\|?\s*:?-{2,}:?\s*(?:\|\s*:?-{2,}:?\s*)+\|?\s*$/
const cells = (row: string) =>
  row
    .trim()
    .replace(/^\||(?<!\\)\|$/g, '')
    .split(/(?<!\\)\|/)

export function mendTables(source: string) {
  if (!/\|\s*:?--/.test(source)) return source
  let fence = ''
  const lines = source.split('\n')
  return lines
    .map((line, i) => {
      const mark = /^\s*(`{3,}|~{3,})/.exec(line)?.[1]
      if (fence) {
        if (mark?.startsWith(fence)) fence = ''
        return line
      }
      if (mark) fence = mark
      const above = lines[i - 1]
      if (mark || !above?.includes('|') || !rule.test(line)) return line
      const wanted = cells(above).length
      const found = cells(line)
      if (found.length === wanted) return line
      const row = Array.from({ length: wanted }, (_, n) => found[n] ?? '---')
      return `|${row.join('|')}|`
    })
    .join('\n')
}
