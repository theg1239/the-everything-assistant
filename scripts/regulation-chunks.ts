import { RecursiveCharacterTextSplitter } from '@langchain/textsplitters'

const heading = /^(\d+(?:\.\d+)*)\.?\s+(.+)$/
const firstWord = (title: string) => title.toLowerCase().match(/[a-z]+/)?.[0]
const footer = /Proceedings of the \d+\w* Academic Council.*$/

export async function regulationChunks(pages: string[], label: string) {
  const lines = pages.flatMap(page =>
    page
      .split('\n')
      .map(line => line.replace(footer, '').trim())
      .filter((line, i) => line && !(i < 2 && /^\d+$/.test(line)))
  )
  const body = lines.lastIndexOf('2. Scope')
  const contents = new Map<string, string>()
  for (const [i, line] of lines.slice(0, body).entries()) {
    const wrapped = /\d$/.test(line) ? line : line + ' ' + lines[i + 1]
    const [, number, title] = /^(\d+(?:\.\d+)+)\s+(.+?)(?:\s+\d+)?$/.exec(wrapped) ?? []
    if (number && title) contents.set(number.replace(/\.0$/, ''), title)
  }
  const sections: { title: string; lines: string[] }[] = []
  for (const line of lines.slice(body)) {
    const [, listed = '', rest = ''] = heading.exec(line) ?? []
    const number =
      contents.has(listed) && firstWord(contents.get(listed)!) === firstWord(rest)
        ? listed
        : [...contents].find(([, title]) => title === rest)?.[0]
    if (number) {
      sections.push({ title: `${number} ${contents.get(number)}`, lines: [] })
      contents.delete(number)
    } else sections.at(-1)?.lines.push(line)
  }
  const splitter = new RecursiveCharacterTextSplitter({ chunkSize: 1000, chunkOverlap: 120 })
  const chunks: string[] = []
  for (const { title, lines } of sections)
    for (const text of await splitter.splitText(lines.join('\n')))
      chunks.push(`${label}, section ${title}\n${text}`)
  return { chunks, sections: sections.map(section => section.title) }
}
