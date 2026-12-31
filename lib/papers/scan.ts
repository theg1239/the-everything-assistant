import { inflateSync } from 'node:zlib'
import {
  decodePDFRawStream,
  PDFArray,
  PDFDict,
  PDFDocument,
  PDFName,
  PDFRawStream,
  type PDFPage,
} from 'pdf-lib'

type Matrix = [number, number, number, number, number, number]

const MAX_PAGES = 20
const COVERS = 0.9
const OTHER_MARKS = new Set(['BT', 'BI', 'sh', 'S', 's', 'f', 'F', 'f*', 'B', 'B*', 'b', 'b*'])
const name = (value: string) => PDFName.of(value)

const times = (m: Matrix, n: Matrix): Matrix => [
  m[0] * n[0] + m[1] * n[2],
  m[0] * n[1] + m[1] * n[3],
  m[2] * n[0] + m[3] * n[2],
  m[2] * n[1] + m[3] * n[3],
  m[4] * n[0] + m[5] * n[2] + n[4],
  m[4] * n[1] + m[5] * n[3] + n[5],
]

function drawing(page: PDFPage) {
  const contents = page.node.Contents()
  const streams = contents instanceof PDFArray ? contents.asArray() : contents ? [contents] : []
  return streams
    .map(stream => page.doc.context.lookup(stream))
    .map(stream =>
      stream instanceof PDFRawStream
        ? Buffer.from(decodePDFRawStream(stream).decode()).toString('latin1')
        : ''
    )
    .join('\n')
}

function placedOn(page: PDFPage) {
  const placed: { image: string; at: Matrix }[] = []
  let others = false
  const saved: Matrix[] = []
  let now: Matrix = [1, 0, 0, 1, 0, 0]
  let before: string[] = []
  for (const word of drawing(page).match(/\/[^\s/[\]()<>]+|[^\s/[\]()<>]+/g) ?? []) {
    if (word === 'q') saved.push(now)
    else if (word === 'Q') now = saved.pop() ?? now
    else if (word === 'cm') {
      const [a = 1, b = 0, c = 0, d = 1, e = 0, f = 0] = before.slice(-6).map(Number)
      now = times([a, b, c, d, e, f], now)
    } else if (word === 'Do') placed.push({ image: before.at(-1)?.slice(1) ?? '', at: now })
    else {
      others ||= OTHER_MARKS.has(word)
      before = [...before.slice(-5), word]
      continue
    }
    before = []
  }
  return { placed, alone: placed.length === 1 && !others }
}

function jpegOf(page: PDFPage) {
  if (page.getRotation().angle % 360) return null
  const { width, height } = page.getSize()
  const images = page.node.Resources()?.lookupMaybe(name('XObject'), PDFDict)
  const { placed, alone } = placedOn(page)
  const scan = placed.find(
    ({ at: [a, b, c, d] }) =>
      !b &&
      !c &&
      a > 0 &&
      d > 0 &&
      (alone || Math.min(a, width) * Math.min(d, height) >= COVERS * width * height)
  )
  const image = scan && images?.lookup(name(scan.image))
  if (!(image instanceof PDFRawStream) || image.dict.has(name('Decode'))) return null
  if (image.dict.lookup(name('ColorSpace')) === name('DeviceCMYK')) return null
  const filters = String(image.dict.lookup(name('Filter')))
    .match(/\w+/g)
    ?.join(' ')
  if (filters === 'DCTDecode') return image.contents
  return filters === 'FlateDecode DCTDecode' ? inflateSync(image.contents) : null
}

export async function scannedPages(data: Uint8Array) {
  try {
    const file = await PDFDocument.load(data, { updateMetadata: false })
    if (file.getPageCount() > MAX_PAGES) return null
    const pages = file.getPages().map(jpegOf)
    return pages.every(page => page !== null) ? pages : null
  } catch {
    return null
  }
}
