const course = /^Module-([^_]+)_(.+)$/
const mark = /_[0-9a-f]{8}(?:_\d+)?$/
const archive = /^M([^_]+)_T[^_]+_(.+)_\d+$/

export function readFileName(name: string) {
  const [, whole = name, type = ''] = /^(.+)\.(\w{1,5})$/.exec(name) ?? []
  const [, unit, rest = whole] = archive.exec(whole) ?? course.exec(whole.replace(mark, '')) ?? []
  const title = rest === whole ? whole.replace(mark, '') : rest
  return {
    title: title.replaceAll('_', ' ').replace(/\s+/g, ' ').trim(),
    module: unit,
    type: type.toUpperCase(),
  }
}
