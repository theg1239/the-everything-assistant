import { isRecord } from './json'

export function webSources(toolName: string, output: unknown, seen: Set<string>) {
  if (toolName !== 'webSearch' && toolName !== 'webExtract') return []
  if (!isRecord(output) || !Array.isArray(output.results)) return []
  return output.results.flatMap(result => {
    if (!isRecord(result) || typeof result.url !== 'string') return []
    const url = URL.parse(result.url)
    if (!url || !['http:', 'https:'].includes(url.protocol) || seen.has(url.href)) return []
    seen.add(url.href)
    return [
      {
        type: 'source-url' as const,
        sourceId: url.href,
        url: url.href,
        title: typeof result.title === 'string' ? result.title : url.hostname,
      },
    ]
  })
}
