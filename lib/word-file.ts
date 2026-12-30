import { strFromU8, unzipSync } from 'fflate'

const MAX_XML = 12 * 1024 * 1024
const MAX_TEXT = 120_000
const MAX_PICTURE = 2 * 1024 * 1024
const MAX_PICTURES = 8

const entities: Record<string, string> = { lt: '<', gt: '>', quot: '"', apos: "'", amp: '&' }
const decode = (text: string) =>
  text.replace(/&(?:#x([\da-f]+)|#(\d+)|(lt|gt|quot|apos|amp));/gi, (whole, hex, number, name) => {
    if (name) return entities[name.toLowerCase()] ?? whole
    const code = hex ? parseInt(hex, 16) : Number(number)
    return code <= 0x10ffff ? String.fromCodePoint(code) : ''
  })

export function wordText(xml: string) {
  let text = ''
  let cell = 0
  const tags = /<(\/?)([\w:]+)([^>]*?)(\/?)>([^<]*)/g
  const body = xml.replace(/<mc:Fallback[\s>][\s\S]*?<\/mc:Fallback>/g, '')
  for (const [, closing, name, attributes = '', empty, inside = ''] of body.matchAll(tags)) {
    if (closing) {
      if (name === 'w:p') text += cell ? ' ' : '\n'
      else if (name === 'w:tr') text += '\n'
      else if (name === 'w:tc') {
        cell--
        text = text.trimEnd() + ' | '
      }
    } else if (name === 'w:tc' && !empty) cell++
    else if (name === 'w:tab') text += '\t'
    else if (name === 'w:br' || name === 'w:cr') text += '\n'
    else if (name === 'w:pStyle') {
      const level = attributes.match(/w:val="Heading\s?([1-6])"/i)?.[1]
      if (level) text += '#'.repeat(Number(level)) + ' '
    } else if (name === 'w:numPr') text += '- '
    else if ((name === 'w:t' || name === 'm:t') && !empty) text += decode(inside)
  }
  return text
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

const pictureTypes: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
}
const pictureType = (name: string) =>
  pictureTypes[name.match(/^word\/media\/[^/]+\.(\w+)$/)?.[1]?.toLowerCase() ?? '']

export function readWord(bytes: Uint8Array) {
  let pictures = 0
  const files = unzipSync(bytes, {
    filter: ({ name, originalSize }) =>
      name === 'word/document.xml'
        ? originalSize <= MAX_XML
        : !!pictureType(name) && originalSize <= MAX_PICTURE && pictures++ < MAX_PICTURES,
  })
  const document = files['word/document.xml']
  if (!document) return null
  const text = wordText(strFromU8(document))
  return {
    text: text.length > MAX_TEXT ? text.slice(0, MAX_TEXT) + '\n[the rest is left out]' : text,
    pictures: Object.entries(files).flatMap(([name, data]) => {
      const mediaType = pictureType(name)
      return mediaType ? [{ data, mediaType }] : []
    }),
  }
}

export async function isWordFile(file: Blob) {
  const start = new Uint8Array(await file.slice(0, 4).arrayBuffer())
  if (String.fromCharCode(...start) !== 'PK\x03\x04') return false
  const end = new Uint8Array(await file.slice(Math.max(0, file.size - 65_536)).arrayBuffer())
  return strFromU8(end, true).includes('word/document.xml')
}
