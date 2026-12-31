import { RecursiveCharacterTextSplitter } from '@langchain/textsplitters'

export async function knowledgeChunks(text: string) {
  const splitter = new RecursiveCharacterTextSplitter({
    separators: ['\n\n', '\n', ' ', ''],
    chunkSize: 800,
    chunkOverlap: 0,
  })
  const chunks: string[] = []
  let part = ''
  for (const section of text.split(/^(?=##+ )/m)) {
    const [, level, title = '', body = section] = /^(##+) (.+)\n([^]*)$/.exec(section) ?? []
    if (level === '##') part = title
    const heading = level === '##' || !part ? title : `${part}: ${title}`
    for (const piece of await splitter.splitText(body))
      if (!/^# .+$/.test(piece)) chunks.push(heading ? `${heading}\n${piece}` : piece)
  }
  return chunks
}
