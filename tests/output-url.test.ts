import test from 'node:test'
import assert from 'node:assert/strict'
import { webUrl, pdfUrlForFrame } from '../lib/output-url'

test('model links must be absolute web URLs and PDF previews require known hosts', () => {
  for (const url of [
    'javascript:alert(1)',
    'data:text/html,hi',
    '//example.com',
    'file:///demo',
    '/internal',
    'mailto:me@example.com',
  ]) {
    assert.equal(webUrl(url), undefined)
  }
  assert.equal(webUrl('http://example.test'), 'http://example.test/')
  for (const url of [
    'https://evil.test/a.pdf',
    'https://drive.google.com/redirect?q=1',
    'https://storage.googleapis.com/elsewhere/a.pdf',
    'https://storage.googleapis.com/examcooker/a.html',
  ]) {
    assert.equal(pdfUrlForFrame(url), undefined)
  }
  const syllabus = 'https://storage.googleapis.com/examcooker/syllabi/a.pdf'
  assert.equal(pdfUrlForFrame(syllabus), syllabus)
  assert.equal(
    pdfUrlForFrame('https://drive.google.com/file/d/abc/view?usp=sharing'),
    'https://drive.google.com/file/d/abc/preview'
  )
})
