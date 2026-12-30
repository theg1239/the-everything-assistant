import assert from 'node:assert/strict'
import test from 'node:test'
import { strToU8, zipSync } from 'fflate'
import { isWordFile, readWord, wordText } from '../lib/word-file'
import { isOldWord, isWord, WORD } from '../lib/word-type'

const p = (text: string, style = '') => `<w:p>${style}<w:r><w:t>${text}</w:t></w:r></w:p>`
const document = (body: string) => `<w:document><w:body>${body}</w:body></w:document>`

test('headings, lists, tables, maths and other alphabets come through as text', () => {
  const cell = (text: string) => `<w:tc><w:tcPr/>${p(text)}</w:tc>`
  const xml = document(
    p('Unit 1', '<w:pPr><w:pStyle w:val="Heading1"/></w:pPr>') +
      p('first', '<w:pPr><w:numPr><w:ilvl w:val="0"/></w:numPr></w:pPr>') +
      `<w:tbl><w:tr>${cell('fee')}${cell('₹500')}</w:tr></w:tbl>` +
      p('a &lt; b &amp;amp; नमस्ते &#x20B9;') +
      '<w:p><m:oMath><m:r><m:t>x²</m:t></m:r></m:oMath></w:p>' +
      '<w:p><w:del><w:r><w:delText>gone</w:delText></w:r></w:del></w:p>' +
      `<mc:AlternateContent><mc:Choice>${p('box')}</mc:Choice><mc:Fallback>${p('box')}</mc:Fallback></mc:AlternateContent>`
  )
  assert.equal(wordText(xml), '# Unit 1\n- first\nfee | ₹500 |\na < b &amp; नमस्ते ₹\nx²\n\nbox')
})

test('a Word file gives its text and pictures, and anything else is refused', async () => {
  const picture = new Uint8Array([1, 2, 3])
  const files = {
    '[Content_Types].xml': strToU8('<Types/>'),
    'word/document.xml': strToU8(document(p('hello'))),
    'word/media/image1.png': picture,
    'word/media/chart.emf': picture,
  }
  const bytes = zipSync(files)
  assert.equal(await isWordFile(new Blob([bytes])), true)
  assert.deepEqual(readWord(bytes), {
    text: 'hello',
    pictures: [{ data: picture, mediaType: 'image/png' }],
  })
  const other = zipSync({ 'xl/workbook.xml': strToU8('<x/>') })
  assert.equal(await isWordFile(new Blob([other])), false)
  assert.equal(await isWordFile(new Blob(['word/document.xml'])), false)
  assert.equal(readWord(other), null)
})

test('a long document is cut and says so', () => {
  const bytes = zipSync({ 'word/document.xml': strToU8(document(p('a'.repeat(200_000)))) })
  const { text } = readWord(bytes)!
  assert.ok(text.length < 121_000)
  assert.match(text, /the rest is left out/)
})

test('old and new Word files are told apart by name or type', () => {
  assert.ok(isOldWord({ name: 'NOTES.DOC', type: '' }))
  assert.ok(!isOldWord({ name: 'notes.docx', type: WORD }))
  assert.ok(isWord({ name: 'notes.docx', type: '' }))
  assert.ok(!isWord({ name: 'notes.pdf', type: 'application/pdf' }))
})
