import assert from 'node:assert/strict'
import test from 'node:test'
import sitemap from '../app/sitemap'
import { GUIDES } from '../lib/guides'
import { VIT_COMPREHENSIVE_KNOWLEDGE } from '../lib/knowledge-base'

const strings = (value: unknown): string[] =>
  typeof value === 'string'
    ? [value]
    : value && typeof value === 'object'
      ? Object.values(value).flatMap(strings)
      : []

test('every link in a guide leads to a page we have', () => {
  const pages = new Set(sitemap().map(({ url }) => new URL(url).pathname))
  for (const guide of GUIDES) {
    assert.ok(pages.has('/guides/' + guide.slug), guide.slug)
    const paths = strings(guide).filter(text => /^\/[a-z]/.test(text))
    assert.ok(paths.length > 0)
    for (const path of [...paths, ...guide.related.map(slug => '/guides/' + slug)])
      assert.ok(pages.has(path), `${guide.slug} links to ${path}`)
  }
})

test('prices and placement numbers in a guide are the ones the chat knows', () => {
  const cells = GUIDES.flatMap(guide => guide.sections)
    .flatMap(section => section.blocks)
    .flatMap(block =>
      block.type === 'table'
        ? block.rows.flat()
        : block.type === 'bars'
          ? block.rows.flatMap(([, value, of]) => [value, of].map(n => n.toLocaleString('en-IN')))
          : []
    )
    .filter(cell => /^₹?\d{1,2},\d/.test(cell))
  assert.ok(cells.length > 100)
  for (const cell of cells) assert.ok(VIT_COMPREHENSIVE_KNOWLEDGE.includes(cell), cell)
})
