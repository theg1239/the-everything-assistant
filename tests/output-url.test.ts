import test from 'node:test'
import assert from 'node:assert/strict'
import { webUrl, documentUrl, pagePath } from '../lib/output-url'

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
    'https://examcookerprodsi.blob.core.windows.net/elsewhere/a.pdf',
  ]) {
    assert.equal(documentUrl(url), undefined)
  }
  const syllabus = 'https://storage.googleapis.com/examcooker/syllabi/a.pdf'
  assert.equal(documentUrl(syllabus), syllabus)
  for (const url of [
    'https://examcooker.acmvit.in/past_papers/BCSE302L/paper/8eb96dba-1499-4d68-87a3-2c08be16421f',
    'https://examcookerprodsi.blob.core.windows.net/exam-assets/9fcd7628-d043-41cd-8222-5d153cc7bf48.pdf',
  ]) {
    assert.equal(documentUrl(url), url)
  }
  assert.equal(documentUrl('https://examcooker.acmvit.in/api/auth/signout'), undefined)
  process.env.NEXT_PUBLIC_BASE_URL = 'https://app.test'
  assert.equal(
    documentUrl('https://app.test/api/papers/a/b.pdf'),
    'https://app.test/api/papers/a/b.pdf'
  )
  assert.equal(documentUrl('https://app.test/api/papers/a/b.html'), undefined)
  const file = 'https://app.test/api/files/upload?id=' + 'a'.repeat(21)
  assert.equal(documentUrl(file), file + '&view=1')
  assert.equal(documentUrl(file + '&view=1'), file + '&view=1')
  assert.equal(documentUrl('https://app.test/api/files/upload?id=short'), undefined)
  assert.equal(
    documentUrl('https://drive.google.com/file/d/abc/view?usp=sharing'),
    'https://drive.google.com/file/d/abc/preview'
  )
})

test('an answer can link to our own pages and nothing that only looks like one', () => {
  assert.equal(pagePath('/planner'), '/planner')
  assert.equal(pagePath('/guidelines/privacy#5'), '/guidelines/privacy#5')
  for (const url of [
    '//evil.test',
    '/\\evil.test',
    '/\t/evil.test',
    '/api/auth/signout',
    '/x/../api/chat',
    'planner',
    'javascript:alert(1)',
    undefined,
  ])
    assert.equal(pagePath(url), undefined)
})
